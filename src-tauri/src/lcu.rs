//! League Client (LCU) API: game phase, champion select and the current summoner.
//!
//! The client serves a local HTTPS API on a random port with basic auth `riot:<password>`.
//! Port and password come from the `LeagueClientUx` process arguments or from the `lockfile`
//! in the game folder. Requests go to 127.0.0.1 only, through the self-signed-cert client.
//!
//! Read-only: the frontend can ask for one of a few named resources, each mapped to a fixed GET path.
//! There is no generic proxy, and nothing is ever sent with POST/PUT/PATCH/DELETE.

use std::path::{Path, PathBuf};
use std::sync::Mutex;
use std::time::{Duration, Instant};

use sysinfo::{ProcessRefreshKind, ProcessesToUpdate, System, UpdateKind};
use tauri::State;

use crate::live::LocalHttp;

/// Named resources the frontend may read, and their fixed GET paths.
const RESOURCES: &[(&str, &str)] = &[
    ("phase", "/lol-gameflow/v1/gameflow-phase"),
    ("gameflow", "/lol-gameflow/v1/session"),
    ("champselect", "/lol-champ-select/v1/session"),
    ("summoner", "/lol-summoner/v1/current-summoner"),
];

/// Usual install folders, used when the client process cannot be inspected.
const DEFAULT_DIRS: &[&str] = &[
    r"C:\Riot Games\League of Legends",
    r"D:\Riot Games\League of Legends",
    "/Applications/League of Legends.app/Contents/LoL",
];

/// How often we look for the client again after it was not found.
const RETRY: Duration = Duration::from_secs(3);

#[derive(Clone)]
struct Creds {
    port: u16,
    password: String,
}

#[derive(Default)]
pub struct LcuState {
    creds: Mutex<Option<Creds>>,
    last_search: Mutex<Option<Instant>>,
}

/// `LeagueClient:<pid>:<port>:<password>:https`
fn parse_lockfile(text: &str) -> Option<Creds> {
    let parts: Vec<&str> = text.trim().split(':').collect();
    if parts.len() < 5 {
        return None;
    }
    let port = parts[2].parse().ok()?;
    let password = parts[3].to_string();
    (!password.is_empty()).then_some(Creds { port, password })
}

fn from_args(args: &[String]) -> Option<Creds> {
    let arg = |key: &str| {
        args.iter()
            .find_map(|a| a.strip_prefix(key))
            .map(|v| v.trim_matches('"').to_string())
    };
    let port = arg("--app-port=")?.parse().ok()?;
    let password = arg("--remoting-auth-token=")?;
    (!password.is_empty()).then_some(Creds { port, password })
}

fn read_lockfile(dir: &Path) -> Option<Creds> {
    parse_lockfile(&std::fs::read_to_string(dir.join("lockfile")).ok()?)
}

/// Finds the running client: process arguments first, then the lockfile next to its exe,
/// then the default install folders.
fn discover() -> Option<Creds> {
    let Ok(mut sys) = System::new() else {
        return None;
    };
    sys.refresh_processes_specifics(
        ProcessesToUpdate::All,
        true,
        ProcessRefreshKind::nothing()
            .with_cmd(UpdateKind::Always)
            .with_exe(UpdateKind::Always),
    );
    let mut dirs: Vec<PathBuf> = Vec::new();
    for p in sys.processes().values() {
        let name = p.name().to_string_lossy();
        if name != "LeagueClientUx.exe" && name != "LeagueClientUx" {
            continue;
        }
        let args: Vec<String> = p
            .cmd()
            .iter()
            .map(|a| a.to_string_lossy().into_owned())
            .collect();
        if let Some(c) = from_args(&args) {
            return Some(c);
        }
        if let Some(dir) = p.exe().and_then(Path::parent) {
            dirs.push(dir.to_path_buf());
        }
    }
    dirs.extend(DEFAULT_DIRS.iter().map(PathBuf::from));
    dirs.iter().find_map(|d| read_lockfile(d))
}

fn creds(state: &LcuState) -> Option<Creds> {
    if let Some(c) = state.creds.lock().unwrap().clone() {
        return Some(c);
    }
    {
        let mut last = state.last_search.lock().unwrap();
        if last.is_some_and(|t| t.elapsed() < RETRY) {
            return None;
        }
        *last = Some(Instant::now());
    }
    let found = discover();
    *state.creds.lock().unwrap() = found.clone();
    found
}

#[derive(serde::Serialize)]
pub struct LcuResponse {
    /// the client is running and answered
    connected: bool,
    /// raw JSON, or None when the resource does not exist right now (e.g. not in champion select)
    body: Option<String>,
}

/// GET one of the allowlisted resources from the League Client.
#[tauri::command]
pub async fn lcu_get(
    http: State<'_, LocalHttp>,
    lcu: State<'_, LcuState>,
    resource: String,
) -> Result<LcuResponse, String> {
    let path = RESOURCES
        .iter()
        .find(|(name, _)| *name == resource)
        .map(|(_, path)| *path)
        .ok_or_else(|| format!("resource not allowed: {resource}"))?;

    let Some(c) = creds(&lcu) else {
        return Ok(LcuResponse {
            connected: false,
            body: None,
        });
    };
    let url = format!("https://127.0.0.1:{}{path}", c.port);
    let resp = match http
        .0
        .get(&url)
        .basic_auth("riot", Some(&c.password))
        .send()
        .await
    {
        Ok(r) => r,
        Err(e) if e.is_connect() || e.is_timeout() => {
            // The client closed or restarted with a new port: look for it again next time.
            *lcu.creds.lock().unwrap() = None;
            return Ok(LcuResponse {
                connected: false,
                body: None,
            });
        }
        Err(e) => return Err(format!("LCU: {e}")),
    };
    if resp.status() == reqwest::StatusCode::UNAUTHORIZED {
        *lcu.creds.lock().unwrap() = None;
        return Ok(LcuResponse {
            connected: false,
            body: None,
        });
    }
    if !resp.status().is_success() {
        return Ok(LcuResponse {
            connected: true,
            body: None,
        });
    }
    let body = resp.text().await.map_err(|e| format!("LCU: {e}"))?;
    Ok(LcuResponse {
        connected: true,
        body: Some(body),
    })
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn lockfile() {
        let c = parse_lockfile("LeagueClient:1234:54321:s3cr3t:https").unwrap();
        assert_eq!(c.port, 54321);
        assert_eq!(c.password, "s3cr3t");
        assert!(parse_lockfile("garbage").is_none());
    }

    #[test]
    fn args() {
        let args = vec![
            "LeagueClientUx.exe".into(),
            "--app-port=50000".into(),
            "--remoting-auth-token=abc".into(),
        ];
        let c = from_args(&args).unwrap();
        assert_eq!(c.port, 50000);
        assert_eq!(c.password, "abc");
    }
}
