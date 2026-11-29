# Full Docker check for Phase 1. Run from the repository root:
#   powershell -ExecutionPolicy Bypass -File scripts\verify-docker.ps1
# Starts PostgreSQL in Docker, applies the migration, writes + reads a ticket,
# restarts the container and checks again. Output is saved to docs\test-results\docker-run.txt

$root = Split-Path -Parent $PSScriptRoot
$out = Join-Path $root "docs\test-results\docker-run.txt"
Set-Location $root

if (-not (Test-Path "server\.env")) { Copy-Item "server\.env.example" "server\.env" }

& {
  "## docker --version"; docker --version
  "## docker compose up -d --wait"; docker compose --env-file server/.env up -d --wait
  "## docker compose ps"; docker compose ps
  Set-Location (Join-Path $root "server")
  "## npx prisma migrate deploy"; npx prisma migrate deploy
  "## npm run db:check (before restart)"; npm run db:check
  Set-Location $root
  "## docker compose down  (container removed, volume kept)"; docker compose down
  "## docker compose up -d --wait"; docker compose --env-file server/.env up -d --wait
  Set-Location (Join-Path $root "server")
  "## npm run db:check (after restart - ticket count must keep growing)"; npm run db:check
  Set-Location $root
  "## docker volume ls"; docker volume ls --filter name=helpdesk
} 2>&1 | ForEach-Object { "$_" } | Tee-Object -Variable log
$log | Out-File -FilePath $out -Encoding utf8

"Saved to $out"
