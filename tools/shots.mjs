// Скриншоты на базовых экранах (правило владельца 27.11.2026, Б4 §2а) — один постоянный скрипт вместо разовых *.tmp.mjs.
// Запуск из AGENT: node tools/shots.mjs <папка> [путь=/] [селектор блока] [адрес=http://127.0.0.1:4322]
//   node tools/shots.mjs flok-hide-0112 / "#tekhnolohii"
// Сначала поднять превью: cd site; npx astro preview --host 127.0.0.1 --port 4322 (порт 4321 оставить тестам).
// Результат: site/screenshots/<папка>/<ширина>x<высота>-<тема>.png (папка в .gitignore).
// Светлая тема — на всех экранах; тёмная — на 390 и 1366. Шапка на снимках блока делается статичной (не перекрывает).
import { createRequire } from 'node:module';
import { mkdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const here = path.dirname(fileURLToPath(import.meta.url));
const siteDir = path.join(here, '..', 'site');
const { chromium } = createRequire(path.join(siteDir, 'package.json'))('playwright');

const [folder, urlPath = '/', selector = '', base = 'http://127.0.0.1:4322'] = process.argv.slice(2);
if (!folder) { console.error('Укажите папку: node tools/shots.mjs <папка> [путь] [селектор] [адрес]'); process.exit(1); }
const out = path.join(siteDir, 'screenshots', folder);
mkdirSync(out, { recursive: true });

// [ширина, высота, масштаб]: телефон, планшет, планшет лёжа, ноутбук, ноутбук 125 % и 150 %, 1440, Full HD
const SIZES = [[390, 844, 3], [768, 1024, 2], [1024, 768, 2], [1366, 768, 1], [1093, 530, 1.25], [910, 430, 1.5], [1440, 900, 1], [1920, 1080, 1]];
const DARK = new Set([390, 1366]);

// дождаться загрузки всех картинок (ленивые переводим в обычные), не дольше 5 с
const loadImages = (page) => page.evaluate(async () => {
  const imgs = [...document.images];
  imgs.forEach((i) => { i.loading = 'eager'; });
  await Promise.race([
    Promise.all(imgs.map((i) => (i.complete ? null : new Promise((r) => { i.onload = i.onerror = r; })))),
    new Promise((r) => setTimeout(r, 5000)),
  ]);
});

const browser = await chromium.launch();
try {
for (const theme of ['light', 'dark']) {
  for (const [w, h, dsf] of SIZES) {
    if (theme === 'dark' && !DARK.has(w)) continue;
    const page = await browser.newPage({ viewport: { width: w, height: h }, deviceScaleFactor: dsf });
    await page.addInitScript((t) => { try { localStorage.setItem('iprint-theme', t); } catch {} }, theme);
    await page.goto(base + urlPath, { waitUntil: 'networkidle' });
    await loadImages(page);
    const file = path.join(out, `${w}x${h}-${theme}.png`);
    if (selector) {
      await page.addStyleTag({ content: 'header{position:static!important}' });
      const el = page.locator(selector).first();
      await el.scrollIntoViewIfNeeded({ timeout: 5000 });
      await page.waitForTimeout(300);
      await el.screenshot({ path: file });
    } else {
      await page.waitForTimeout(300);
      await page.screenshot({ path: file });   // первый экран
    }
    await page.close();
    console.log(file);
  }
}
} finally {
  await browser.close();   // закрыть браузер и при ошибке (например, селектор не найден)
}
