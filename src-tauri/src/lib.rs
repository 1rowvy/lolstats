mod ddragon;

use std::time::Duration;

/// Shared HTTP client for public HTTPS endpoints (Data Dragon, later Riot API).
/// Local endpoints with self-signed certs (LCU, Live Client) get their own client.
pub struct Http(pub reqwest::Client);

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    let http = reqwest::Client::builder()
        .user_agent(concat!("lolstats/", env!("CARGO_PKG_VERSION")))
        .connect_timeout(Duration::from_secs(10))
        .timeout(Duration::from_secs(60))
        .build()
        .expect("failed to build HTTP client");

    tauri::Builder::default()
        .plugin(tauri_plugin_opener::init())
        .manage(Http(http))
        .invoke_handler(tauri::generate_handler![ddragon::ddragon_version, ddragon::ddragon_file])
        .run(tauri::generate_context!())
        .expect("error while running tauri application");
}
