#!/bin/sh
# Corre `gondola-ingest diaria` todos los días a la hora INGESTA_HORA (por defecto 11:00, en la
# zona de TZ). Sin cron: un bucle que duerme hasta la próxima corrida es más simple de
# operar dentro de un contenedor y deja todo en `docker compose logs ingest`.
set -u
HORA="${INGESTA_HORA:-11:00}"
cd /app/apps/ingest
uv run --no-sync gondola-ingest migrar
while true; do
  ahora=$(date +%s)
  objetivo=$(date -d "today $HORA" +%s)
  [ "$ahora" -ge "$objetivo" ] && objetivo=$(date -d "tomorrow $HORA" +%s)
  echo "próxima ingesta: $(date -d "@$objetivo")"
  sleep $((objetivo - ahora))
  uv run --no-sync gondola-ingest diaria || echo "la ingesta falló; se reintenta mañana (recupera los días que falten)"
done
