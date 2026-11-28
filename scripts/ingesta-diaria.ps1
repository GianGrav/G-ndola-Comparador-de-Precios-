# Corrida diaria de Góndola: levanta Docker y la base si hace falta, y carga SEPA + IPC.
# La usa la tarea programada (ver programar-ingesta.ps1); también se puede correr a mano.
$ErrorActionPreference = 'Stop'
$raiz = Split-Path -Parent $PSScriptRoot
$logs = Join-Path $raiz 'logs'
New-Item -ItemType Directory -Force $logs | Out-Null
$log = Join-Path $logs ("ingesta-{0:yyyy-MM-dd}.log" -f (Get-Date))

# Los comandos externos van por cmd: en PowerShell 5.1, que un programa escriba en stderr
# (docker lo hace aunque todo ande bien) cuenta como error y con 'Stop' corta el script.
function Invoke-Comando([string]$linea) {
    # Write-Host (no Write-Output): la salida va al log y no se mezcla con el código de salida.
    cmd /c "chcp 65001 >nul & $linea 2>&1" | ForEach-Object { Write-Host "$_" }
    return $LASTEXITCODE
}

function Test-Docker { cmd /c "docker info >nul 2>&1"; return $LASTEXITCODE -eq 0 }

# Python escribe en UTF-8 y cmd lo muestra igual (si no, los acentos salen rotos en el log).
$env:PYTHONIOENCODING = 'utf-8'
Start-Transcript -Path $log -Append | Out-Null
try {
    Set-Location $raiz
    if (-not (Test-Docker)) {
        $desktop = Join-Path $env:ProgramFiles 'Docker\Docker\Docker Desktop.exe'
        if (Test-Path $desktop) {
            Write-Output 'Docker no responde: abriendo Docker Desktop'
            Start-Process $desktop
        }
        # Puede tardar un par de minutos en arrancar (más después de prender la compu).
        for ($i = 0; $i -lt 36 -and -not (Test-Docker); $i++) { Start-Sleep -Seconds 10 }
        if (-not (Test-Docker)) { throw 'Docker no arrancó después de 6 minutos' }
    }
    if ((Invoke-Comando 'docker compose up -d --wait db') -ne 0) { throw 'no se pudo levantar la base' }
    Set-Location (Join-Path $raiz 'apps/ingest')
    $codigo = Invoke-Comando 'uv run gondola-ingest diaria'
    if ($codigo -ne 0) { throw "gondola-ingest diaria terminó con código $codigo" }
    Write-Output 'Ingesta diaria OK'
}
finally {
    Stop-Transcript | Out-Null
}
