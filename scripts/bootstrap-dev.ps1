<#
Bootstrap script para desarrollo en Windows (PowerShell).
Hace: docker compose up -d, espera a Postgres, instala dependencias y lanza `npm run dev` en `code/`.

Uso: ejecutar en PowerShell desde la raíz del repo:
.
  ./scripts/bootstrap-dev.ps1

Requiere: Docker Desktop y `docker compose` en PATH.
#>

Set-StrictMode -Version Latest

function Write-Info($msg) { Write-Host "[info] $msg" -ForegroundColor Cyan }
function Write-ErrorExit($msg) { Write-Host "[error] $msg" -ForegroundColor Red; exit 1 }

Write-Info "Iniciando bootstrap de desarrollo..."

if (-not (Get-Command docker -ErrorAction SilentlyContinue)) {
    Write-ErrorExit "Docker no está instalado o `docker` no está en PATH. Instala Docker Desktop primero."
}

Write-Info "Levantando PostgreSQL y Redis con docker compose..."
docker compose up -d
if ($LASTEXITCODE -ne 0) { Write-ErrorExit "docker compose up falló" }

Write-Info "Esperando a que Postgres (dashboard-postgres) esté listo..."
for ($i=0; $i -lt 120; $i++) {
    $res = docker exec dashboard-postgres pg_isready -U dashboard_user -d dashboard 2>&1
    if ($LASTEXITCODE -eq 0 -or $res -match "accepting connections") { Write-Info "Postgres listo"; break }
    Start-Sleep -Seconds 2
}

if ($i -ge 119) { Write-ErrorExit "Timeout esperando Postgres" }

Write-Info "Instalando dependencias en code/... (si es necesario)"
Push-Location code
if (-not (Test-Path node_modules)) {
    npm install
    if ($LASTEXITCODE -ne 0) { Pop-Location; Write-ErrorExit "npm install falló" }
} else {
    Write-Info "node_modules ya existe, omitiendo npm install"
}

Write-Info "Generando cliente Prisma..."
npx prisma generate
if ($LASTEXITCODE -ne 0) { Pop-Location; Write-ErrorExit "npx prisma generate falló" }

Write-Info "Aplicando migraciones de prisma (deploy)"
& npx prisma migrate deploy
if ($LASTEXITCODE -ne 0) {
    Write-Host "Advertencia: migrate deploy falló o no aplica (sigue si estás en dev)."
}

Write-Info "Iniciando servidor de desarrollo Next.js (npm run dev)"
npm run dev

# No hacemos Pop-Location para dejar al usuario en code/ con el proceso corriendo