# Corrida diaria de Góndola: levanta la base si hace falta y carga SEPA + IPC.
# La usa la tarea programada (ver programar-ingesta.ps1); también se puede correr a mano.
$ErrorActionPreference = 'Stop'
$raiz = Split-Path -Parent $PSScriptRoot
$logs = Join-Path $raiz 'logs'
New-Item -ItemType Directory -Force $logs | Out-Null
$log = Join-Path $logs ("ingesta-{0:yyyy-MM-dd}.log" -f (Get-Date))

Start-Transcript -Path $log -Append | Out-Null
try {
    Set-Location $raiz
    # Docker Desktop puede tardar en arrancar después de prender la compu.
    for ($i = 0; $i -lt 30; $i++) {
        docker info *> $null
        if ($LASTEXITCODE -eq 0) { break }
        Start-Sleep -Seconds 10
    }
    docker compose up -d --wait db
    Set-Location (Join-Path $raiz 'apps/ingest')
    uv run gondola-ingest diaria
    if ($LASTEXITCODE -ne 0) { throw "gondola-ingest diaria terminó con código $LASTEXITCODE" }
}
finally {
    Stop-Transcript | Out-Null
}
