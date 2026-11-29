// Auto-update: checks GitHub Releases on launch (release builds only) and offers a one-click update.

import { useEffect, useState } from "react";
import { isTauri } from "@tauri-apps/api/core";
import { check, type Update } from "@tauri-apps/plugin-updater";
import { relaunch } from "@tauri-apps/plugin-process";

export function UpdateBanner() {
  const [update, setUpdate] = useState<Update | null>(null);
  const [progress, setProgress] = useState<number | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (import.meta.env.DEV || !isTauri()) return;
    check()
      .then(setUpdate)
      // No network or no published release yet: just stay quiet.
      .catch(() => {});
  }, []);

  if (!update) return null;

  const install = async () => {
    setError(null);
    let total = 0;
    let done = 0;
    try {
      await update.downloadAndInstall((e) => {
        if (e.event === "Started") total = e.data.contentLength ?? 0;
        if (e.event === "Progress") {
          done += e.data.chunkLength;
          setProgress(total ? Math.round((done / total) * 100) : 0);
        }
      });
      await relaunch();
    } catch (e) {
      setError(String(e));
      setProgress(null);
    }
  };

  return (
    <div className="update">
      <div>
        Вышла версия <b>{update.version}</b>
      </div>
      {progress === null ? (
        <button onClick={install}>Обновить</button>
      ) : (
        <div className="progress">
          <div className="progress-bar" style={{ width: `${progress}%` }} />
        </div>
      )}
      {error && <div className="offline small">Не получилось: {error}</div>}
    </div>
  );
}
