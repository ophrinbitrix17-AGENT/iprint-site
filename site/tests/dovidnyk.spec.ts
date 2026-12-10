import { test, expect } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';

const SECTIONS = ['/dovidnyk/sposoby-druku/', '/dovidnyk/shovkotrafaret/', '/dovidnyk/dtf/', '/dovidnyk/vyshyvka/', '/dovidnyk/birky-ta-strichky/', '/dovidnyk/dohliad/', '/dovidnyk/varianty-druku/', '/dovidnyk/yak-zamovyty/', '/dovidnyk/poshyttia/'];
const ALL = ['/dovidnyk/', ...SECTIONS, '/dovidnyk/slovnyk/'];
const graphOf = async (page: import('@playwright/test').Page) => JSON.parse((await page.locator('script[type="application/ld+json"]').textContent())!)['@graph'] as Record<string, any>[];
const typesOf = (g: Record<string, any>[]) => g.flatMap((n) => [].concat(n['@type']));

test.describe('Довідник', () => {
  for (const path of ALL) {
    test(`${path}: открывается, один H1, крошки, дерево навигации, без прокрутки вбок`, async ({ page }) => {
      const res = await page.goto(path);
      expect(res?.status()).toBe(200);
      await expect(page.locator('h1')).toHaveCount(1);
      await expect(page.locator('.dv-head .crumbs a').first()).toHaveAttribute('href', '/');
      await expect(page.locator('.dv-nav a[href="/dovidnyk/slovnyk/"]')).toHaveCount(1);
      const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
      expect(overflow).toBeLessThanOrEqual(1);
      expect(typesOf(await graphOf(page))).toContain('BreadcrumbList');
    });
  }

  for (const path of SECTIONS) {
    test(`${path}: вопросы с короткими ответами, FAQPage совпадает с видимыми вопросами, автор`, async ({ page }) => {
      await page.goto(path);
      const titles = await page.locator('.dv-q h2').allTextContents();
      expect(titles.length).toBeGreaterThanOrEqual(5);
      await expect(page.locator('.dv-q .dv-short')).toHaveCount(titles.length);
      const g = await graphOf(page);
      const faq = g.find((n) => [].concat(n['@type']).includes('FAQPage' as never))!;
      expect(faq.mainEntity.map((q: { name: string }) => q.name)).toEqual(titles.map((t) => t.trim()));
      for (const q of faq.mainEntity) expect(q.acceptedAnswer.text.length).toBeGreaterThan(40);
      const art = g.find((n) => n['@type'] === 'Article')!;
      expect(art.author.jobTitle).toBe('Головний технолог');
      expect(art.author.worksFor['@id']).toBe('https://iprint.com.ua/#org');
      // текущий раздел раскрыт в дереве, у вопросов латинские якоря
      const ids = await page.locator('.dv-q').evaluateAll((els) => els.map((e) => e.id));
      for (const id of ids) expect(id).toMatch(/^[a-z0-9-]+$/);
      await expect(page.locator('.dv-nav__sec.is-cur .dv-nav__qs a')).toHaveCount(titles.length);
    });
  }

  test('ссылки «Див. також» ведут на существующие вопросы', async ({ page }) => {
    const anchors = new Set<string>();
    for (const p of SECTIONS) { await page.goto(p); for (const id of await page.locator('.dv-q').evaluateAll((els) => els.map((e) => e.id))) anchors.add(`${p}#${id}`); }
    for (const p of SECTIONS) {
      await page.goto(p);
      const hrefs = await page.locator('.dv-see a').evaluateAll((els) => els.map((e) => e.getAttribute('href')!));
      for (const h of hrefs) {
        if (h.includes('#')) expect(anchors.has(h), h).toBe(true);
        else expect(['/dovidnyk/slovnyk/', ...SECTIONS]).toContain(h);
      }
    }
  });

  test('калькулятор бірок считает: 50 м и 80 мм → 625', async ({ page }) => {
    await page.goto('/dovidnyk/birky-ta-strichky/');
    const f = page.locator('[data-dv-calc]');
    await f.locator('input[name="m"]').fill('50');
    await f.locator('input[name="l"]').fill('80');
    await expect(f.locator('output')).toHaveText('625');
    await f.locator('input[name="m"]').fill('100');
    await expect(f.locator('output')).toHaveText('1250');
  });

  test('фото Довідника загрузились и имеют alt', async ({ page }) => {
    test.setTimeout(120_000);   // 9 разделов, ~45 фото; на iPhone (DPR 3) грузятся варианты до 1040–1200 px
    for (const p of SECTIONS) {
      await page.goto(p);
      const imgs = page.locator('.dv-main img');
      for (let i = 0; i < await imgs.count(); i++) {
        const im = imgs.nth(i); await im.scrollIntoViewIfNeeded();
        expect((await im.getAttribute('alt'))?.length ?? 0).toBeGreaterThan(10);
        await expect.poll(() => im.evaluate((e: HTMLImageElement) => e.complete && e.naturalWidth > 0)).toBe(true);
      }
    }
  });

  test('Словник: DefinedTermSet с терминами и якорями', async ({ page }) => {
    await page.goto('/dovidnyk/slovnyk/');
    const n = await page.locator('.gl__item').count();
    expect(n).toBeGreaterThanOrEqual(10);
    const set = (await graphOf(page)).find((x) => x['@type'] === 'DefinedTermSet')!;
    expect(set.hasDefinedTerm.length).toBe(n);
  });

  test('меню «Довідник» в шапке ведёт на стартовую страницу', async ({ page, isMobile }) => {
    await page.goto('/');
    if (isMobile || (page.viewportSize()?.width ?? 0) < 900) {
      await page.locator('[data-menu-toggle]').click();
      await page.locator('#mnav a', { hasText: 'Довідник' }).click();
    } else {
      await page.locator('.hdr__nav a', { hasText: 'Довідник' }).click();
    }
    await expect(page).toHaveURL(/\/dovidnyk\/$/);
  });

  test('телефон: кнопка «Зміст Довідника» открывает дерево и закрывается после выбора вопроса', async ({ page }) => {
    test.skip((page.viewportSize()?.width ?? 0) >= 1024, 'только узкие экраны');
    await page.goto('/dovidnyk/shovkotrafaret/');
    const btn = page.locator('.dv-drawer__btn');
    await expect(page.locator('#dv-nav')).toBeHidden();
    await btn.click();
    await expect(btn).toHaveAttribute('aria-expanded', 'true');
    // последний пункт списка можно нажать: его не закрывает нижняя панель (рецензия 03.12)
    const last = page.locator('.dv-nav__gloss');
    await last.scrollIntoViewIfNeeded();
    const hit = await last.evaluate((el) => { const r = el.getBoundingClientRect(); const top = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2); return !!top && el.contains(top); });
    expect(hit).toBe(true);
    await page.locator('.dv-nav__sec.is-cur .dv-nav__qs a').nth(2).click();
    await expect(btn).toHaveAttribute('aria-expanded', 'false');
    await expect(page).toHaveURL(/#[a-z0-9-]+$/);
  });

  test('компьютер: дерево слева всегда видно, текущий вопрос подсвечивается при прокрутке', async ({ page }) => {
    test.skip((page.viewportSize()?.width ?? 0) < 1024, 'только широкие экраны');
    await page.goto('/dovidnyk/sposoby-druku/');
    await expect(page.locator('#dv-nav')).toBeVisible();
    const third = page.locator('.dv-q').nth(2);
    await third.scrollIntoViewIfNeeded();
    await page.evaluate(() => window.scrollBy(0, 40));
    const id = await third.getAttribute('id');
    await expect(page.locator(`.dv-nav a[data-q="${id}"]`)).toHaveClass(/is-active/);
    await page.evaluate(() => window.scrollTo(0, document.body.scrollHeight));
    await expect(page.locator('#dv-nav')).toBeInViewport();
  });

  test('доступность (axe): раздел и словник — светлая и тёмная тема', async ({ page }) => {
    test.slow(); // 6 прогонов axe; WebKit на слабой машине не укладывается в 30 с (09.12)
    for (const p of ['/dovidnyk/', '/dovidnyk/sposoby-druku/', '/dovidnyk/slovnyk/']) {
      for (const theme of ['light', 'dark']) {
        await page.goto(p);
        if (theme === 'dark') { await page.evaluate(() => { document.documentElement.dataset.theme = 'dark'; }); await page.waitForTimeout(400); }
        const res = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21aa', 'wcag22aa']).analyze();
        const bad = res.violations.filter((v) => v.impact === 'serious' || v.impact === 'critical').map((v) => `${p} ${theme}: ${v.id} → ${v.nodes.slice(0, 3).map((n) => n.target.join(' ')).join(', ')}`);
        expect(bad).toEqual([]);
      }
    }
  });
});
