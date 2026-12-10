/**
 * Вставки в тексты Довідника: строки «[[…]]» в .md превращаются в <!--MEDIA:…--> (dovidnyk.ts),
 * а здесь — в фото (через оптимизацию Astro), схемы и калькулятор.
 *   [[ТЕХНОЛОГІЇ_ФОТО]]                 — полоса реальных работ iPrint: шовкотрафарет, DTF, вишивка
 *   [[РАСТР_СХЕМА]]                     — схема «точка шовкотрафарету ↔ цифрового друку»
 *   [[КАЛЬКУЛЯТОР_БІРОК]]               — сколько бирок выйдет из стрічки
 *   [[ФОТО: dovidnyk/файл.jpg | alt | підпис]] — фото из src/assets/images/dovidnyk
 *   [[ФОТО: опис без файла]]            — фото ещё не подобрано: ничего не выводится
 */
import { getImage } from 'astro:assets';
import { img, MAX_PHOTO_W } from './images';
import { esc, meta } from './dovidnyk';

/** Набор ширин для srcset: от ширины показа до 2× (Retina), не шире исходника и не шире MAX_PHOTO_W. */
export function photoWidths(display: number, srcWidth: number): number[] {
  const cap = Math.min(srcWidth, MAX_PHOTO_W);
  const ws = [display, Math.round(display * 1.5), display * 2].map((w) => Math.min(w, cap));
  return [...new Set(ws)].sort((a, b) => a - b);
}

/** Фото в тексте: блок до 520 px шириной (`.dv-photo`), в полосе из трёх — до ~320 px. */
const PHOTO = {
  main: { display: 520, sizes: '(min-width: 600px) 520px, calc(100vw - 40px)' },
  strip: { display: 320, sizes: '(min-width: 1024px) 320px, (min-width: 600px) 33vw, 50vw' },
};

async function photo(key: string, alt: string, caption = '', kind: keyof typeof PHOTO = 'main'): Promise<string> {
  const src = img(key)!;
  const { display, sizes } = PHOTO[kind];
  const imgs = await Promise.all(photoWidths(display, src.width).map((w) => getImage({ src, width: w, format: 'webp' })));
  const first = imgs[0];
  const w = first.attributes.width as number;
  const h = Math.round(w * src.height / src.width);
  const srcset = imgs.map((o) => `${o.src} ${o.attributes.width}w`).join(', ');
  // draggable=false и data-protect (на .dv-main) — защита от «Сохранить картинку как» (владелец 10.12.2026)
  return `<figure class="dv-photo"><img src="${first.src}" srcset="${srcset}" sizes="${sizes}" width="${w}" height="${h}" alt="${esc(alt)}" loading="lazy" decoding="async" draggable="false">${caption ? `<figcaption>${esc(caption)}</figcaption>` : ''}</figure>`;
}

async function techStrip(): Promise<string> {
  const items: [string, string, string][] = [
    ['dovidnyk/shovkotrafaret-bahatokolirnyi-druk-it-step-futbolka.jpg', 'Шовкотрафаретний друк: яскравий багатоколірний принт на чорній футболці', 'Шовкотрафаретний друк — багато кольорів, щільні фарби на темному'],
    ['dovidnyk/dtf-prizvyshcha-na-kofrakh-na-zmiitsi.jpg', 'DTF-друк: однаковий принт і різні прізвища на чорних кофтах', 'DTF — повний колір і персоналізація'],
    ['dovidnyk/vyshyvka-monohrama-chervona-na-rozhevomu-atlasi.jpg', 'Машинна вишивка: червона монограма на рожевому атласі', 'Вишивка — зображення нитками, рельєф стібків'],
  ];
  const figs = await Promise.all(items.map(([k, a, c]) => photo(k, a, c, 'strip')));
  return `<div class="dv-strip">${figs.join('')}</div>`;
}

/** Схема растра: один и тот же переход тона точками разного шага (увеличено). */
function halftone(): string {
  const panel = (x0: number, step: number, fill: string) => {
    let dots = '';
    for (let y = step / 2; y < 150; y += step) for (let x = step / 2; x < 220; x += step) {
      const t = x / 220;                         // тон: слева насыщенно, справа уходит в ткань
      const r = (step / 2) * Math.sqrt(Math.max(0, 1 - t)) * 0.98;
      if (r > 0.25) dots += `<circle cx="${(x0 + x).toFixed(1)}" cy="${(y + 30).toFixed(1)}" r="${r.toFixed(2)}"/>`;
    }
    return `<g fill="${fill}">${dots}</g>`;
  };
  return `<figure class="dv-scheme"><svg viewBox="0 0 500 226" role="img" aria-label="Схема: той самий плавний перехід тону, збільшено. Ліворуч — шовкотрафаретний друк, точки великі й рідкі; праворуч — цифровий друк, точки дрібні й часті.">
<rect width="500" height="226" rx="10" fill="#22201c"/>
<text x="20" y="20" fill="#E8E4DA" font-size="13" font-family="Manrope Variable,Manrope,Arial,sans-serif" font-weight="700">Шовкотрафаретний друк</text>
<text x="260" y="20" fill="#E8E4DA" font-size="13" font-family="Manrope Variable,Manrope,Arial,sans-serif" font-weight="700">Цифровий друк (DTF, DTG)</text>
<clipPath id="dvhtA"><rect x="20" y="30" width="220" height="150"/></clipPath><clipPath id="dvhtB"><rect x="260" y="30" width="220" height="150"/></clipPath>
<g clip-path="url(#dvhtA)">${panel(20, 18, '#A5F200')}</g>
<g clip-path="url(#dvhtB)">${panel(260, 3.2, '#A5F200')}</g>
<text x="20" y="200" fill="#A5F200" font-size="12" font-family="Manrope Variable,Manrope,Arial,sans-serif" font-weight="600">≈ 50 точок на дюйм</text><text x="20" y="215" fill="#B9B4A9" font-size="11" font-family="Manrope Variable,Manrope,Arial,sans-serif" font-weight="500">помітні зблизька</text>
<text x="260" y="200" fill="#A5F200" font-size="12" font-family="Manrope Variable,Manrope,Arial,sans-serif" font-weight="600">≈ 300 точок на дюйм</text><text x="260" y="215" fill="#B9B4A9" font-size="11" font-family="Manrope Variable,Manrope,Arial,sans-serif" font-weight="500">не видно навіть зблизька</text>
</svg><figcaption>Збільшено. Той самий перехід тону: у шовкотрафаретного друку точка в 3–6 разів більша; її видно під лупою 10× і зблизька на портретах.</figcaption></figure>`;
}

function calculator(): string {
  return `<form class="dv-calc" data-dv-calc onsubmit="return false" aria-labelledby="dv-calc-t">
<p class="dv-calc__t" id="dv-calc-t">Калькулятор: скільки бірок вийде зі стрічки</p>
<div class="dv-calc__row">
<label>Довжина стрічки, м<input type="number" inputmode="decimal" min="1" step="1" value="50" name="m"></label>
<label>Довжина однієї бірки разом із проміжком, мм<input type="number" inputmode="decimal" min="5" step="1" value="80" name="l"></label>
</div>
<p class="dv-calc__res" aria-live="polite"><span>Вийде приблизно</span> <output name="r">625</output> <span>бірок</span></p>
<p class="dv-calc__note">Розрахунок: довжина стрічки ÷ довжина бірки з проміжком. На початку й у кінці бобіни частину стрічки залишають на заправку.</p>
</form>`;
}

/** Заменить все вставки в готовом HTML вопроса. */
export async function applyMedia(html: string): Promise<string> {
  const parts = html.split(/<!--MEDIA:([^>]*?)-->/);
  let out = '';
  for (let i = 0; i < parts.length; i++) {
    if (i % 2 === 0) { out += parts[i]; continue; }
    const key = decodeURIComponent(parts[i]);
    if (key === 'ТЕХНОЛОГІЇ_ФОТО') out += await techStrip();
    else if (key === 'РАСТР_СХЕМА') out += halftone();
    else if (key === 'КАЛЬКУЛЯТОР_БІРОК') out += calculator();
    else if (key.startsWith('ЗАГЛУШКА|')) {
      // место под фото, которое ещё снимут: видно только в тестовой версии
      const [, n, text] = key.split('|');
      if (meta.draft) out += `<figure class="dv-todo-photo"><div class="dv-todo-photo__box" aria-hidden="true"><b>ФОТО ${n}</b><span>буде додано</span></div><figcaption>${esc(text)}</figcaption></figure>`;
    }
    else {
      const m = key.match(/^ФОТО:\s*([^|]+?)\s*(?:\|\s*([^|]+?)\s*(?:\|\s*(.+?))?)?\s*$/);
      if (m && /\.(jpe?g|png|webp|avif)$/i.test(m[1])) out += await photo(m[1], m[2] ?? '', m[3] ?? '');
      // описание без файла — фото ещё не подобрано, ничего не выводим
    }
  }
  return out;
}
