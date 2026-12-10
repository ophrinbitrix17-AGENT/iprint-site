/**
 * Довідник: разбор текстов src/content/dovidnyk/*.md в структуру для страниц и разметки.
 * Один источник: видимый текст, навигация, Словник и JSON-LD строятся из одних и тех же данных.
 * Формат раздела: «# H1», вводный текст, затем «## Питання?» → «**Коротка відповідь.** …» → подробности → «**Див. також:** …».
 */
import meta from '../content/dovidnyk/index.json';
import { isProductionBuild } from './build-env.mjs';

const raw = import.meta.glob('../content/dovidnyk/*.md', { query: '?raw', import: 'default', eager: true }) as Record<string, string>;
const file = (name: string) => raw[`../content/dovidnyk/${name}.md`] ?? '';

export const ILLUSTRATION = '[[ILLUSTR]]';

/** Фото, которые ещё нужно снять: номер, что снять, раздел. Порядок стабилен (разделы разбираются по порядку). */
export const photoTodo: { n: number; text: string; page: string }[] = [];
let currentPage = '';

/** «1 питання / 3 питання / 9 питань» */
export const qWord = (n: number) => { const m10 = n % 10, m100 = n % 100; return `${n} ${m10 === 1 && m100 !== 11 ? 'питання' : m10 >= 2 && m10 <= 4 && (m100 < 12 || m100 > 14) ? 'питання' : 'питань'}`; };

/** Латинский якорь по КМУ-2010 (упрощённо). */
export function slugify(s: string, max = 7): string {
  const map: Record<string, string> = { а: 'a', б: 'b', в: 'v', г: 'h', ґ: 'g', д: 'd', е: 'e', є: 'ie', ж: 'zh', з: 'z', и: 'y', і: 'i', ї: 'i', й: 'i', к: 'k', л: 'l', м: 'm', н: 'n', о: 'o', п: 'p', р: 'r', с: 's', т: 't', у: 'u', ф: 'f', х: 'kh', ц: 'ts', ч: 'ch', ш: 'sh', щ: 'shch', ь: '', ю: 'iu', я: 'ia', ы: 'y', э: 'e', ё: 'io', ъ: '' };
  return s.toLowerCase().replace(/['’ʼ]/g, '').split('').map((c) => map[c] ?? c).join('')
    .replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').split('-').filter(Boolean).slice(0, max).join('-');
}

export const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const MARK = /\[((?:перевірити|підтвердити|факт від власника|погодити з власником)[^\]]*)\]/gi;
/** Блочные вставки «[[…]]» (фото, схемы, калькулятор) — подставляются на странице (dovidnyk-media.ts). */
const BLOCK = /^\s*\[\[([^\]]+)\]\]\s*$/;

/** Текст без разметки — для JSON-LD и описаний. */
export function plain(md: string): string {
  return md.replace(/^\s*\[\[[^\]]+\]\]\s*$/gm, '').replace(/^\s*(?:[-*]|\d+[.)]|>|#+)\s+/gm, '').replace(MARK, '').replace(/\[([^\]]+)\]\([^)]*\)/g, '$1').replace(/\*\*|__|`/g, '').replace(/(^|\s)\*(\S[^*]*?)\*/g, '$1$2').replace(/\s+/g, ' ').replace(/\s+([.,;:])/g, '$1').trim();
}

export interface Question { title: string; id: string; short: string; html: string; plainText: string; section: string; }
export interface Section { slug: string; h1: string; leadHtml: string; leadPlain: string; questions: Question[]; nav: string; icon: string; title: string; description: string; }

/** Где искать ссылки «Див. також»: заголовок вопроса → адрес. Заполняется после разбора всех разделов. */
const linkIndex = new Map<string, string>();
const norm = (s: string) => s.toLowerCase().replace(/[«»"'’ʼ?.!:]/g, '').replace(/\s+/g, ' ').trim();

function inline(t: string): string {
  let s = esc(t);
  // пометка для владельца на превью: «перевірити» + вопрос во всплывающей подсказке
  s = s.replace(MARK, (_, q: string) => { const note = q.replace(/^(?:перевірити|підтвердити|факт від власника|погодити з власником)\s*:?\s*/i, ''); return `<mark class="check"${note ? ` title="${note}"` : ''}>перевірити${note ? `<span class="check__q">: ${note}</span>` : ''}</mark>`; });
  s = s.replace(/\[([^\]]+)\]\(([^)]+)\)/g, (_, txt: string) => {
    const href = linkIndex.get(norm(txt));
    return href ? `<a href="${href}">${txt}</a>` : txt;
  });
  s = s.replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>').replace(/(^|[\s(«])\*(?!\s)([^*]+?)\*(?!\*)/g, '$1<em>$2</em>');
  s = s.replace(/`(.+?)`/g, '<code>$1</code>');
  return s;
}

function table(rows: string[]): string {
  const cells = (r: string) => r.trim().replace(/^\||\|$/g, '').split('|').map((c) => c.trim());
  const head = cells(rows[0]);
  const body = rows.slice(2).map(cells);
  return `<div class="dv-table" role="region" aria-label="${esc(plain(head[0] || 'Таблиця'))}" tabindex="0"><table><thead><tr>${head.map((h) => `<th scope="col">${inline(h)}</th>`).join('')}</tr></thead><tbody>${body.map((r) => `<tr>${r.map((c, i) => (i === 0 ? `<th scope="row">${inline(c)}</th>` : `<td>${inline(c)}</td>`)).join('')}</tr>`).join('')}</tbody></table></div>`;
}

/** Основы слов для нечёткого сравнения названий (первые 5 букв значимых слов). */
const stems = (s: string) => new Set(s.toLowerCase().replace(/[^a-zа-яіїєґ0-9 ]/gi, ' ').split(/\s+/).filter((w) => w.length > 2 && !/^(чи|що|як|які|яка|для|або|від|про|при|розділ|словник)$/.test(w)).map((w) => w.slice(0, 5)));
/** Найти адрес по тексту ссылки: явный адрес → точное совпадение заголовка → раздел → Словник → похожий вопрос (≥ 70 % общих основ). */
function resolve(text: string, explicit?: string): string | undefined {
  if (explicit && explicit.startsWith('/dovidnyk/')) return explicit;
  const t = text.replace(/\s*\((?:розділ|Словник)[^)]*\)\s*$/i, '').replace(/[«»"]/g, '').trim();
  const exact = linkIndex.get(norm(t)); if (exact) return exact;
  const sec = t.match(/^розділ\s+(.+)$/i);
  if (sec) return linkIndex.get(norm(sec[1])) ?? sectionAlias(sec[1]);
  if (/^словник/i.test(t) || /\(Словник\)/.test(text)) return '/dovidnyk/slovnyk/';
  const a = stems(t); if (!a.size) return undefined;
  let best: string | undefined; let score = 0;
  for (const [title, href] of questionTitles) { const b = stems(title); let c = 0; a.forEach((x) => { if (b.has(x)) c++; }); const s = c / a.size; if (s > score) { score = s; best = href; } }
  return score >= 0.7 ? best : undefined;
}
const questionTitles = new Map<string, string>();
function sectionAlias(name: string): string | undefined {
  const n = norm(name);
  if (/^технолог|^способи друку/.test(n)) return '/dovidnyk/sposoby-druku/';
  if (/^шовкотрафарет/.test(n)) return '/dovidnyk/shovkotrafaret/';
  if (/^бірки|^стрічки/.test(n)) return '/dovidnyk/birky-ta-strichky/';
  if (/^dtf/.test(n)) return '/dovidnyk/dtf/';
  if (/вишивк/.test(n)) return '/dovidnyk/vyshyvka/';
  if (/^догляд/.test(n)) return '/dovidnyk/dohliad/';
  if (/^пошиття|^пошив/.test(n)) return '/dovidnyk/poshyttia/';
  if (/^варіанти/.test(n)) return '/dovidnyk/varianty-druku/';
  if (/^як проходить замовлення|^як замовити/.test(n)) return '/dovidnyk/yak-zamovyty/';
  return undefined;
}

function seeAlso(list: string, label: string): string {
  const seen = new Set<string>();
  const items = list.replace(/\.\s*$/, '').split(/\s*[·;]\s*/).map((x) => x.trim()).filter(Boolean).map((x) => {
    const m = x.match(/^\[([^\]]+)\]\(([^)]*)\)$/);
    const raw = m ? m[1] : x;
    const href = resolve(raw, m?.[2]);
    if (!href || seen.has(href)) return '';
    seen.add(href);
    const txt = raw.replace(/\s*\((?:розділ|Словник)[^)]*\)\s*$/i, '').replace(/^[«"]|[»"]$/g, '').replace(/^розділ\s+[«"]?([^»"]+)[»"]?$/i, 'Розділ «$1»').trim();
    return `<li><a class="dv-see__link" href="${href}"><span>${esc(txt)}</span><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12h14M13 6l6 6-6 6"/></svg></a></li>`;
  }).filter(Boolean);
  return items.length ? `<nav class="dv-see" aria-label="${esc(label)}"><p class="dv-see__label">${esc(label)}</p><ul role="list">${items.join('')}</ul></nav>` : '';
}

/** Markdown-блок → HTML. Поддерживает: абзацы, списки, таблицы, цитаты, H3, «Коротка відповідь», «Див. також», иллюстрацию. */
export function render(md: string, opts: { illustration?: string; shortLabel?: string; seeLabel?: string } = {}): string {
  const lines = md.split(/\r?\n/);
  const out: string[] = [];
  let i = 0;
  const isBlockStart = (l: string) => /^(\||#|>|\s*[-*] |\s*\d+[.)] |---+\s*$)/.test(l) || BLOCK.test(l);
  while (i < lines.length) {
    const l = lines[i];
    if (!l.trim() || /^---+\s*$/.test(l.trim())) { i++; continue; }
    if (l.trim() === ILLUSTRATION) { out.push(opts.illustration ?? ''); i++; continue; }
    const blk = l.match(BLOCK);
    if (blk) {
      let key = blk[1].trim();
      // фото ещё нет (описание без файла) → сквозной номер заглушки «ФОТО N» для съёмки (владелец 04.12)
      const ph = key.match(/^ФОТО:\s*([^|]+?)\s*$/);
      if (ph && !/\.(jpe?g|png|webp|avif)$/i.test(ph[1])) { photoTodo.push({ n: photoTodo.length + 1, text: ph[1], page: currentPage }); key = `ЗАГЛУШКА|${photoTodo.length}|${ph[1]}`; }
      out.push(`<!--MEDIA:${encodeURIComponent(key)}-->`); i++; continue;
    }
    if (/^\|/.test(l)) { const r: string[] = []; while (i < lines.length && /^\|/.test(lines[i])) r.push(lines[i++]); out.push(table(r)); continue; }
    if (/^\s*[-*] /.test(l)) { const r: string[] = []; while (i < lines.length && /^\s*[-*] /.test(lines[i])) r.push(lines[i++].replace(/^\s*[-*] /, '')); out.push(`<ul>${r.map((x) => `<li>${inline(x)}</li>`).join('')}</ul>`); continue; }
    if (/^\s*\d+[.)] /.test(l)) { const r: string[] = []; while (i < lines.length && /^\s*\d+[.)] /.test(lines[i])) r.push(lines[i++].replace(/^\s*\d+[.)] /, '')); out.push(`<ol>${r.map((x) => `<li>${inline(x)}</li>`).join('')}</ol>`); continue; }
    if (/^>/.test(l)) { const r: string[] = []; while (i < lines.length && /^>/.test(lines[i])) r.push(lines[i++].replace(/^>\s?/, '')); out.push(`<p class="dv-note">${inline(r.join(' '))}</p>`); continue; }
    if (/^#+ /.test(l)) { out.push(`<h3 class="dv-h3">${inline(l.replace(/^#+ /, ''))}</h3>`); i++; continue; }
    const p: string[] = [];
    while (i < lines.length && lines[i].trim() && !isBlockStart(lines[i])) p.push(lines[i++]);
    if (!p.length) { i++; continue; }
    const txt = p.join(' ');
    const short = txt.match(/^\*\*Коротка відповідь[.:]?\*\*\s*(.*)$/);
    const see = txt.match(/^\*\*Див\. також[.:]?\*\*\s*(.*)$/);
    if (short) out.push(`<div class="dv-short"><p class="dv-short__label"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M13 2 4 14h7l-1 8 9-12h-7l1-8Z"/></svg>${esc(opts.shortLabel ?? 'Коротка відповідь')}</p><p>${inline(short[1])}</p></div>`);
    else if (see) out.push(seeAlso(see[1], opts.seeLabel ?? 'Див. також'));
    else out.push(`<p>${inline(txt)}</p>`);
  }
  return out.join('\n');
}

function parseSection(slug: string): Omit<Section, 'questions'> & { qRaw: { title: string; body: string }[] } {
  const md = file(slug);
  const s = (meta.sections as Record<string, { nav: string; icon: string; title: string; description: string }>)[slug];
  const h1 = (md.match(/^# (.+)$/m) ?? [, s.nav])[1]!.trim();
  const rest = md.replace(/^# .+$/m, '');
  const parts = rest.split(/\n## /);
  const qRaw = parts.slice(1).map((p) => { const [h, ...b] = p.split('\n'); return { title: h.trim(), body: b.join('\n') }; });
  return { slug, h1, leadHtml: '', leadPlain: plain(parts[0].split('\n').filter((l) => l.trim() && !/^\|/.test(l)).slice(0, 1).join(' ')), ...s, qRaw, ...{ lead: parts[0] } } as any;
}

// Боевая сборка не должна выпускать черновик: пометки «[підтвердити]» и флаг draft — только для превью.
if (isProductionBuild()) {
  const left = Object.entries(raw).filter(([, t]) => new RegExp(MARK.source, 'i').test(t)).map(([f]) => f);
  if (meta.draft || left.length) throw new Error(`Довідник: черновик в боевой сборке (draft=${meta.draft}; пометки в ${left.join(', ') || '—'})`);
}

const order = meta.groups.flatMap((g) => g.sections).filter((s) => file(s));   // раздел без текста ещё не публикуется
const pre = order.map(parseSection);
// индекс ссылок по заголовкам вопросов (и по названиям разделов)
for (const s of pre) {
  linkIndex.set(norm(s.h1), `/dovidnyk/${s.slug}/`);
  linkIndex.set(norm(s.nav), `/dovidnyk/${s.slug}/`);
  const used = new Set<string>();
  for (const q of s.qRaw) {
    const base = slugify(q.title); let id = base; let k = 2; while (used.has(id)) id = `${base}-${k++}`; used.add(id);
    (q as any).id = id;
    linkIndex.set(norm(q.title), `/dovidnyk/${s.slug}/#${id}`);
    questionTitles.set(q.title, `/dovidnyk/${s.slug}/#${id}`);
  }
}
linkIndex.set(norm('Словник'), '/dovidnyk/slovnyk/');

export function illustrationHtml(): string {
  const il = meta.ui.illustration;
  const word = (fillPR: string, fillINT: string) => `<text x="200" y="112" text-anchor="middle" font-family="Manrope Variable,Manrope,Arial,sans-serif" font-weight="800" font-size="78" letter-spacing="2"><tspan fill="${fillPR}">PR</tspan><tspan fill="${fillINT}">INT</tspan></text>`;
  return `<div class="dv-illus">
<figure><svg viewBox="0 0 400 180" role="img" aria-label="${esc(il.solid.alt)}"><rect width="400" height="180" fill="#22201c"/>${word('#A5F200', '#FF8A1F')}</svg><figcaption><strong>${esc(il.solid.title)}</strong>${esc(il.solid.text)}</figcaption></figure>
<figure><svg viewBox="0 0 400 180" role="img" aria-label="${esc(il.gradient.alt)}"><defs><linearGradient id="dvgPR" gradientUnits="userSpaceOnUse" x1="70" y1="48" x2="178" y2="122"><stop offset="0" stop-color="#FFFFB0"/><stop offset=".35" stop-color="#D4FF2A"/><stop offset=".7" stop-color="#7BD400"/><stop offset="1" stop-color="#2F8A00"/></linearGradient><linearGradient id="dvgINT" gradientUnits="userSpaceOnUse" x1="178" y1="48" x2="332" y2="122"><stop offset="0" stop-color="#FFF08A"/><stop offset=".35" stop-color="#FFB02E"/><stop offset=".7" stop-color="#FF6A1A"/><stop offset="1" stop-color="#E0281E"/></linearGradient><filter id="dvGlow" x="-15%" y="-30%" width="130%" height="160%"><feGaussianBlur stdDeviation="5"/></filter><linearGradient id="dvFade" x1="0" y1="0" x2="0" y2="1"><stop offset=".45" stop-color="#fff"/><stop offset="1" stop-color="#fff" stop-opacity=".25"/></linearGradient><mask id="dvMask"><rect width="400" height="180" fill="url(#dvFade)"/></mask></defs><rect width="400" height="180" fill="#22201c"/><g filter="url(#dvGlow)">${word('#C8FF4D', '#FFA040')}</g><g mask="url(#dvMask)">${word('url(#dvgPR)', 'url(#dvgINT)')}</g></svg><figcaption><strong>${esc(il.gradient.title)}</strong>${esc(il.gradient.text)}</figcaption></figure>
</div>`;
}

const ropts = () => ({ illustration: illustrationHtml(), shortLabel: meta.ui.shortAnswer, seeLabel: meta.ui.seeAlso });

export const sections: Section[] = pre.map((s: any) => (currentPage = s.nav, {
  slug: s.slug, h1: s.h1, nav: s.nav, icon: s.icon, title: s.title, description: s.description,
  leadHtml: render(s.lead, ropts()), leadPlain: plain(s.lead.split('\n').find((l: string) => l.trim() && !/^\|/.test(l)) ?? ''),
  questions: s.qRaw.map((q: any) => {
    const short = (q.body.match(/^\*\*Коротка відповідь[.:]?\*\*\s*(.*)$/m) ?? [, ''])[1];
    const bodyNoSee = q.body.replace(/^\*\*Див\. також[.:]?\*\*.*$/m, '');
    return { title: q.title, id: q.id, section: s.slug, short: plain(short), html: render(q.body, ropts()), plainText: plain(bodyNoSee.replace(/^\|.*$/gm, '').replace(/^\*\*Коротка відповідь[.:]?\*\*\s*/m, '').replace(ILLUSTRATION, '')) };
  }),
}));

export const sectionBySlug = (slug: string) => sections.find((s) => s.slug === slug);

/** Хаб: вводный абзац и «Найчастіші питання» (вопрос → короткий ответ → ссылка). */
export function hub() {
  const md = file('hub');
  const h1 = (md.match(/^# (.+)$/m) ?? [, meta.hub.title])[1]!.trim();
  const lead = md.split('\n').filter((l) => l.trim() && !/^(#|\*\*|---|\[)/.test(l))[0] ?? '';
  const faqs: { q: string; a: string; href?: string }[] = [];
  const re = /^\*\*(.+?\?)\*\*\s*\n(.+)$/gm;
  let m: RegExpExecArray | null;
  while ((m = re.exec(md))) {
    const answer = m[2].split('→')[0].trim();
    const target = (m[2].match(/\[([^\]]+)\]\(/) ?? [])[1];
    faqs.push({ q: m[1], a: plain(answer), href: target ? linkIndex.get(norm(target)) : undefined });
  }
  return { h1, leadPlain: plain(lead), faqs };
}

export interface Term { name: string; id: string; def: string; other?: string; ru?: string; en?: string; }
export function glossary(): Term[] {
  return [...file('slovnyk').matchAll(/^\*\*([^*]+)\*\* — (.+)$/gm)].map((m) => {
    const name = m[1].trim();
    const txt = m[2];
    const pick = (re: RegExp) => (txt.match(re) ?? [])[1]?.trim().replace(/\.$/, '');
    const def = txt.split(/\s(?:Інші назви:|Рос\. —|Англ\. —)/)[0].trim();
    return { name, id: slugify(name, 5), def: `${name} — ${def}`, other: pick(/Інші назви:\s*([^]+?)(?=\s(?:Рос\. —|Англ\. —)|$)/), ru: pick(/Рос\. —\s*([^]+?)(?=\sАнгл\. —|$)/), en: pick(/Англ\. —\s*(.+)$/) };
  }).sort((a, b) => a.name.localeCompare(b.name, 'uk'));
}

/** Таблица «способы печати» из первого вопроса раздела «Способи друку» — для стартовой страницы. */
export function methodsTable(): { html: string; href: string } | null {
  const s = sectionBySlug('sposoby-druku');
  const q = s?.questions[0];
  if (!q) return null;
  const t = q.html.match(/<div class="dv-table"[\s\S]*?<\/table><\/div>/);
  return t ? { html: t[0], href: `/dovidnyk/${s!.slug}/#${q.id}` } : null;
}

export { meta };
