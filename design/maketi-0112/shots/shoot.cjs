// Скриншоты макетов: node shoot.cjs [файл.html ...]  (Playwright из AGENT/site/node_modules)
const path = require('path');
const { chromium } = require(path.resolve(__dirname, '../../../site/node_modules/playwright'));
const dir = path.resolve(__dirname, '..');
const all = ['dovidnyk3-hub','dovidnyk3-sposoby-druku','dovidnyk3-shovkotrafaret','dovidnyk3-birky-ta-strichky','dovidnyk3-slovnyk'];
const list = process.argv.slice(2).length ? process.argv.slice(2) : all;
(async () => {
  const b = await chromium.launch();
  for (const n of list) for (const [w, h] of [[390, 844], [1440, 900]]) {
    const p = await b.newPage({ viewport: { width: w, height: h } });
    await p.goto(require('url').pathToFileURL(path.join(dir, n + '.html')).href);
    await p.addStyleTag({ content: '.sticky-bar{position:static}' }); // на длинном скриншоте липкая панель — в конце страницы
    await p.waitForTimeout(400);
    const r = await p.evaluate(() => {
      const sw = document.documentElement.scrollWidth, cw = document.documentElement.clientWidth;
      const wide = [...document.querySelectorAll('body *')].filter(e => { const b = e.getBoundingClientRect(); return b.right > cw + 1 && !e.closest('.strip,.table-scroll,.sr'); }).slice(0, 5).map(e => e.tagName + '.' + e.className + ' ' + Math.round(e.getBoundingClientRect().right));
      return { sw, cw, wide, h: document.documentElement.scrollHeight };
    });
    console.log(n, w, JSON.stringify(r));
    await p.screenshot({ path: path.join(__dirname, `${n}-${w}.png`), fullPage: true });
    await p.close();
  }
  await b.close();
})();
