// Боевая (индексируемая) сборка или превью — единое правило для всего сайта (аудит 01.12, п. 1.3).
// Используют: Base.astro (meta robots), scripts/postbuild.mjs (_headers), lib/dovidnyk.ts (запрет черновика).
//
// Боевая = SITE_ENV=production И сборка ветки main в Cloudflare Workers Builds
//   (WORKERS_CI_BRANCH — переменная, которую Workers Builds подставляет сам: имя ветки из push).
// Нет WORKERS_CI_BRANCH (локальная сборка) → превью, даже при SITE_ENV=production.
// Проверить боевую сборку локально: SITE_ENV=production PROD_FORCE=1 npm run build.
//   PROD_FORCE работает только вне Cloudflare (WORKERS_CI не задан) — превью-ветку в облаке им не открыть.

/** @param {Record<string, string | undefined>} [env] */
export function isProductionBuild(env = process.env) {
  if (env.SITE_ENV !== 'production') return false;
  if (env.WORKERS_CI_BRANCH === 'main') return true;
  return env.PROD_FORCE === '1' && !env.WORKERS_CI;
}

/** Короткое пояснение для лога сборки. */
export function buildEnvLabel(env = process.env) {
  if (isProductionBuild(env)) return env.WORKERS_CI_BRANCH === 'main' ? 'боевая (main)' : 'боевая (PROD_FORCE, локально)';
  if (env.SITE_ENV === 'production') return `превью — noindex (SITE_ENV=production, но ветка «${env.WORKERS_CI_BRANCH ?? 'не задана'}»)`;
  return 'превью — noindex';
}
