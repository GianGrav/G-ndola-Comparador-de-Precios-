# Exporta la base local a gondola.dump (formato comprimido de pg_dump) para llevarla al
# servidor sin volver a bajar SEPA. Ver docs/deploy.md.
$ErrorActionPreference = 'Stop'
$raiz = Split-Path -Parent $PSScriptRoot
$destino = Join-Path $raiz 'gondola.dump'
cmd /c "docker exec gondola-db-1 pg_dump -U gondola -d gondola -Fc -Z 6 -f /tmp/gondola.dump"
if ($LASTEXITCODE -ne 0) { throw 'pg_dump falló (¿está corriendo la base? pnpm db:up)' }
cmd /c "docker cp gondola-db-1:/tmp/gondola.dump `"$destino`""
cmd /c "docker exec gondola-db-1 rm /tmp/gondola.dump"
$mb = [math]::Round((Get-Item $destino).Length / 1MB)
Write-Host "Listo: $destino ($mb MB)"
