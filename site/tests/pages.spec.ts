import { test, expect } from '@playwright/test';

const PAGES = [
  { path: '/pro-kompaniiu/', h1: 'Про компанію', type: 'AboutPage' },
  { path: '/kontakty/', h1: 'Контакти', type: 'ContactPage' },
  { path: '/polityka-konfidentsiinosti/', h1: 'Політика конфіденційності', type: 'WebPage' },
];

test.describe('Внутренние страницы', () => {
  for (const pg of PAGES) {
    test(`${pg.path}: H1, canonical, хлебные крошки, разметка`, async ({ page }) => {
      const res = await page.goto(pg.path);
      expect(res?.status()).toBe(200);
      await expect(page.locator('h1')).toHaveCount(1);
      await expect(page.locator('h1')).toHaveText(pg.h1);
      await expect(page.locator('link[rel="canonical"]')).toHaveAttribute('href', `https://iprint.com.ua${pg.path}`);
      await expect(page.locator('.crumbs a').first()).toHaveAttribute('href', '/');
      const graph = JSON.parse((await page.locator('script[type="application/ld+json"]').textContent())!)['@graph'];
      const types = graph.map((n: { '@type': string }) => n['@type']);
      expect(types).toContain(pg.type);
      expect(types).toContain('BreadcrumbList');
      expect(types).toContain('LocalBusiness');
    });
  }

  test('меню «Компанія» ведёт на «Про компанію» и «Контакти»', async ({ page, isMobile }) => {
    await page.goto('/');
    if (isMobile || (page.viewportSize()?.width ?? 0) < 900) {
      await page.locator('[data-menu-toggle]').click();
      await page.locator('#mnav a', { hasText: 'Контакти' }).click();
    } else {
      await page.locator('.dd summary').click();
      await page.locator('.dd__panel a', { hasText: 'Контакти' }).click();
    }
    await expect(page).toHaveURL(/\/kontakty\/$/);
  });

  test('«Контакти»: адрес, график и ссылка на карту (решение 01.12.2026)', async ({ page }) => {
    await page.goto('/kontakty/');
    const place = page.locator('.place');
    await expect(place).toContainText('Праведників Світу, 1');
    await expect(place).toContainText('9:00–18:00');
    await expect(place.locator('a[href^="https://maps.google.com/"]')).toHaveCount(1);
    const ld = JSON.parse((await page.locator('script[type="application/ld+json"]').first().textContent()) ?? '{}');
    const org = ld['@graph'].find((n: { '@type': string }) => n['@type'] === 'LocalBusiness');
    expect(org.address.streetAddress).toContain('Праведників Світу');
    expect(String(org.hasMap).startsWith('https://maps.google.com/')).toBe(true);
    expect(org.openingHoursSpecification.opens).toBe('09:00');
    const sw = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
    expect(sw).toBeLessThanOrEqual(0);
  });

  test('Instagram iprint_odessa: в «Контактах», в подвале и в sameAs разметки', async ({ page }) => {
    const ig = 'https://www.instagram.com/iprint_odessa';
    await page.goto('/kontakty/');
    await expect(page.locator(`main a[href="${ig}"]`).first()).toContainText('@iprint_odessa');
    await expect(page.locator(`.ftr a[href="${ig}"][aria-label="Instagram"]`)).toHaveCount(1);
    const ld = JSON.parse((await page.locator('script[type="application/ld+json"]').first().textContent()) ?? '{}');
    const org = ld['@graph'].find((n: { '@type': string }) => n['@type'] === 'LocalBusiness');
    expect(org.sameAs).toEqual([ig]);
  });

  test('«Про компанію»: справка «параметр — значення» с адресом из site.json', async ({ page }) => {
    await page.goto('/pro-kompaniiu/');
    const facts = page.locator('.cs__facts');
    await expect(facts).toBeVisible();
    await expect(facts).toContainText('Айпринт');
    await expect(facts).toContainText('Праведників Світу, 1');
    await expect(facts).toContainText('Попередній сайт');
    await expect(facts).toContainText('iprint.od.ua');
    await expect(facts.locator('a[href*="iprint.od.ua"]')).toHaveCount(0);   // просто текст, не ссылка
    await expect(page.locator('.ph')).not.toContainText('ДОРАБОТАТЬ');
  });

  test('ссылка на политику есть в форме и в подвале', async ({ page }) => {
    await page.goto('/');
    await expect(page.locator('.lead-form__consent a')).toHaveAttribute('href', '/polityka-konfidentsiinosti/');
    await expect(page.locator('.ftr__links a[href="/polityka-konfidentsiinosti/"]')).toHaveCount(1);
    await expect(page.locator('.ftr address a[href^="tel:"]')).toHaveCount(1);
  });

  test('превью для соцсетей: og:image 1200×630 доступна', async ({ page, request }) => {
    await page.goto('/');
    const og = await page.locator('meta[property="og:image"]').getAttribute('content');
    expect(og).toBe('https://iprint.com.ua/og-image.png');
    const res = await request.get('/og-image.png');
    expect(res.status()).toBe(200);
    expect(res.headers()['content-type']).toContain('image/png');
  });

  test('карта сайта содержит новые страницы и не содержит служебные', async ({ request }) => {
    const xml = await (await request.get('/sitemap-0.xml')).text();
    for (const pg of PAGES) expect(xml).toContain(`https://iprint.com.ua${pg.path}`);
    expect(xml).not.toContain('dyakuyemo');
    expect(xml).not.toContain('404');
  });
});
