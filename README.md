# Plataforma de análisis y predicciones deportivas

Aplicación web responsive para consultar partidos, analizar estadísticas y generar
predicciones deportivas cuantificadas, reproducibles y evaluables históricamente.
Empieza por fútbol.

> **Aviso de alcance:** proyecto informativo y de simulación. No acepta dinero, no
> ejecuta apuestas, no integra casas de apuestas ni automatiza transacciones. No
> promete ganancias. Las predicciones son estimaciones con incertidumbre, nunca
> certezas.

## Estado actual

**Fase 1 — esqueleto funcional.** Backend con `/api/health`, SQLite con
migraciones y frontend que muestra el estado del servicio.

Las fases y su progreso se registran en [`docs/TASKS.md`](docs/TASKS.md).

## Documentación

| Documento | Contenido |
| --- | --- |
| [`AGENTS.md`](AGENTS.md) | Reglas de trabajo, alcance, arquitectura y criterios estadísticos |
| [`docs/ARCHITECTURE.md`](docs/ARCHITECTURE.md) | Estructura, contratos API, esquema de datos y criterios de Fase 1 |
| [`docs/TASKS.md`](docs/TASKS.md) | Checklist por fases con estado |
| [`docs/DECISIONS.md`](docs/DECISIONS.md) | Registro breve de decisiones técnicas |
| [`docs/DATA_SOURCES.md`](docs/DATA_SOURCES.md) | Criterios y candidatos de proveedores de datos |

## Stack previsto

- **Frontend:** React, Vite, JavaScript, Tailwind CSS, shadcn/ui, React Router, Recharts.
- **Backend:** Node.js, Express, JavaScript, Zod.
- **Datos:** SQLite (MVP) con migraciones y consultas parametrizadas.
- **Pruebas:** Vitest; pruebas de API con Supertest.

## Cómo arrancar (desarrollo)

Requiere **Node.js >= 22** (probado con Node 24).

```bash
npm install          # instala workspaces frontend y backend
npm run migrate      # crea backend/data/sports.db con el esquema inicial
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
npm test      # pruebas de API y migraciones (Vitest + Supertest)
npm run lint  # ESLint en backend y frontend
npm run build # build de producción del frontend
```

## Estado de verificación

- `npm test`: **6 pruebas en 2 suites**, todas en verde.
- `npm run lint`: sin errores ni advertencias.
- `npm run build`: build correcto.
- `GET /api/health`: verificado respondiendo `200` con la base de datos disponible.
