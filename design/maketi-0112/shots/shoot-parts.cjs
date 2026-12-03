// Фрагменты макетов Довідника v3: первый экран и отдельные вопросы
const path = require('path');
const { chromium } = require(path.resolve(__dirname, '../../../site/node_modules/playwright'));
const dir = path.resolve(__dirname, '..');
const url = n => require('url').pathToFileURL(path.join(dir, n + '.html')).href;
(async () => {
  const b = await chromium.launch();
  const shot = async (n, w, h, out, sel) => {
    const p = await b.newPage({ viewport: { width: w, height: h } });
    await p.goto(url(n)); await p.waitForTimeout(300);
    if (sel) { const el = p.locator(sel).first(); await el.screenshot({ path: path.join(__dirname, out) }); }
    else await p.screenshot({ path: path.join(__dirname, out) });
    await p.close();
  };
  await shot('dovidnyk3-sposoby-druku', 1440, 900, 'v3-rozdil-1440-ekran1.png');
  await shot('dovidnyk3-sposoby-druku', 390, 844, 'v3-rozdil-390-ekran1.png');
  await shot('dovidnyk3-sposoby-druku', 1440, 900, 'v3-q-sutsilnyi.png', 'article.qa:nth-of-type(2)');
  await shot('dovidnyk3-sposoby-druku', 1440, 900, 'v3-q-yaku-obraty.png', 'article.qa:nth-of-type(8)');
  await shot('dovidnyk3-shovkotrafaret', 1440, 900, 'v3-shovk-1440-ekran1.png');
  await shot('dovidnyk3-birky-ta-strichky', 1440, 900, 'v3-birky-q1.png', 'article.qa:nth-of-type(1)');
  await b.close();
})();
