# Arquitectura

Documento vivo y conciso. Las reglas de trabajo, el alcance del producto y los
criterios estadísticos están en [`../AGENTS.md`](../AGENTS.md); aquí solo se
concreta la implementación del MVP y de la Fase 1.

## 1. Principios

- **Monolito modular.** Un backend Express y un frontend React en el mismo
  repositorio, sin microservicios, colas ni servicios externos.
- **Capas finas.** UI → cliente HTTP → controlador → servicio → repositorio. Se
  crean capas solo cuando aportan claridad; no se rellenan con archivos vacíos.
- **Lógica estadística fuera de React.** Los modelos viven en el backend, reciben
  datos estructurados y no dependen de la UI.
- **Reproducibilidad.** Migraciones versionadas, semillas explícitas y
  predicciones inmutables con fecha de corte.

## 2. Estructura del repositorio (objetivo)

```text
sports-predictions/
  AGENTS.md
  README.md
  .gitignore
  .env.example
  package.json            # workspaces npm: frontend, backend
  frontend/
    src/
      app/                # routing y shell
      components/         # componentes compartidos (shadcn/ui)
      features/           # matches, predictions, analytics
      hooks/
      lib/                # cliente API, formateo de fechas
      types/
  backend/
    src/
      config/             # lectura y validación de entorno (Zod)
      modules/            # matches, teams, competitions, statistics,
                          # odds, predictions, evaluation
      providers/          # adaptadores de proveedores (sintéticos primero)
      middleware/         # errores, validación, CORS, rate limit
      database/           # conexión, migraciones, consultas
      app.ts              # construcción de la app Express
      server.ts           # arranque del proceso
    tests/
  docs/
```

El árbol anterior es el objetivo a lo largo del MVP. En cada fase se crean solo
los directorios que la fase necesita.

## 3. Frontend

- Vite + React + JavaScript, Router para navegación, Tailwind + shadcn/ui para UI.
- El cliente HTTP centraliza `VITE_API_BASE_URL`; ninguna URL se escribe a mano
  dentro de componentes.
- Estados obligatorios por vista: `loading`, `empty`, `error`, `datos incompletos`.
- Fechas: se reciben en UTC y se muestran con `DISPLAY_TIMEZONE`
  (`America/Lima` por defecto). El formateo se concentra en `lib/`.
- Sin secretos ni lógica estadística en el cliente.
- El panel de rendimiento (`/rendimiento`) usa Recharts y se carga con
  `React.lazy`; los gráficos incluyen tabla equivalente y etiquetas accesibles.

## 4. Backend

- Express con JavaScript (ESM), validación de entrada y de entorno con Zod.
- Middleware de errores uniforme: el cliente recibe `{ error: { code, message } }`
  sin trazas ni detalles internos.
- CORS restringido por `CORS_ORIGIN`; rate limiting en producción.
- Operaciones de ingesta y generación de predicciones no se exponen
  públicamente: serán comandos internos o endpoints autenticados.

## 5. Contratos API

### `GET /api/health`

Comprueba que la API responde y que la base de datos SQLite es accesible.

Respuesta `200`:

```json
{
  "status": "ok",
  "version": "0.1.0",
  "timestamp": "2026-12-12T00:00:00.000Z",
  "uptimeSeconds": 42,
  "database": { "status": "ok" }
}
```

Respuesta `503` si la base de datos no responde:

```json
{
  "status": "degraded",
  "version": "0.1.0",
  "timestamp": "2026-12-12T00:00:00.000Z",
  "uptimeSeconds": 42,
  "database": { "status": "unavailable" }
}
```

El resto de endpoints se documentan a continuación.

### `GET /api/competitions`

```json
{ "data": [{ "id": 1, "name": "Liga Sintética — División A", "country": "Perú", "source": "synthetic" }] }
```

### `GET /api/matches`

Query: `date` (`YYYY-MM-DD`, día en `DISPLAY_TIMEZONE`), `competitionId`,
`status` (`scheduled|live|finished|postponed|cancelled`), `limit` (1–100,
defecto 50), `offset`.

```json
{
  "data": [
    {
      "id": 1,
      "competition": { "id": 1, "name": "Liga Sintética — División A" },
      "season": "2026",
      "homeTeam": { "id": 1, "name": "Deportivo Alfa" },
      "awayTeam": { "id": 2, "name": "Club Beta" },
      "kickoffAt": "2026-12-12T15:00:00.000Z",
      "status": "finished",
      "score": { "home": 2, "away": 1 },
      "source": "synthetic",
      "capturedAt": "2026-12-12T16:00:00.000Z",
      "updatedAt": "2026-12-12T16:00:00.000Z"
    }
  ],
  "meta": { "limit": 50, "offset": 0, "total": 5, "timeZone": "America/Lima", "localDate": "2026-12-12" }
}
```

`date` se traduce a un rango UTC `[inicio del día local, inicio del día
siguiente)` para comparar con `kickoff_at`, que se almacena en UTC.

### `GET /api/matches/:id`

Devuelve `{ "data": <partido> }` con la misma forma, o `404 MATCH_NOT_FOUND`.
Un `:id` no numérico o no positivo devuelve `400 INVALID_INPUT`.

### `GET /api/matches/:id/predictions`

Devuelve la predicción prepartido o la abstención con motivos.

Con datos suficientes (`200`):

```json
{
  "data": {
    "available": true,
    "model": { "id": "poisson-1x2", "version": "0.1.0" },
    "generatedAt": "2026-12-12T17:00:00.000Z",
    "dataCutoffAt": "2026-12-12T17:00:00.000Z",
    "inputs": { "competitionMatches": 26, "homeTeamMatches": 13, "awayTeamMatches": 13, "homeGoalsMean": 1.42, "awayGoalsMean": 1.07 },
    "expectedGoals": { "home": 1.31, "away": 1.02 },
    "markets": {
      "matchResult": { "home": 0.44, "draw": 0.26, "away": 0.3 },
      "doubleChance": { "homeOrDraw": 0.7, "homeOrAway": 0.74, "drawOrAway": 0.56 },
      "overUnder25": { "over": 0.48, "under": 0.52 },
      "bothTeamsScore": { "yes": 0.53, "no": 0.47 }
    },
    "baseline": { "matchResult": { "home": 0.42, "draw": 0.27, "away": 0.31 }, "sampleSize": 26 },
    "topScores": [{ "home": 1, "away": 1, "probability": 0.12 }],
    "distribution": { "maxGoals": 10, "truncationMass": 0.0000001 },
    "warnings": []
  }
}
```

Sin datos suficientes devuelve `200` con:

```json
{ "data": { "available": false, "reasons": [{ "code": "INSUFFICIENT_COMPETITION_HISTORY", "message": "..." }] } }
```

Reglas: solo partidos `scheduled`, solo datos anteriores a `dataCutoffAt`, matriz
normalizada y mercados derivados de la misma distribución. Detalle en
[`MODEL_CARD.md`](MODEL_CARD.md).

### `GET /api/predictions/history`

Historial auditable de predicciones congeladas. Filtros opcionales `matchId`,
`market`, `modelId`, `mode` (`live` \| `backtest`), `limit` (1–200) y `offset`.

```json
{
  "data": [
    {
      "id": 12,
      "mode": "backtest",
      "market": "match_result",
      "selection": "home",
      "line": null,
      "probability": 0.44,
      "generatedAt": "2026-11-10T20:00:00.000Z",
      "dataCutoffAt": "2026-11-10T20:00:00.000Z",
      "model": { "versionId": 1, "id": "poisson-1x2", "version": "0.1.0" },
      "match": { "id": 7, "kickoffAt": "2026-11-10T20:00:00.000Z", "status": "finished", "homeGoals": 2, "awayGoals": 1 },
      "evaluation": { "status": "evaluated", "outcome": "home", "won": true, "brier": 0.3136, "logLoss": 0.8209 }
    }
  ],
  "meta": { "limit": 50, "offset": 0, "total": 143 }
}
```

Las filas reflejan la predicción **congelada**; la probabilidad nunca se
recalcula al consultar.

### `GET /api/models`

Versiones de modelo registradas con su configuración congelada.

### `GET /api/models/:id/performance?market=&from=&to=`

Métricas de una versión concreta sobre predicciones evaluadas:

- `sample`: selecciones, partidos, `void` y rango de fechas.
- `markets`: por mercado, `brier`, `logLoss` y `accuracy`. Los mercados de clases
  mutuamente excluyentes se agregan por partido; doble oportunidad se evalúa por
  selección binaria porque sus eventos se solapan.
- `overall`: media de las selecciones evaluadas (informativa).
- `calibration`: bins del 0–1 con probabilidad media y frecuencia observada.
- `baselineComparison`: línea base sobre **los mismos partidos** con evaluación
  de ambos modelos (solo 1X2).

`from`/`to` son fechas UTC (`YYYY-MM-DD`) aplicadas a `kickoff_at`. El detalle
metodológico está en [`MODEL_CARD.md`](MODEL_CARD.md).

### Errores

Formato único: `{ "error": { "code": "...", "message": "..." } }`.

## 5.1 Ingesta

```text
proveedor (fixtures sintéticos)
  → normalize.js      valida con Zod y mapea estados
  → ingest.service.js upsert por (source, external_ref) en una transacción
  → repositories      consultas SQL parametrizadas
  → routes            contrato público
```

- Los fixtures sintéticos viven en `backend/src/providers/synthetic/` y usan
  identificadores `syn-*` con `source = "synthetic"`.
- La ingesta es idempotente: actualiza campos y `updated_at`, pero conserva
  `captured_at` de la primera captura.
- Un estado desconocido o un partido finalizado sin marcador aborta la
  transacción en lugar de guardar datos dudosos.
- La ingesta se ejecuta con un comando interno (`npm run ingest:synthetic`), no
  desde la API pública.
- Proveedor real: `backend/src/providers/football-data/` (elegido para el MVP) y
  `backend/src/providers/api-football/` (alternativa). Sin clave no se construyen
  y los comandos de ingesta fallan con un mensaje explícito. Requiere revisar
  licencia y cuota antes de usar datos reales (ver `DATA_SOURCES.md`).

## 5.2 Evaluación cronológica

```text
backtest-cli  → congela predicciones con corte = hora de inicio del partido
freeze-cli    → congela predicciones de partidos programados (uso "live")
evaluate-cli  → compara con el marcador final y calcula Brier/log loss
performance   → agrega métricas, calibración y comparación con la línea base
```

- Las predicciones son **append-only**: los triggers de la migración 002
  bloquean `UPDATE` y `DELETE`. Una corrección se registra como una evaluación
  nueva, no sobrescribiendo el pronóstico.
- El backtest walk-forward usa `data_cutoff_at = kickoff_at`, así que solo entran
  datos anteriores al partido y nunca se predicen encuentros posteriores a
  `now`.
- Partidos aplazados o cancelados quedan como `void`: no cuentan como acierto ni
  como error.
- La comparación con la línea base usa únicamente partidos evaluados por ambos
  modelos, para no comparar tamaños muestrales distintos.

## 6. Modelo de datos inicial (SQLite)

Mínimo de la Fase 1. Se amplía en fases posteriores sin reescribir.

**competitions**

| columna | tipo | notas |
| --- | --- | --- |
| `id` | INTEGER PK | |
| `name` | TEXT NOT NULL | |
| `country` | TEXT | |
| `source` | TEXT NOT NULL | origen del dato (`synthetic`, proveedor…) |
| `external_ref` | TEXT | identificador en el origen |
| `created_at` | TEXT NOT NULL | ISO 8601 UTC |

**teams**

| columna | tipo | notas |
| --- | --- | --- |
| `id` | INTEGER PK | |
| `name` | TEXT NOT NULL | |
| `source` | TEXT NOT NULL | |
| `external_ref` | TEXT | |
| `created_at` | TEXT NOT NULL | ISO 8601 UTC |

**matches**

| columna | tipo | notas |
| --- | --- | --- |
| `id` | INTEGER PK | |
| `competition_id` | INTEGER FK → competitions | |
| `season` | TEXT | p. ej. `2026` |
| `home_team_id` | INTEGER FK → teams | |
| `away_team_id` | INTEGER FK → teams | |
| `kickoff_at` | TEXT NOT NULL | ISO 8601 UTC |
| `status` | TEXT NOT NULL | `scheduled` \| `live` \| `finished` \| `postponed` \| `cancelled` |
| `home_goals` | INTEGER | NULL si no finalizado |
| `away_goals` | INTEGER | NULL si no finalizado |
| `source` | TEXT NOT NULL | |
| `external_ref` | TEXT | |
| `captured_at` | TEXT NOT NULL | instante de captura |
| `updated_at` | TEXT NOT NULL | |

Restricción única `(source, external_ref)` por tabla para deduplicar ingestas.
Índices previstos: `matches(kickoff_at)`, `matches(competition_id)`,
`matches(status)`.

Reglas:
- `postponed` y `cancelled` se gestionan explícitamente y **no** cuentan como
  derrota de una predicción.
- Un partido finalizado debe tener ambos marcadores; uno no finalizado, ninguno.

**model_versions** (migración 002)

| columna | tipo | notas |
| --- | --- | --- |
| `id` | INTEGER PK | |
| `model_id` | TEXT NOT NULL | p. ej. `poisson-1x2` |
| `version` | TEXT NOT NULL | versión semántica |
| `config_json` | TEXT NOT NULL | configuración congelada |
| `created_at` | TEXT NOT NULL | |

Único `(model_id, version)`: cambiar la configuración exige subir versión.

**predictions** (append-only)

| columna | tipo | notas |
| --- | --- | --- |
| `id` | INTEGER PK | |
| `model_version_id` | INTEGER FK → model_versions | |
| `match_id` | INTEGER FK → matches | |
| `mode` | TEXT | `live` \| `backtest` |
| `market` | TEXT | `match_result` \| `double_chance` \| `over_under_2_5` \| `both_teams_score` |
| `selection` | TEXT NOT NULL | |
| `line` | REAL | 2.5 en over/under; NULL en el resto |
| `probability` | REAL NOT NULL | CHECK 0–1 |
| `generated_at` / `data_cutoff_at` | TEXT NOT NULL | UTC |
| `inputs_json` | TEXT NOT NULL | tamaño muestral y medias usadas |
| `created_at` | TEXT NOT NULL | |

Índice único sobre `(model_version_id, match_id, mode, market, selection,
COALESCE(line, -1))`. Triggers `predictions_no_update` y `predictions_no_delete`.

**prediction_evaluations**

| columna | tipo | notas |
| --- | --- | --- |
| `id` | INTEGER PK | |
| `prediction_id` | INTEGER UNIQUE FK | una evaluación por predicción |
| `match_id` | INTEGER FK → matches | |
| `status` | TEXT | `evaluated` \| `void` |
| `outcome` | TEXT | resultado observado |
| `won` | INTEGER | 0/1, NULL si void |
| `brier` / `log_loss` | REAL | NULL si void |
| `evaluated_at` | TEXT NOT NULL | |
| `note` | TEXT | motivo del void |

## 7. Pruebas

- **Unitarias (Vitest):** normalización, mercados, límites, abstención, fechas y
  ausencia de información futura (cuando existan esos módulos).
- **API (Supertest):** contrato de `/api/health` (200 y 503), validación de
  parámetros y forma de los errores.
- **Migraciones:** aplicar desde cero sobre una base temporal y verificar el
  esquema resultante.
- Toda verificación se ejecuta realmente antes de afirmar que pasa.

## 8. Criterios de aceptación de la Fase 1

1. `npm install` en la raíz instala frontend y backend vía workspaces.
2. Las migraciones crean una base SQLite funcional desde cero, de forma repetible.
3. `GET /api/health` responde `200` con el JSON descrito y `503` si la BD falla.
4. El frontend arranca, muestra el estado de la API y cubre estados
   `loading` / `error`.
5. `build`, `lint` y `test` corren y pasan localmente; se reporta lo comprobado y
   lo pendiente.
