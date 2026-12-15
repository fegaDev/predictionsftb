# Despliegue (web publicable)

Estado: la aplicación está **lista para publicarse** en modo de un solo
proceso. Falta únicamente elegir host y cuenta: en este repositorio no hay
remoto configurado ni despliegue realizado. Licencia de datos: plan gratuito
de football-data.org (confirmado por el usuario; ver `docs/DECISIONS.md`
D-044/D-045). La UI muestra la atribución correspondiente en el pie.

## Qué se sirve

Un solo proceso Node sirve la API y el frontend compilado:

- `frontend/dist` se sirve estáticamente si existe (con fallback SPA fuera
  de `/api`), ver `backend/src/server.js`.
- En producción (`NODE_ENV=production`) la API incluye cabeceras de
  seguridad y un limitador simple de 300 peticiones/min por IP.
- Base de datos: un archivo SQLite. El host debe ofrecer **disco
  persistente** para ese archivo (o se ingiere de nuevo desde cero en el
  primer arranque siguiendo “Datos iniciales”).

## Variables de entorno (secretos solo en el servidor)

| Variable | Valor |
| --- | --- |
| `NODE_ENV` | `production` |
| `PORT` | Puerto del host (por defecto 3001) |
| `DATABASE_URL` | Ruta persistente, p. ej. `./data/sports-real.db` |
| `CORS_ORIGIN` | Vacío no; por defecto `http://localhost:5173`. Si UI y API van en el mismo origen, el CORS no se ejerce. |
| `DISPLAY_TIMEZONE` | `America/Lima` (por defecto) |
| `FOOTBALL_DATA_KEY` | Clave del plan gratuito, **solo en el servidor**, nunca en Git ni con prefijo `VITE_` |
| `FOOTBALL_DATA_COMPETITION_IDS` | `PL,PD,SA,BL1,FL1,DED,PPL,ELC,BSA,CL,WC,EC` (las 12 del plan gratuito) |
| `FOOTBALL_DATA_MIN_INTERVAL_MS` | `6000` (10 peticiones/min del plan gratuito) |

## Datos iniciales (primera vez en un servidor nuevo)

```bash
npm ci
npm run migrate
# Históricos ya usados en evaluación (2024/25, 2025/26, 2026/27):
foreach ($s in 2024,2025,2026) {
  $env:FOOTBALL_DATA_SEASON = "$s"
  npm run ingest:football-data -w backend
}
npm run build
npm run start -w backend   # http://<host>:<PORT>
```

Para competiciones de torneo único: Mundial con temporada 2026 y Eurocopa
con 2024 (las demás temporadas devuelven cero partidos, sin error).

## Refresco automático (operación continua)

```bash
npm run refresh   # copia de seguridad + ingesta temporada actual (12 ligas)
                  # + backtest incremental + predicciones en vivo + evaluación
```

Pensado para ejecutarse como tarea programada semanal (cron del host o
tarea interna). El backtest es incremental: no recalcula partidos ya
congelados de la versión activa. Antes de cada refresco se guarda una copia
en `backend/data/backups/` (fuera de Git).

## Actualización de la aplicación

```bash
git pull
npm ci
npm run test && npm run lint && npm run build
npm run refresh        # datos al día (y copia previa)
npm run start -w backend
```

## Notas

- No se aceptan importes ni se ejecutan apuestas: es una aplicación
  informativa/de simulación. Las probabilidades se presentan con su fecha de
  corte y versión de modelo, y el modelo se abstiene sin datos suficientes.
- SQLite basta para este volumen (unas decenas de miles de predicciones);
  si el tráfico o la concurrencia crecen, el paso natural es PostgreSQL,
  no antes.
- Si en el futuro se usa un plan de pago o se monetiza el sitio (anuncios,
  suscripciones), hay que re-verificar los términos de la fuente.
