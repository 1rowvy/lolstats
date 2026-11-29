//! Data Dragon: latest patch version and static JSON files, cached on disk.
//!
//! Layout: `app_cache_dir/ddragon/<version>/<lang>/<file>.json`, plus
//! `app_cache_dir/ddragon/latest_version` for offline startup.
//! JSON is returned to the frontend as a raw string, the frontend parses it.

use std::path::{Path, PathBuf};

use tauri::{AppHandle, Manager, State};

use crate::Http;

const BASE: &str = "https://ddragon.leagueoflegends.com";

/// Files the frontend may request. Anything else is rejected.
const ALLOWED_FILES: &[&str] = &["championFull", "item", "summoner", "runesReforged"];
const ALLOWED_LANGS: &[&str] = &["ru_RU", "en_US"];

#[derive(serde::Serialize)]
pub struct VersionInfo {
    version: String,
    /// true when the network failed and the version came from the disk cache.
    offline: bool,
}

fn cache_root(app: &AppHandle) -> Result<PathBuf, String> {
    app.path()
        .app_cache_dir()
        .map(|p| p.join("ddragon"))
        .map_err(|e| format!("cache dir: {e}"))
}

/// Patch versions look like `16.23.1`. Validate before using one in a path or URL.
fn is_valid_version(v: &str) -> bool {
    !v.is_empty() && v.len() <= 20 && v.split('.').all(|p| !p.is_empty() && p.bytes().all(|b| b.is_ascii_digit()))
}

/// Newest cached version directory, used when offline and `latest_version` is missing.
fn newest_cached_version(root: &Path) -> Option<String> {
    let mut versions: Vec<Vec<u32>> = std::fs::read_dir(root)
        .ok()?
        .filter_map(|e| e.ok())
        .filter(|e| e.path().is_dir())
        .filter_map(|e| e.file_name().into_string().ok())
        .filter(|v| is_valid_version(v))
        .map(|v| v.split('.').filter_map(|p| p.parse().ok()).collect())
        .collect();
    versions.sort();
    versions
        .pop()
        .map(|v| v.iter().map(u32::to_string).collect::<Vec<_>>().join("."))
}

async fn fetch_text(http: &reqwest::Client, url: &str) -> Result<String, String> {
    let resp = http.get(url).send().await.map_err(|e| format!("network: {e}"))?;
    if !resp.status().is_success() {
        return Err(format!("HTTP {} for {url}", resp.status()));
    }
    resp.text().await.map_err(|e| format!("read body: {e}"))
}

#[tauri::command]
pub async fn ddragon_version(app: AppHandle, http: State<'_, Http>) -> Result<VersionInfo, String> {
    let root = cache_root(&app)?;
    let marker = root.join("latest_version");

    let online = async {
        let body = fetch_text(&http.0, &format!("{BASE}/api/versions.json")).await?;
        let list: Vec<String> = serde_json::from_str(&body).map_err(|e| format!("versions.json: {e}"))?;
        list.into_iter()
            .next()
            .filter(|v| is_valid_version(v))
            .ok_or_else(|| "versions.json is empty".to_string())
    }
    .await;

    match online {
        Ok(version) => {
            let _ = std::fs::create_dir_all(&root);
            let _ = std::fs::write(&marker, &version);
            Ok(VersionInfo { version, offline: false })
        }
        Err(err) => {
            let cached = std::fs::read_to_string(&marker)
                .ok()
                .map(|s| s.trim().to_string())
                .filter(|v| is_valid_version(v))
                .or_else(|| newest_cached_version(&root));
            match cached {
                Some(version) => Ok(VersionInfo { version, offline: true }),
                None => Err(format!("Нет интернета и нет сохранённых данных: {err}")),
            }
        }
    }
}

#[tauri::command]
pub async fn ddragon_file(
    app: AppHandle,
    http: State<'_, Http>,
    version: String,
    lang: String,
    name: String,
) -> Result<String, String> {
    if !is_valid_version(&version) {
        return Err(format!("bad version: {version}"));
    }
    if !ALLOWED_LANGS.contains(&lang.as_str()) {
        return Err(format!("bad lang: {lang}"));
    }
    if !ALLOWED_FILES.contains(&name.as_str()) {
        return Err(format!("file not allowed: {name}"));
    }

    let dir = cache_root(&app)?.join(&version).join(&lang);
    let path = dir.join(format!("{name}.json"));
    if let Ok(cached) = std::fs::read_to_string(&path) {
        return Ok(cached);
    }

    let url = format!("{BASE}/cdn/{version}/data/{lang}/{name}.json");
    let body = fetch_text(&http.0, &url).await?;
    // Only cache valid JSON so a captive portal page never poisons the cache.
    serde_json::from_str::<serde::de::IgnoredAny>(&body).map_err(|e| format!("{name}.json: {e}"))?;
    std::fs::create_dir_all(&dir).map_err(|e| format!("create cache dir: {e}"))?;
    // Write to a temp file and rename, so an interrupted write never leaves a broken cache entry.
    let tmp = dir.join(format!("{name}.json.tmp"));
    if std::fs::write(&tmp, &body).is_ok() {
        let _ = std::fs::rename(&tmp, &path);
    }
    Ok(body)
}

#[cfg(test)]
mod tests {
    use super::is_valid_version;

    #[test]
    fn version_validation() {
        assert!(is_valid_version("16.23.1"));
        assert!(!is_valid_version("../etc"));
        assert!(!is_valid_version("16..1"));
        assert!(!is_valid_version(""));
        assert!(!is_valid_version("lolpatch_7.20"));
    }
}
