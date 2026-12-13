import { test, expect, type Page } from '@playwright/test';
import fs from 'node:fs';

// Telegram подменён имитацией (tests/mock-telegram.mjs, порт 9911) — см. playwright.config.ts
const MOCK = 'http://127.0.0.1:9911';
const uid = (tag = 'Тест') => `${tag}-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;

async function telegramLog(page: Page) {
  const r = await page.request.get(`${MOCK}/__log`);
  return (await r.json()) as { method: string; contentType: string; body: string }[];
}

// Время заполнения форма меряет через performance.now(). В тестах «ускоряем время» — иначе защита от ботов
// (меньше 2,5 с на заполнение) молча отбросит заявку.
test.beforeEach(async ({ page }) => {
  await page.addInitScript(() => {
    const orig = performance.now.bind(performance);
    (window as unknown as { __skew: number }).__skew = 0;
    performance.now = () => orig() + (window as unknown as { __skew: number }).__skew;
  });
});
const humanTime = (page: Page) => page.evaluate(() => { (window as unknown as { __skew: number }).__skew = 10_000; });

// контакт: строка с «@» или буквами — Telegram, иначе — телефон; тираж обязателен (выбирается первый вариант, если не указан)
async function fillBasic(page: Page, name: string, contact = '0939013050', qty = '10–50') {
  await page.goto('/#zapyt');
  await page.fill('#lead-name', name);
  if (/[A-Za-z@_]/.test(contact)) await page.fill('#lead-telegram', contact);
  else await page.fill('#lead-phone', contact);
  if (qty) await page.locator('.chip', { hasText: qty }).click();
  await page.locator('#lead-consent').check();
}
// обязательные поля для прямого запроса к обработчику
const BASE = { phone: '0939013050', qty: '10–50' };

test.describe('Форма заявки', () => {
  test('пустая отправка: ошибки у обязательных полей, красная рамка, фокус на первом', async ({ page }) => {
    await page.goto('/#zapyt');
    await page.locator('[data-lead][data-ready]').waitFor({ state: 'attached' });
    await page.locator('.lead-form__submit').click();
    await expect(page.locator('#lead-name-err')).toBeVisible();
    await expect(page.locator('#lead-contact-err')).toBeVisible();
    await expect(page.locator('#lead-contact-err')).toHaveText('Вкажіть телефон або Telegram.');
    await expect(page.locator('#lead-phone')).toHaveAttribute('aria-invalid', 'true');
    await expect(page.locator('#lead-telegram')).toHaveAttribute('aria-invalid', 'true');
    await expect(page.locator('#lead-qty-err')).toBeVisible();
    await expect(page.locator('#lead-consent-err')).toBeVisible();
    await expect(page.locator('#lead-name')).toBeFocused();
    await expect(page.locator('#lead-name')).toHaveAttribute('aria-invalid', 'true');
    const border = await page.locator('#lead-name').evaluate((el) => getComputedStyle(el).borderTopColor);
    const danger = await page.locator('#lead-name').evaluate((el) => getComputedStyle(el).getPropertyValue('--danger').trim());
    expect(border).not.toBe('rgb(133, 127, 117)');       // не серая рамка по умолчанию
    expect(danger.length).toBeGreaterThan(0);
  });

  test('заявка уходит в Telegram с нужными полями, пользователь видит «Дякуємо»', async ({ page }) => {
    const name = uid();
    await fillBasic(page, name, '@iprint_test', '51–200');
    await page.fill('#lead-brand', 'Бренд <Тест>');
    await page.locator('.chip', { hasText: 'Нанесення на ваш одяг' }).click();
    await page.fill('#lead-comment', 'худі, принт на спині <b>тест</b> & ще');
    await humanTime(page);
    await page.locator('.lead-form__submit').click();
    await expect(page.locator('[data-lead-status]')).toContainText('Дякуємо');
    const msg = (await telegramLog(page)).find((m) => m.method === 'sendMessage' && m.body.includes(name));
    expect(msg, 'сообщение дошло до Telegram').toBeTruthy();
    const body = JSON.parse(msg!.body);
    expect(body.chat_id).toBe('100');
    expect(body.text).toContain('<a href="https://t.me/iprint_test">@iprint_test</a>');   // только Telegram — заявка проходит, ник ссылкой
    expect(body.text).not.toContain('Телефон:');
    expect(body.text).toContain('Бренд/компанія:</b> Бренд &lt;Тест&gt;');
    expect(body.text).toContain('Нанесення на ваш одяг');
    expect(body.text).toContain('51–200');
    expect(body.text).toContain('&lt;b&gt;тест&lt;/b&gt; &amp; ще');   // HTML пользователя экранирован
    await expect(page.locator('#lead-name')).toHaveValue('');
  });

  test('очень длинный комментарий из «&» — сообщение остаётся корректным HTML для Telegram', async ({ page, browserName }) => {
    test.skip(browserName !== 'chromium', 'одним движком');
    const name = uid();
    await fillBasic(page, name);
    await page.fill('#lead-comment', '&'.repeat(1500));
    await humanTime(page);
    await page.locator('.lead-form__submit').click();
    await expect(page.locator('[data-lead-status]')).toContainText('Дякуємо');   // имитация проверяет HTML как Telegram
    expect((await telegramLog(page)).some((m) => m.method === 'sendMessage' && m.body.includes(name))).toBe(true);
  });

  test('сбой Telegram — понятная ошибка, а не «Дякуємо»', async ({ page, browserName }) => {
    test.skip(browserName !== 'chromium', 'одним движком');
    await fillBasic(page, uid('FAIL_TG'));
    await humanTime(page);
    await page.locator('.lead-form__submit').click();
    await expect(page.locator('[data-lead-status]')).toContainText('Не вдалося надіслати');
    await expect(page.locator('[data-lead-status]')).toHaveClass(/--err/);
  });

  test('файл макета отправляется документом', async ({ page }) => {
    const name = uid();
    await fillBasic(page, name, '093 901 30 50');
    await page.setInputFiles('#lead-file', { name: 'maket.pdf', mimeType: 'application/pdf', buffer: Buffer.from('%PDF-1.4 test') });
    await expect(page.locator('[data-file-name]')).toHaveText('maket.pdf');
    await humanTime(page);
    await page.locator('.lead-form__submit').click();
    await expect(page.locator('[data-lead-status]')).toContainText('Дякуємо');
    const log = await telegramLog(page);
    expect(log.find((m) => m.method === 'sendMessage' && m.body.includes(name))?.body).toContain('maket.pdf');
    expect(log.some((m) => m.method === 'sendDocument' && m.body.includes(name) && m.body.includes('maket.pdf'))).toBe(true);
  });

  test('файл не дошёл, текст дошёл — клиент видит «заявку отримано, файл не дійшов», менеджеры — предупреждение', async ({ page, browserName }) => {
    test.skip(browserName !== 'chromium', 'одним движком');
    const name = uid();
    await fillBasic(page, name);
    await page.setInputFiles('#lead-file', { name: 'fail-maket.pdf', mimeType: 'application/pdf', buffer: Buffer.from('%PDF') });
    await humanTime(page);
    await page.locator('.lead-form__submit').click();
    await expect(page.locator('[data-lead-status]')).toContainText('файл не дійшов');
    const log = await telegramLog(page);
    expect(log.some((m) => m.method === 'sendMessage' && m.body.includes('не надійшов') && m.body.includes(name))).toBe(true);
  });

  test('неподходящий файл — ошибка сразу в браузере, без отправки', async ({ page }) => {
    await page.goto('/#zapyt');
    await page.setInputFiles('#lead-file', { name: 'virus.exe', mimeType: 'application/octet-stream', buffer: Buffer.from('x') });
    await expect(page.locator('#lead-file-err')).toBeVisible();
    await expect(page.locator('#lead-file-err')).toContainText('формат');
  });

  test('бот (заполнено скрытое поле) — Telegram ничего не получает', async ({ page, browserName }) => {
    test.skip(browserName !== 'chromium', 'одним движком');
    const name = uid();
    await fillBasic(page, name);
    await page.evaluate(() => { (document.querySelector('[name="zx_extra"]') as HTMLInputElement).value = 'spam'; });
    await humanTime(page);
    await page.locator('.lead-form__submit').click();
    await expect(page.locator('[data-lead-status]')).toContainText('Дякуємо');
    expect((await telegramLog(page)).some((m) => m.body.includes(name))).toBe(false);
  });

  test('без JavaScript: успех → «Дякуємо», ошибка → отдельная страница ошибки', async ({ browser, browserName }) => {
    test.skip(browserName !== 'chromium', 'одним движком');
    const ctx = await browser.newContext({ javaScriptEnabled: false });
    const page = await ctx.newPage();
    await page.goto('/#zapyt');
    await page.fill('#lead-name', uid());
    await page.fill('#lead-phone', '0939013050');
    await page.locator('.chip', { hasText: '10–50' }).click();
    await page.locator('#lead-consent').check();
    await page.locator('.lead-form__submit').click();
    await expect(page).toHaveURL(/\/dyakuyemo\/$/);
    await expect(page.locator('h1')).toContainText('Дякуємо');
    await expect(page.locator('meta[name="robots"]')).toHaveAttribute('content', /noindex/);
    await expect(page.locator('link[rel="canonical"]')).toHaveCount(0);
    await page.goto('/#zapyt');
    await page.locator('.lead-form__submit').click();               // пустая форма: браузер сам не отправляет (required), остаёмся на странице
    await expect(page).toHaveURL(/#zapyt$/);
    // ошибка на сервере без JS (например, нет согласия) → отдельная страница ошибки
    const res = await ctx.request.post('/api/lead', { multipart: { name: uid(), ...BASE }, maxRedirects: 0 });
    expect(res.status()).toBe(303);
    expect(res.headers()['location']).toMatch(/\/pomylka\/$/);
    await page.goto(res.headers()['location']);
    await expect(page.locator('h1')).toContainText('не вдалося');
    await expect(page.locator('main')).toContainText('згоду');
    await expect(page.locator('main')).toContainText('телефон або Telegram');
    // без JS ни телефона, ни Telegram — сервер не принимает, та же страница ошибки
    const noContact = await ctx.request.post('/api/lead', { multipart: { name: uid(), qty: '10–50', consent: '1' }, maxRedirects: 0 });
    expect(noContact.status()).toBe(303);
    expect(noContact.headers()['location']).toMatch(/\/pomylka\/$/);
    await ctx.close();
  });

  test('согласие: по умолчанию не отмечено, без него — ошибка у галочки, ссылка на политику в подписи', async ({ page }) => {
    await page.goto('/#zapyt');
    await page.locator('[data-lead][data-ready]').waitFor({ state: 'attached' });
    const box = page.locator('#lead-consent');
    await expect(box).not.toBeChecked();
    await expect(box).toHaveAttribute('required', '');
    await expect(page.getByLabel(/Погоджуюсь з Політикою конфіденційності та обробкою моїх персональних даних/)).toHaveCount(1);
    await expect(page.locator('label[for="lead-consent"] a')).toHaveAttribute('href', '/polityka-konfidentsiinosti/');
    await page.fill('#lead-name', uid());
    await page.fill('#lead-phone', '0939013050');
    await page.locator('.chip', { hasText: '10–50' }).click();
    await humanTime(page);
    await page.locator('.lead-form__submit').click();
    await expect(page.locator('#lead-consent-err')).toBeVisible();
    await expect(page.locator('#lead-consent-err')).toContainText('згоду');
    await expect(box).toHaveAttribute('aria-invalid', 'true');
    await expect(box).toBeFocused();
    await expect(page.locator('[data-lead-status]')).toBeEmpty();
    await box.check();
    await expect(page.locator('#lead-consent-err')).toBeHidden();
  });

  test('обработчик без согласия отвечает 400 и ничего не отправляет в Telegram', async ({ request }) => {
    const name = uid();
    const r = await request.post('/api/lead', { headers: { accept: 'application/json' }, multipart: { name, ...BASE } });
    expect(r.status()).toBe(400);
    expect(await r.json()).toMatchObject({ ok: false, error: 'consent', field: 'consent' });
    const log = await (await request.get(`${MOCK}/__log`)).json() as { body: string }[];
    expect(log.some((m) => m.body.includes(name))).toBe(false);
  });

  test('боевой сайт без токена Telegram — ошибка 502, а не «тестовый режим»; клиент видит ошибку', async ({ page, request }) => {
    const r = await request.post('/api/lead', { headers: { accept: 'application/json', 'x-lead-test': 'prod-no-telegram' }, multipart: { name: uid(), ...BASE, consent: '1' } });
    expect(r.status()).toBe(502);
    expect(await r.json()).toMatchObject({ ok: false, error: 'delivery' });
    // в браузере — та же ошибка, что и при сбое Telegram
    await page.route('**/api/lead', (route) => route.continue({ headers: { ...route.request().headers(), 'x-lead-test': 'prod-no-telegram' } }));
    await fillBasic(page, uid());
    await humanTime(page);
    await page.locator('.lead-form__submit').click();
    await expect(page.locator('[data-lead-status]')).toContainText('Не вдалося надіслати');
    await expect(page.locator('[data-lead-status]')).toHaveClass(/--err/);
  });

  test('контакт: пустые оба поля — одна ошибка под парой, связана с обоими полями; ввод убирает ошибку', async ({ page }) => {
    await fillBasic(page, uid(), '0939013050');
    await page.fill('#lead-phone', '');
    await humanTime(page);
    await page.locator('.lead-form__submit').click();
    const err = page.locator('#lead-contact-err');
    await expect(err).toHaveText('Вкажіть телефон або Telegram.');
    await expect(page.locator('.field__err:visible')).toHaveCount(1);
    for (const id of ['#lead-phone', '#lead-telegram']) {
      await expect(page.locator(id)).toHaveAttribute('aria-invalid', 'true');
      await expect(page.locator(id)).toHaveAttribute('aria-describedby', /lead-contact-err/);
    }
    await expect(page.locator('#lead-phone')).toBeFocused();
    await expect(page.locator('[data-lead-status]')).toBeEmpty();
    await page.fill('#lead-telegram', 'iprint');
    await expect(err).toBeHidden();
    // поля подписаны: тип телефона, подсказка Telegram
    await expect(page.getByLabel('Телефон', { exact: true })).toHaveAttribute('type', 'tel');
    await expect(page.locator('#lead-phone')).toHaveAttribute('inputmode', 'tel');
    await expect(page.locator('#lead-telegram')).toHaveAttribute('placeholder', '@імʼя користувача');
    await expect(page.locator('#lead-telegram')).toHaveAttribute('autocomplete', 'off');
  });

  test('неверное имя пользователя Telegram — ошибка в браузере и в обработчике', async ({ page, request }) => {
    await fillBasic(page, uid(), '@ab');
    await humanTime(page);
    await page.locator('.lead-form__submit').click();
    await expect(page.locator('#lead-contact-err')).toContainText('Перевірте імʼя користувача Telegram');
    await expect(page.locator('#lead-telegram')).toHaveAttribute('aria-invalid', 'true');
    await expect(page.locator('#lead-phone')).toHaveAttribute('aria-invalid', 'false');
    await expect(page.locator('#lead-telegram')).toBeFocused();
    for (const telegram of ['ab', 'імʼя_кирилицею', 'a'.repeat(33), 'user-name', '0939013050', '_iprint']) {
      const r = await request.post('/api/lead', { headers: { accept: 'application/json' }, multipart: { name: uid(), telegram, qty: '10–50', consent: '1' } });
      expect(r.status(), telegram).toBe(400);
      expect(await r.json()).toMatchObject({ ok: false, error: 'telegram', field: 'telegram' });
    }
    // номер, введённый в поле Telegram (только цифры), — ошибка и в браузере
    await page.fill('#lead-telegram', '0939013050');
    await page.locator('.lead-form__submit').click();
    await expect(page.locator('#lead-contact-err')).toContainText('починається з латинської літери');
    await expect(page.locator('#lead-telegram')).toHaveAttribute('aria-invalid', 'true');
    // «@» и пробелы по краям обработчик убирает сам
    const ok = await request.post('/api/lead', { headers: { accept: 'application/json' }, multipart: { name: uid(), telegram: ' @iprint_ok ', qty: '10–50', consent: '1' } });
    expect((await ok.json()).ok).toBe(true);
  });

  test('обработчик: без контакта и без тиража — 400, в Telegram ничего', async ({ request }) => {
    const name = uid();
    const a = await request.post('/api/lead', { headers: { accept: 'application/json' }, multipart: { name, qty: '10–50', consent: '1' } });
    expect(a.status()).toBe(400);
    expect(await a.json()).toMatchObject({ ok: false, error: 'contact-required', field: 'contact' });
    const b = await request.post('/api/lead', { headers: { accept: 'application/json' }, multipart: { name, phone: '0939013050', consent: '1' } });
    expect(b.status()).toBe(400);
    expect(await b.json()).toMatchObject({ ok: false, error: 'qty', field: 'qty' });
    const log = await (await request.get(`${MOCK}/__log`)).json() as { body: string }[];
    expect(log.some((m) => m.body.includes(name))).toBe(false);
  });

  test('тираж обязателен: без выбора — ошибка у группы и фокус на первом варианте; подсказка про минимум', async ({ page }) => {
    await fillBasic(page, uid(), '0939013050', '');
    await humanTime(page);
    await page.locator('.lead-form__submit').click();
    await expect(page.locator('#lead-qty-err')).toHaveText('Оберіть орієнтовний тираж.');
    await expect(page.locator('#lead-qty')).toHaveAttribute('aria-invalid', 'true');
    await expect(page.locator('[name="qty"]').first()).toBeFocused();
    await expect(page.locator('#lead-qty-hint')).toHaveText('(друк і вишивка — від 10 одиниць, пошиття — від 20)');
    await expect(page.locator('[name="qty"]')).toHaveCount(4);
    await expect(page.locator('.chip', { hasText: 'уточнюємо' })).toHaveCount(0);
    await expect(page.locator('.chip', { hasText: 'Ще не знаю' })).toHaveCount(0);
    await page.locator('.chip', { hasText: '10–50' }).click();
    await expect(page.locator('#lead-qty-err')).toBeHidden();
  });

  test('телефон в уведомлении — ссылкой tel:, Telegram — ссылкой t.me; если tel: не принят — номер текстом', async ({ page, request, browserName }) => {
    test.skip(browserName !== 'chromium', 'одним движком');
    const name = uid();
    await fillBasic(page, name, '093 901 30 50');
    await page.fill('#lead-telegram', 'https://t.me/iprint_link');
    await humanTime(page);
    await page.locator('.lead-form__submit').click();
    await expect(page.locator('[data-lead-status]')).toContainText('Дякуємо');
    const text = JSON.parse((await telegramLog(page)).find((m) => m.method === 'sendMessage' && m.body.includes(name))!.body).text as string;
    expect(text).toContain('<b>Телефон:</b> <a href="tel:+380939013050">093 901 30 50</a>');
    expect(text).toContain('<b>Telegram:</b> <a href="https://t.me/iprint_link">@iprint_link</a>');
    expect(text).toContain('<b>Бренд/компанія:</b> — не вказано');
    expect(text).toContain('<b>Тираж:</b> 10–50');
    // запасной путь: Telegram отверг tel: → сообщение уходит без ссылки, заявка не теряется
    const n2 = uid('NO_TEL');
    const r = await request.post('/api/lead', { headers: { accept: 'application/json' }, multipart: { name: n2, phone: '+38 093 901 30 50', qty: '51–200', consent: '1' } });
    expect((await r.json()).ok).toBe(true);
    const t2 = JSON.parse((await telegramLog(page)).find((m) => m.method === 'sendMessage' && m.body.includes(n2))!.body).text as string;
    expect(t2).toContain('<b>Телефон:</b> +38 093 901 30 50');
  });

  test('старая форма из кэша (одно поле contact) — разбирается в Telegram, телефон или текст', async ({ request }) => {
    const cases: [string, string][] = [
      ['@old_form_user', '<b>Telegram:</b> <a href="https://t.me/old_form_user">@old_form_user</a>'],
      ['093 901 30 50', '<b>Телефон:</b> <a href="tel:+380939013050">093 901 30 50</a>'],
      ['пишіть <ab>', '<b>Телефон:</b> пишіть &lt;ab&gt;'],
    ];
    for (const [contact, expected] of cases) {
      const name = uid();
      const r = await request.post('/api/lead', { headers: { accept: 'application/json' }, multipart: { name, contact, qty: '10–50', consent: '1' } });
      expect((await r.json()).ok, contact).toBe(true);
      const log = await (await request.get(`${MOCK}/__log`)).json() as { method: string; body: string }[];
      const text = JSON.parse(log.find((m) => m.method === 'sendMessage' && m.body.includes(name))!.body).text as string;
      expect(text, contact).toContain(expected);
    }
    // старая форма без тиража — принимается, в уведомлении «— не вказано»; новая форма без тиража — по-прежнему ошибка
    const name = uid();
    const r = await request.post('/api/lead', { headers: { accept: 'application/json' }, multipart: { name, contact: '0939013050', consent: '1' } });
    expect((await r.json()).ok).toBe(true);
    const log = await (await request.get(`${MOCK}/__log`)).json() as { method: string; body: string }[];
    expect(JSON.parse(log.find((m) => m.method === 'sendMessage' && m.body.includes(name))!.body).text).toContain('<b>Тираж:</b> — не вказано');
    const fresh = await request.post('/api/lead', { headers: { accept: 'application/json' }, multipart: { name: uid(), phone: '0939013050', consent: '1' } });
    expect(await fresh.json()).toMatchObject({ ok: false, error: 'qty', field: 'qty' });
  });

  test('боевые адреса в обработчике совпадают с адресом сайта', () => {
    const site = JSON.parse(fs.readFileSync('src/content/site.json', 'utf8'));
    const host = new URL(site.url).hostname;
    const worker = fs.readFileSync('worker/index.ts', 'utf8');
    expect(worker).toContain(`PROD_HOSTS = ['${host}', 'www.${host}']`);
  });

  test('чужой или «null» Origin — отказ, без падения обработчика', async ({ request }) => {
    for (const origin of ['https://evil.example', 'null']) {
      const r = await request.post('/api/lead', { headers: { origin, accept: 'application/json' }, multipart: { name: 'a', ...BASE } });
      expect(r.status()).toBe(403);
      expect((await r.json()).error).toBe('origin');
    }
  });

  test('лимит файла одинаковый на сайте и в обработчике', () => {
    const site = JSON.parse(fs.readFileSync('src/content/site.json', 'utf8'));
    const wr = fs.readFileSync('wrangler.jsonc', 'utf8');
    expect(wr).toContain(`"LEAD_MAX_FILE_MB": "${site.lead.maxFileMb}"`);
  });

  test('несуществующая страница — 404 с понятным текстом', async ({ page }) => {
    const res = await page.goto('/takoyi-storinky-nemaye/');
    expect(res?.status()).toBe(404);
    await expect(page.locator('h1')).toContainText('немає');
  });
});
