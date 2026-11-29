# Registra (o actualiza) la tarea de Windows que corre la ingesta todos los días.
# Uso:   powershell -ExecutionPolicy Bypass -File scripts/programar-ingesta.ps1 [-Hora 11:00]
# Quitar: Unregister-ScheduledTask -TaskName 'Gondola ingesta diaria' -Confirm:$false
param([string]$Hora = '11:00')

$script = Join-Path $PSScriptRoot 'ingesta-diaria.ps1'
$accion = New-ScheduledTaskAction -Execute 'powershell.exe' `
    -Argument "-NoProfile -WindowStyle Hidden -ExecutionPolicy Bypass -File `"$script`""
# SEPA publica el día anterior durante la mañana: a las 11 ya está.
$disparador = New-ScheduledTaskTrigger -Daily -At $Hora
# Ventana oculta: si se cierra la consola, Windows corta la carga a la mitad.
# Si la compu estaba apagada a esa hora, corre apenas se prende.
$config = New-ScheduledTaskSettingsSet -StartWhenAvailable -ExecutionTimeLimit (New-TimeSpan -Hours 2)

Register-ScheduledTask -TaskName 'Gondola ingesta diaria' -Action $accion -Trigger $disparador `
    -Settings $config -Description 'Carga los precios de SEPA y el IPC en Góndola' -Force | Out-Null
Write-Host "Listo: la ingesta corre todos los días a las $Hora (logs en la carpeta logs/)."
