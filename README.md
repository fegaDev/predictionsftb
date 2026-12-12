# Plataforma de análisis y predicciones deportivas

Aplicación web responsive para consultar partidos, analizar estadísticas y generar
predicciones deportivas cuantificadas, reproducibles y evaluables históricamente.
Empieza por fútbol.

> **Aviso de alcance:** proyecto informativo y de simulación. No acepta dinero, no
> ejecuta apuestas, no integra casas de apuestas ni automatiza transacciones. No
> promete ganancias. Las predicciones son estimaciones con incertidumbre, nunca
> certezas.

## Estado actual

**Fase 3 — motor de predicciones.** Backend con modelo Poisson, línea base,
abstención explícita y `GET /api/matches/:id/predictions`; el detalle del partido
muestra las probabilidades de 1X2, doble oportunidad, más/menos 2.5 y ambos
marcan.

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
```

Después, en dos terminales:

```bash
npm run dev:backend   # API en http://localhost:3001
npm run dev:frontend  # UI en http://localhost:5173
```

Variables de entorno: copia `.env.example` a `.env` en la raíz si necesitas
cambiar los valores por defecto. El `.env` no se versiona.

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
| `GET /api/competitions` | Competiciones ordenadas por nombre |
| `GET /api/matches?date=YYYY-MM-DD&competitionId=&status=` | Partidos del día local, filtrados y paginados |
| `GET /api/matches/:id` | Detalle de un partido |
| `GET /api/matches/:id/predictions` | Predicción prepartido o abstención con motivos |

`date` se interpreta en `DISPLAY_TIMEZONE` (por defecto `America/Lima`), aunque
los instantes se guardan en UTC.

## Datos de demostración

Los datos son **sintéticos**: competiciones, equipos y marcadores ficticios con
`source = "synthetic"`. No representan partidos reales y la UI lo indica de forma
visible. `npm run seed` es idempotente y puede ejecutarse varias veces.

## Estado de verificación

- `npm test`: **47 pruebas en 9 suites**, todas en verde.
- `npm run lint`: sin errores ni advertencias.
- `npm run build`: build correcto.
- Endpoints verificados en ejecución real: `/api/health`, `/api/competitions`,
  `/api/matches` (filtros y paginación), `/api/matches/:id`,
  `/api/matches/:id/predictions` y errores 400/404.
- Modelo documentado en [`docs/MODEL_CARD.md`](docs/MODEL_CARD.md).
