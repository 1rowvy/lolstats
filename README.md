# lolstats

Десктоп-приложение, чтобы научиться играть в League of Legends. Главное в нём: гайды по каждому
чемпиону (как играть и что собирать, с объяснением почему). А ещё справочник чемпионов и предметов,
общие гайды для новичка, квизы, советник по сборке на стадии выбора чемпиона, live-тренер во время матча
и статистика твоих игр.

Стек: Tauri 2, React 19, TypeScript, Vite, Rust. План разработки лежит в [PLAN.md](PLAN.md).

## Установка

Скачай установщик для Windows (`*-setup.exe`) из [Releases](../../releases).

## Разработка

```bash
npm install
npm run tauri dev
```

Нужны Rust (stable), Node 22, а на Linux ещё `webkit2gtk-4.1`.

Релиз: подними версию в `package.json`, `src-tauri/tauri.conf.json` и `src-tauri/Cargo.toml`,
затем `git tag vX.Y.Z && git push --tags`. GitHub Actions соберёт черновик релиза.

> lolstats не связан с Riot Games и не одобрен ими.
