//! Live Client Data API: data of the match that is running on this computer.
//!
//! The game serves it on `https://127.0.0.1:2999` with a self-signed certificate, so it gets its own
//! client with certificate checks disabled. That client is only ever used for this one fixed local URL:
//! the frontend cannot pass a path or a host.

use std::time::Duration;

use tauri::State;

const ALL_GAME_DATA: &str = "https://127.0.0.1:2999/liveclientdata/allgamedata";

/// Client for local endpoints with self-signed certificates (Live Client API and LCU).
/// Never use it for anything except 127.0.0.1.
pub struct LocalHttp(pub reqwest::Client);

pub fn local_client() -> reqwest::Client {
    reqwest::Client::builder()
        .danger_accept_invalid_certs(true)
        .connect_timeout(Duration::from_millis(800))
        .timeout(Duration::from_secs(2))
        .no_proxy()
        .build()
        .expect("failed to build local HTTP client")
}

/// Raw JSON of `allgamedata`, or `None` when no match is running (game closed, loading screen,
/// or the API answered with an error page).
#[tauri::command]
pub async fn live_game_data(http: State<'_, LocalHttp>) -> Result<Option<String>, String> {
    let resp = match http.0.get(ALL_GAME_DATA).send().await {
        Ok(r) => r,
        // Connection refused or timed out: the game is not running.
        Err(e) if e.is_connect() || e.is_timeout() => return Ok(None),
        Err(e) => return Err(format!("Live Client API: {e}")),
    };
    if !resp.status().is_success() {
        return Ok(None);
    }
    let body = match resp.text().await {
        Ok(b) => b,
        Err(e) if e.is_timeout() => return Ok(None),
        Err(e) => return Err(format!("Live Client API: {e}")),
    };
    // While the match is loading the API returns JSON without `gameData`; treat it as "no game yet".
    let value: serde_json::Value = match serde_json::from_str(&body) {
        Ok(v) => v,
        Err(_) => return Ok(None),
    };
    if value.get("gameData").is_none() || value.get("allPlayers").is_none() {
        return Ok(None);
    }
    Ok(Some(body))
}
