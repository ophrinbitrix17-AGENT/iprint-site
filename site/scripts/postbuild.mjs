// После сборки: заголовки для Cloudflare (_headers).
// Не боевая сборка (правило — src/lib/build-env.mjs: SITE_ENV=production и ветка main) — запрет индексации на всём зеркале (X-Robots-Tag), плюс базовые заголовки безопасности.
import fs from 'node:fs';
import { isProductionBuild, buildEnvLabel } from '../src/lib/build-env.mjs';
const prod = isProductionBuild();
const lines = [
  '/*',
  '  X-Content-Type-Options: nosniff',
  '  Referrer-Policy: strict-origin-when-cross-origin',
  '  Permissions-Policy: camera=(), microphone=(), geolocation=()',
  ...(prod ? [] : ['  X-Robots-Tag: noindex, nofollow']),
  '',
  '/_astro/*',
  '  Cache-Control: public, max-age=31536000, immutable',
  '',
];
fs.writeFileSync('dist/_headers', lines.join('\n'));
console.log(`[postbuild] _headers записан (${buildEnvLabel()})`);

// Фото, на которые не ссылается ни одна страница (оригиналы неиспользуемых файлов из src/assets, остатки прошлых сборок),
// не выкладываем: сайт отдаёт только нарезанные варианты не шире 1200 px (владелец 10.12.2026).
const walk = (d) => fs.readdirSync(d, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? walk(`${d}/${e.name}`) : [`${d}/${e.name}`]));
const texts = walk('dist').filter((f) => /\.(html|css|js|json|xml|txt|svg|webmanifest)$/.test(f)).map((f) => fs.readFileSync(f, 'utf8')).join('\n');
let pruned = 0; const gone = [];
for (const f of fs.readdirSync('dist/_astro')) {
  if (/\.(jpe?g|png|webp|avif)$/i.test(f) && !texts.includes(`/_astro/${f}`)) { fs.rmSync(`dist/_astro/${f}`); pruned++; gone.push(f); }
}
console.log(`[postbuild] неиспользуемых фото удалено из dist/_astro: ${pruned}${pruned ? ' — ' + gone.join(', ') : ''}`);
