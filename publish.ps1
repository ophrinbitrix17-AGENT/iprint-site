# Выложить сайт на тестовую ссылку: отправляет ветку main на GitHub,
# Cloudflare сам собирает и обновляет https://iprint-site.ophrinbitrix17.workers.dev (1–3 минуты).
# Запуск (владелец): cd "D:\!DSD\Software\Site\AGENT"; powershell -ExecutionPolicy Bypass -File .\publish.ps1
# (короткий .\publish.ps1 Windows на этом компьютере блокирует — политика выполнения скриптов)

$ErrorActionPreference = 'Stop'
Set-Location -LiteralPath $PSScriptRoot

$branch = (git rev-parse --abbrev-ref HEAD).Trim()
if ($branch -ne 'main') {
  Write-Host "СТОП: папка сейчас на ветке '$branch', а не на 'main'. Агент ещё работает или не вернул папку на main — напишите ему." -ForegroundColor Yellow
  exit 1
}

$dirty = git status --porcelain --untracked-files=no
if ($dirty) {
  Write-Host "СТОП: в папке есть несохранённые (незакоммиченные) правки — агент ещё работает. Напишите ему." -ForegroundColor Yellow
  exit 1
}

git fetch -q origin
if ($LASTEXITCODE -ne 0) { Write-Host "Нет связи с GitHub — проверьте интернет и повторите." -ForegroundColor Red; exit 1 }
$ahead = [int](git rev-list --count origin/main..main)
$behind = [int](git rev-list --count main..origin/main)
if ($behind -gt 0) {
  Write-Host "СТОП: на GitHub есть изменения, которых нет здесь ($behind). Напишите агенту." -ForegroundColor Yellow
  exit 1
}
if ($ahead -eq 0) {
  Write-Host "Выкладывать нечего: всё уже на сайте." -ForegroundColor Green
  exit 0
}

Write-Host "Выкладываю изменений: $ahead" -ForegroundColor Cyan
git --no-pager log --oneline origin/main..main
git push origin main
if ($LASTEXITCODE -ne 0) { Write-Host "Push не прошёл — пришлите агенту текст ошибки." -ForegroundColor Red; exit 1 }

git fetch -q origin
git status -sb | Select-Object -First 1
Write-Host "Готово. Через 1–3 минуты обновите тестовую ссылку (Ctrl+F5)." -ForegroundColor Green
