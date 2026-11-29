# Deploy

Góndola tiene dos partes que van en lugares distintos:

| Parte                        | Dónde                      | Por qué                                                            |
| ---------------------------- | -------------------------- | ------------------------------------------------------------------ |
| Web (Next.js)                | **Vercel**                 | Gratis para este uso, se actualiza sola con cada push              |
| API + base + ingesta + HTTPS | **Un servidor con Docker** | La base pesa ~2 GB y crece; Vercel no corre Postgres ni la ingesta |

La web nunca expone la dirección de la API al navegador: todo pasa por `/api` del mismo sitio
(un _rewrite_ de Next hacia `API_URL`), así que no hace falta configurar CORS.

Tamaños y opciones para que la base no crezca sin límite: [tamano-y-deploy.md](tamano-y-deploy.md).

## 1. El servidor (API, base e ingesta)

**Qué contratar:** un servidor virtual con Ubuntu 24.04, **4 GB de RAM** (con 2 GB anda, pero
el refresco diario de las vistas se pone lento) y **40 GB de disco**. Cualquier proveedor sirve.

**Un dominio para la API**, por ejemplo `api.tudominio.com.ar`, con un registro **A** que apunte
a la IP del servidor. Si todavía no tenés dominio, sirve `api.<IP-con-guiones>.sslip.io` (p. ej.
`api.203-0-113-10.sslip.io`): resuelve solo a esa IP y Caddy le saca certificado igual.

En el servidor:

```sh
# Docker
curl -fsSL https://get.docker.com | sh

# El código (si el repo es privado, con un token de GitHub de solo lectura)
git clone https://github.com/GianGrav/G-ndola-Comparador-de-Precios-.git gondola
cd gondola

# Configuración: contraseña de la base, dominio de la API y hora de la ingesta
cp deploy/.env.prod.example .env
nano .env
```

### Cargar los datos

**Opción A, llevar la base de tu compu (recomendada, ~2 minutos):**

```powershell
# En tu compu (Windows), con la base local levantada:
powershell -ExecutionPolicy Bypass -File scripts/exportar-base.ps1    # crea gondola.dump (~170 MB)
scp gondola.dump usuario@IP-DEL-SERVIDOR:~/gondola/
```

```sh
# En el servidor: primero solo la base, restaurar, y recién después todo lo demás
docker compose -f docker-compose.prod.yml up -d db
docker compose -f docker-compose.prod.yml cp gondola.dump db:/tmp/g.dump
docker compose -f docker-compose.prod.yml exec db pg_restore -U gondola -d gondola --no-owner -j 4 /tmp/g.dump
rm gondola.dump
```

**Opción B, empezar de cero:** saltear lo anterior; después del paso siguiente correr
`docker compose -f docker-compose.prod.yml exec ingest sh -c "cd /app/apps/ingest && uv run --no-sync gondola-ingest sepa --dias 7"`
(baja ~2,3 GB y tarda alrededor de una hora).

### Levantar todo

```sh
docker compose -f docker-compose.prod.yml up -d --build
curl https://api.tudominio.com.ar/health        # {"status":"ok", ...}
```

Quedan corriendo cuatro contenedores: `db`, `api`, `ingest` (espera hasta la hora de
`INGESTA_HORA` y carga SEPA + IPC todos los días) y `caddy` (HTTPS automático).

Cuando el servidor ya esté cargando solo, sacá la tarea de tu compu para no duplicar trabajo:

```powershell
Unregister-ScheduledTask -TaskName 'Gondola ingesta diaria' -Confirm:$false
```

## 2. La web en Vercel

1. Entrá a [vercel.com](https://vercel.com) con tu cuenta de GitHub → **Add New… → Project**.
2. Elegí el repo **G-ndola-Comparador-de-Precios-** → **Import**.
3. **Root Directory:** `apps/web` (botón _Edit_). Vercel detecta Next.js y pnpm solo.
4. **Environment Variables:** `API_URL` = `https://api.tudominio.com.ar` (sin barra final).
5. **Deploy.** Cada push a `main` publica una versión nueva; cada pull request, una vista previa.

Si la API todavía no está arriba, la web se publica igual y muestra los avisos de "No pudimos
cargar…": apenas `API_URL` responda, anda sin volver a publicar.

## Mantenimiento

```sh
cd ~/gondola
git pull && docker compose -f docker-compose.prod.yml up -d --build   # actualizar
docker compose -f docker-compose.prod.yml logs -f ingest               # ver la ingesta
docker compose -f docker-compose.prod.yml exec db psql -U gondola      # consola SQL

# Copia de seguridad (conviene bajarla fuera del servidor de vez en cuando)
docker compose -f docker-compose.prod.yml exec db pg_dump -U gondola -d gondola -Fc > backup.dump
```

Las migraciones nuevas (`db/migrations`) las aplica sola la ingesta al arrancar y en cada
corrida diaria.
