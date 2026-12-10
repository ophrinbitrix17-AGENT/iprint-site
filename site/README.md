# Сайт iPrint — код (Astro 7)

## Команды (из папки `site/`)
| Команда | Что делает |
|---|---|
| `npm run dev` | Локальный просмотр с автообновлением: http://localhost:4321 |
| `npm run build` | Сборка в `dist/`. **По умолчанию — превью: закрыто от индексации** (meta robots + `X-Robots-Tag` в `_headers`) |
| `SITE_ENV=production npm run build` | Локально — **всё равно превью**: боевая сборка только из ветки `main` в Cloudflare (см. ниже) |
| `SITE_ENV=production PROD_FORCE=1 npm run build` (bash) / `$env:SITE_ENV="production"; $env:PROD_FORCE="1"; npm run build` (PowerShell) | **Боевая** сборка локально — только для проверки агентом (индексация разрешена, черновик Довідника запрещён). Не выкладывать вручную |
| `npm run preview` | Показ собранного `dist/` на http://127.0.0.1:4321 |
| `npx playwright test --project=desktop-chrome --project=desktop-safari --project=android --project=iphone --project=tablet` | Автотесты (Firefox на этой машине Windows не запускается — гоняется в CI на Linux) |

## Боевая сборка или превью (аудит 01.12, п. 1.3)
Правило одно — `src/lib/build-env.mjs`: индексируемая сборка, только если `SITE_ENV=production` **и** `WORKERS_CI_BRANCH=main`
(имя ветки Cloudflare Workers Builds подставляет сам). Иначе — превью: `noindex` в meta и `X-Robots-Tag` в `_headers`, Довідник может быть черновиком.
`PROD_FORCE=1` действует только вне Cloudflare (нет `WORKERS_CI`). В логе сборки строка `[postbuild] _headers записан (…)` показывает режим.

Форма (`worker/index.ts`): без `TELEGRAM_BOT_TOKEN`/`TELEGRAM_CHAT_ID` на боевом адресе (`PROD_HOSTS`: iprint.com.ua, www) — ошибка 502 и запись `[lead:telegram-not-configured]` в логах;
на превью/локально — тестовый режим (`{ok:true,test:true}`). Согласие с политикой (`consent`) обязательно — без него 400.

## Где что лежит
- `src/styles/themes/2026-11.css` — **файл стиля** (все цвета, шрифты, размеры). Рестайлинг = новый файл + смена импорта в `src/layouts/Base.astro`.
- `src/content/site.json` — данные компании, меню, тексты интерфейса.
- `src/content/home.json` — тексты главной (поля `_todo` — пометки, на сайт не выводятся).
- `src/content/images.json` — реестр фото: файл → блок → источник.
- `src/assets/images/` — фото (исходники; размеры и форматы под экраны Astro делает сам).
- `src/components/` — блоки страницы. Карточки выводятся из данных — любое число.
- `tests/` — автотесты (Б4). Скриншоты прогона — `screenshots/` (не в git).
- `scripts/postbuild.mjs` — заголовки `_headers` после сборки.

## Перед боевым запуском убрать
Все метки `ФОТО ТИМЧАСОВЕ`, `ДОРАБОТАТЬ`, `скоро`; новый e-mail в `site.json`.
