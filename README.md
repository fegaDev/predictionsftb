# Plataforma de análisis y predicciones deportivas

Aplicación web responsive para consultar partidos, analizar estadísticas y generar
predicciones deportivas cuantificadas, reproducibles y evaluables históricamente.
Empieza por fútbol.

> **Aviso de alcance:** proyecto informativo y de simulación. No acepta dinero, no
> ejecuta apuestas, no integra casas de apuestas ni automatiza transacciones. No
> promete ganancias. Las predicciones son estimaciones con incertidumbre, nunca
> certezas.

## Estado actual

**Fases 0–5 — modelo, evaluación y panel multi-liga.** La aplicación muestra
partidos (`/`), las predicciones de los próximos partidos (`/predicciones`),
detalle con predicción (en vivo si está programado; congelada si ya se jugó) y
estadísticas previas (`/partidos/:id`), y un panel de rendimiento
(`/rendimiento`) con cobertura, Brier, log loss, calibración, métricas por
mercado, desglose por competición frente a la línea base e historial de
predicciones congeladas. Los gráficos usan Recharts y tienen tabla equivalente
accesible.

Los datos reales de las **12 competiciones del plan gratuito**
(PL, PD, SA, BL1, FL1, DED, PPL, ELC, BSA, CL, WC, EC; 10 575 partidos) están
ingeridos con **football-data.org** en una base separada
(`backend/data/sports-real.db`); sin `DATABASE_URL` apuntando a ella, la app
sirve los fixtures sintéticos. El usuario confirma la licencia gratuita de la
API para este proyecto y la UI muestra la atribución (re-verificar términos
si se monetiza; ver `docs/DATA_SOURCES.md` y `docs/DEPLOY.md`). Despliegue
preparado en Render (nivel gratuito, sin tarjeta) con snapshot externo de
la base de datos para sobrevivir al disco efímero del plan free. El modelo
activo es `poisson-1x2` v`0.1.0`: la calibración post-hoc y Dixon-Coles
(global y por liga) se probaron fuera de muestra y se descartaron
(`docs/MODEL_CARD.md` 10.3–10.6). En 8 de 11 ligas evaluadas el modelo bate a
la línea base; en el Championship no hay ventaja.

Las fases y su progreso se registran en [`docs/TASKS.md`](docs/TASKS.md).

## Documentación

| Documento | Contenido |
| --- | --- |
| [`AGENTS.md`](AGENTS.md) | Reglas de trabajo, alcance, arquitectura y criterios estadísticos |
| [`docs/ARCHITECTURE.md`](docs/ARCHITECTURE.md) | Estructura, contratos API, esquema de datos y criterios de Fase 1 |
| [`docs/TASKS.md`](docs/TASKS.md) | Checklist por fases con estado |
| [`docs/DECISIONS.md`](docs/DECISIONS.md) | Registro breve de decisiones técnicas |
| [`docs/DATA_SOURCES.md`](docs/DATA_SOURCES.md) | Criterios y candidatos de proveedores de datos |
| [`docs/MODEL_CARD.md`](docs/MODEL_CARD.md) | Ficha del modelo: supuestos, fórmula, límites y abstención |
| [`docs/DEPLOY.md`](docs/DEPLOY.md) | Cómo publicar la web (un solo proceso), variables y refresco |

## Stack previsto

- **Frontend:** React, Vite, JavaScript, Tailwind CSS, shadcn/ui, React Router, Recharts.
- **Backend:** Node.js, Express, JavaScript, Zod.
- **Datos:** SQLite (MVP) con migraciones y consultas parametrizadas.
- **Pruebas:** Vitest; pruebas de API con Supertest.

## Cómo arrancar (desarrollo)

Requiere **Node.js >= 22** (probado con Node 24).

```bash
npm install          # instala workspaces frontend y backend
npm run seed         # migra y carga los fixtures sintéticos de demostración
npm run demo:prepare # seed + backtest + congelar + evaluar (demo de Fase 4)
```

Comandos internos de evaluación (no expuestos en la API pública):

```bash
npm run backtest  # congela predicciones walk-forward de partidos finalizados
npm run freeze    # congela predicciones de los próximos partidos
npm run evaluate  # compara con resultados y calcula Brier/log loss
npm run calibrate # prueba calibración (exponente o pesos) fuera de muestra
# p. ej. npm run calibrate -w backend -- --method=selection
#        --train-from=2024-07-01 --train-to=2025-07-01
#        --test-from=2025-07-01 --test-to=2027-07-01
npm run fit:rho   # ajusta rho de Dixon-Coles (admite --competition=<id> y
#                 # --test-from/--test-to para evaluar fuera de muestra)
npm run db:backup # copia consistente de la base SQLite activa en data/backups/
npm run refresh   # refresco completo: copia + ingesta temporada actual (12 ligas)
#                 # + backtest incremental + predicciones en vivo + evaluación
# Comparar dos versiones congeladas por partido (desde backend/):
# node src/modules/evaluation/compare-cli.js \
#   --model-a=poisson-1x2@0.1.0 --model-b=poisson-1x2@0.2.0 \
#   --from=2025-07-01 --to=2027-07-01 [--competition=1]
```

### Datos reales con football-data.org (recomendado)

El adaptador está preparado pero **inactivo por defecto**. Para usarlo:

1. Copia `.env.example` a `.env` y define `FOOTBALL_DATA_KEY` y
   `FOOTBALL_DATA_COMPETITION_IDS` (por ejemplo `PL,PD,SA`). Opcionalmente
   `FOOTBALL_DATA_SEASON`.
2. Revisa antes licencia, cuota y cobertura en
   [`docs/DATA_SOURCES.md`](docs/DATA_SOURCES.md).
3. Ejecuta `npm run ingest:football-data -w backend` desde la raíz.

El plan gratuito de football-data.org cubre 12 competiciones y 10 peticiones por
minuto; el adaptador espacia las llamadas automáticamente. La clave se lee
**solo en el backend**; nunca debe prefijarse con `VITE_` ni subirse a Git. Sin
clave, la aplicación sigue funcionando con datos sintéticos.

Los datos reales se ingestan en una base **separada** de la sintética para no
mezclar fuentes:

```bash
# PowerShell (Windows)
$env:DATABASE_URL="./data/sports-real.db"

# El plan gratuito permite consultar temporadas anteriores: repite por temporada.
foreach ($season in 2024, 2025, 2026) {
  $env:FOOTBALL_DATA_SEASON = "$season"
  npm run ingest:football-data -w backend
}

npm run backtest; npm run evaluate      # walk-forward solo con datos reales
npm run dev:backend                     # la API sirve esa base
```

En bash sería `DATABASE_URL=./data/sports-real.db npm run ingest:football-data -w backend`.
No escribas claves reales en `.env.example`: ese archivo sí se versiona.

### Datos reales con API-Football (alternativa)

También existe un adaptador para API-Football. Configura `API_FOOTBALL_KEY`,
`API_FOOTBALL_LEAGUE_IDS` y `API_FOOTBALL_SEASON`, y ejecuta
`npm run ingest:api-football -w backend`. Revísalo antes en
[`docs/DATA_SOURCES.md`](docs/DATA_SOURCES.md).

Después, en dos terminales:

```bash
npm run dev:backend   # API en http://localhost:3001
npm run dev:frontend  # UI en http://localhost:5173
```

Variables de entorno: copia `.env.example` a `.env` en la raíz si necesitas
cambiar los valores por defecto. El `.env` no se versiona.

Rutas de la UI: `/` (partidos del día), `/predicciones` (próximos partidos con
su probabilidad), `/partidos/:id` (detalle, predicción y estadísticas
previas), `/rendimiento` (panel de evaluación, con filtro por competición) y
`/estado` (salud del sistema).

Modo local de un solo proceso (opcional): tras `npm run build`, el backend
sirve el frontend compilado si existe `frontend/dist`:

```powershell
$env:DATABASE_URL="./data/sports-real.db"
npm run build
npm run start -w backend   # UI y API en http://localhost:3001
```

Comprobaciones:

```bash
npm test      # pruebas de API, ingesta, normalización, fechas y migraciones
npm run lint  # ESLint en backend y frontend
npm run build # build de producción del frontend
```

## Endpoints de la API

| Método y ruta | Descripción |
| --- | --- |
| `GET /api/health` | Estado de la API y de SQLite |
| `GET /api/competitions` | Competiciones ordenadas por nombre, con última actualización |
| `GET /api/matches?date=YYYY-MM-DD&competitionId=&status=` | Partidos del día local, filtrados y paginados |
| `GET /api/matches/:id` | Detalle de un partido |
| `GET /api/matches/:id/statistics` | Forma reciente, local/visitante, H2H y medias previas al inicio |
| `GET /api/matches/:id/predictions` | Predicción prepartido o abstención con motivos |
| `GET /api/predictions/upcoming?date=&competitionId=` | Próximos partidos programados con su predicción calculada al momento |
| `GET /api/predictions/history?matchId=&market=&modelId=&modelVersionId=&competitionId=&mode=` | Historial auditable de predicciones congeladas |
| `GET /api/models` | Versiones de modelo registradas |
| `GET /api/models/:id/performance?market=&from=&to=&competitionId=` | Brier, log loss, calibración, desglose por competición y comparación con la línea base |

`date` se interpreta en `DISPLAY_TIMEZONE` (por defecto `America/Lima`), aunque
los instantes se guardan en UTC.

## Datos de demostración

Los datos son **sintéticos**: competiciones, equipos y marcadores ficticios con
`source = "synthetic"`. No representan partidos reales y la UI lo indica de forma
visible. `npm run seed` es idempotente y puede ejecutarse varias veces.

## Estado de verificación

- `npm test`: **137 pruebas en 21 suites**, todas en verde.
- `npm run lint`: sin errores ni advertencias.
- `npm run build`: build correcto.
- Endpoints verificados en ejecución real contra `sports-real.db` (12
  competiciones, 10 575 partidos):
  `/api/health` (con cabeceras de seguridad), `/api/competitions` (con
  `updatedAt`), `/api/matches` (filtros y paginación), `/api/matches/:id`,
  `/api/matches/:id/statistics`, `/api/matches/:id/predictions`,
  `/api/predictions/upcoming`, `/api/predictions/history` (con
  `competitionId`/`modelVersionId`), `/api/models/:id/performance` (con
  `competitionId` y desglose por liga) y errores 400/404. También verificado
  el modo de un solo proceso (la API sirve `frontend/dist` en `:3001`),
  `npm run db:backup` y un refresco automático real (`npm run refresh`:
  70 733 probabilidades de backtest nuevas y 22 516 en vivo congeladas).
- Pipeline `npm run demo:prepare`: 143 predicciones congeladas de 52 partidos y
  143 evaluaciones.
- Modelo y metodología documentados en [`docs/MODEL_CARD.md`](docs/MODEL_CARD.md).
