# Despliegue en Render (nivel gratuito, sin tarjeta)

Estado: código listo para desplegar en **Render Free** con snapshot externo
de la base de datos. Quedan dos pasos manuales del usuario (cuenta de
Supabase y Blueprint de Render); la aplicación no requiere tarjeta en este
modo. La opción Fly.io se descartó porque exige registrar pago incluso en
su plan personal gratuito.

## Por qué hace falta el snapshot

El nivel gratuito de Render:

- duerme el servicio tras 15 min sin tráfico y al despertar **pierde todo
  el sistema de archivos** (no hay discos persistentes en el plan free);
- tarda ~1 minuto en despertar;
- incluye 750 horas de instancia al mes (si se agotan, suspende el servicio
  hasta el mes siguiente);
- no requiere tarjeta para servicios gratuitos.

La base SQLite solo cambia durante `npm run refresh`. Por eso el servidor:

1. **Al arrancar**, si no hay base local, descarga `SNAPSHOT_URL`
   (`backend/src/modules/ingest/snapshot.service.js`) y la descomprime.
2. **Tras cada refresco programado**, vuelve a subir el snapshot.

Si el snapshot no existe todavía, arranca con base vacía y el programador
de refresco la puebla con la temporada actual (perdería el histórico, por
eso el paso 1 de abajo sube primero la base actual).

## Paso 1 — Snapshot inicial en Supabase Storage (gratis, sin tarjeta)

1. Crea un proyecto gratuito en [Supabase](https://supabase.com).
2. En *Storage*, crea un bucket **público** llamado `snapshots`.
3. Sube el archivo `backend/data/sports-real.db.gz` (snapshot actual,
   ~11 MB generado desde la base real) como `sports-real.db.gz`.
4. Copia la URL pública del objeto, con formato:
   `https://<tu-proyecto>.supabase.co/storage/v1/object/public/snapshots/sports-real.db.gz`
   Esa es tu `SNAPSHOT_URL`.
5. Para que el servidor pueda *actualizar* el snapshot necesitas la clave
   `service_role` del proyecto (*Settings → API*). Nunca la pegues en el
   chat ni en Git: se escribe solo en el dashboard de Render (paso 2) como
   `SNAPSHOT_HEADERS_JSON` con este contenido exacto:

   ```json
   {"apikey":"<SERVICE_ROLE_KEY>","Authorization":"Bearer <SERVICE_ROLE_KEY>","x-upsert":"true"}
   ```

## Paso 2 — Servicio en Render desde el Blueprint

1. Crea una cuenta gratuita en [Render](https://render.com) (puedes entrar
   con GitHub; no pide tarjeta para el nivel gratuito).
2. *New → Blueprint*, selecciona el repo
   [`fegaDev/predictionsftb`](https://github.com/fegaDev/predictionsftb) y
   confirma. El `render.yaml` de la raíz crea un Web Service `free` en la
   región `virginia` con build `npm ci && npm run build` y start
   `node backend/src/server.js`.
3. Cuando el Blueprint pida los valores `sync: false`, introduce:
   - `FOOTBALL_DATA_KEY`: tu clave de football-data.org.
   - `SNAPSHOT_URL`: la URL pública del paso 1.
   - `SNAPSHOT_HEADERS_JSON`: el JSON del paso 1.5 (es secreto: solo vive
     en el dashboard de Render).
4. Espera el primer despliegue (varios minutos la primera vez) y abre la
   URL asignada (`https://predictionsftb.onrender.com` o la que asigne
   Render). La primera visita tras dormirse tarda ~1 minuto en despertar;
   si el snapshot se restauró, `/api/competitions` devolverá las 12 ligas.

## Variables de entorno (ya fijadas en `render.yaml` salvo secretos)

| Variable | Valor |
| --- | --- |
| `NODE_ENV` | `production` |
| `DATABASE_URL` | `./data/sports-real.db` (efímera; se restaura del snapshot) |
| `DISPLAY_TIMEZONE` | `America/Lima` |
| `REFRESH_SCHEDULER` | `true` (arranque + comprobación diaria; refresca si los datos superan ~6 días y sube el snapshot) |
| `FOOTBALL_DATA_COMPETITION_IDS` | Las 12 gratuitas |
| `FOOTBALL_DATA_MIN_INTERVAL_MS` | `6000` |
| `FOOTBALL_DATA_KEY` | Secreto, solo en Render |
| `SNAPSHOT_URL` / `SNAPSHOT_HEADERS_JSON` | Snapshot externo (paso 1) |

Render inyecta `PORT` automáticamente; la app lo respeta.

## Operación

- **Actualizaciones de código:** cada push a `main` redespliega solo
  (auto-deploy del Blueprint). Al despertar, la base se restaura del
  snapshot, así que el histórico se conserva entre despliegues.
- **Refresco de datos:** automático por el programador interno. Manual:
  en el dashboard del servicio no hay shell en el plan free; para forzar
  uno basta esperar a que el programador lo detecte al despertar si han
  pasado más de ~6 días, o ejecutar `npm run refresh` en local (sube el
  snapshot si el `.env` local tiene `SNAPSHOT_URL` configurada).
- **Copias:** el refresco guarda copia local en el host efímero (se pierde
  al dormir) y sube el snapshot a Supabase Storage, que es la copia que
  realmente persiste. Conserva además tu copia local en
  `backend/data/backups/` con `npm run db:backup`.
- **Límites a vigilar:** horas de instancia (750/mes) y el aviso de uso por
  tráfico saliente del nivel gratuito si el refresco se volviera muy
  frecuente (el diseño actual hace una ingesta semanal con 24 llamadas
  espaciadas y una subida de ~11 MB: tráfico mínimo).

## Si algún día hay tarjeta disponible

El paso natural es salir del nivel gratuito: en Render, cambiar el servicio
a un plan pagado ($7/mes, 512 MB) permite adjuntar un **disco persistente**
y desactivar el snapshot; o volver a Fly.io, que ya quedó preparado en su
momento. Hasta entonces, este diseño gratuito es el compromiso aceptado.

## Notas

- No se aceptan importes ni se ejecutan apuestas: aplicación informativa/
  de simulación, con atribución a football-data.org en la UI.
- SQLite basta para este volumen; PostgreSQL solo tendría sentido si se
  superan las limitaciones del host o de concurrencia, no antes.
