# Tareas

Checklist por fases. Marcar solo lo que esté realmente hecho y verificado.
Detalle técnico en [`ARCHITECTURE.md`](ARCHITECTURE.md); reglas de trabajo en
[`../AGENTS.md`](../AGENTS.md).

## Fase 0 — Entorno, decisiones y documentación

- [x] Inspeccionar entorno (Node 24.22.1, npm 11.19.1, git 2.56.0).
- [x] Confirmar que el repositorio estaba vacío (solo `AGENTS.md`).
- [x] Crear `README.md` con alcance, stack y aviso de uso.
- [x] Crear `.gitignore` y `.env.example` (sin secretos).
- [x] Redactar `docs/ARCHITECTURE.md`.
- [x] Redactar `docs/TASKS.md`.
- [x] Redactar `docs/DECISIONS.md` con las decisiones iniciales.
- [x] Redactar `docs/DATA_SOURCES.md` con criterios y candidatos.
- [x] Inicializar repositorio git local (sin remoto ni push).
- [x] Definir dependencias exactas y obtener autorización para `npm install`.

## Fase 1 — Esqueleto funcional

- [x] `package.json` raíz con workspaces `frontend` y `backend`.
- [x] `backend/`: Express + Zod + SQLite, configuración desde entorno.
- [x] Migración inicial: `competitions`, `teams`, `matches`.
- [x] `GET /api/health` con comprobación de base de datos.
- [x] Pruebas de API de `/api/health` (200 y 503) con Supertest.
- [x] Prueba de migración desde cero.
- [x] `frontend/`: Vite + React + Tailwind + Router (shadcn/ui se añade en Fase 2).
- [x] Pantalla de estado que consuma `/api/health` (loading / error / ok).
- [x] Verificar `build`, `lint` y `test`.
- [ ] Commit inicial en git. *Pendiente de autorización explícita.*

## Fase 2 — Ingesta y visualización de partidos

- [x] Adaptador de proveedor con fixtures sintéticos etiquetados.
- [x] Normalización de equipos, competiciones y estados.
- [x] `GET /api/competitions` y `GET /api/matches?date=&competitionId=`.
- [x] `GET /api/matches/:id` con detalle y fecha de captura.
- [x] Dashboard de partidos con filtros, hora local y estados vacío/error.
- [x] Detalle de partido con datos disponibles y aviso de datos sintéticos.
- [x] Pruebas de normalización, ingesta idempotente, fechas y API.
- [ ] Commit de la fase 2. *Pendiente de autorización explícita.*

## Fase 3 — Motor base y Poisson

- [x] Línea base (frecuencias) con métrica de referencia.
- [x] Poisson local/visitante con parámetros previos al partido.
- [x] Distribución de marcadores normalizada y mercados derivados (1X2, doble
      oportunidad, over/under 2.5, ambos marcan).
- [x] Pruebas de invariantes (suma de probabilidades, masa total, abstención,
      ausencia de datos futuros).
- [x] `GET /api/matches/:id/predictions` y panel de predicción en el detalle.
- [x] `docs/MODEL_CARD.md`.
- [ ] Calibración y evaluación cronológica (Fase 4).
- [ ] Commit de la fase 3. *Pendiente de autorización explícita.*

## Fase 4 — Evaluación cronológica

- [ ] Predicciones congeladas e inmutables con fecha de corte.
- [ ] Evaluación walk-forward, calibración, Brier y log loss.
- [ ] Historial auditable y comparación con línea base.

## Fase 5 — Dashboard de rendimiento y UX

- [ ] Panel de cobertura, calibración y métricas por mercado.
- [ ] Gráficos accesibles y tratamiento de errores/datos incompletos.

## Fase 6 — Mercados adicionales, cuotas e IA (condicionado a datos)

- [ ] Hándicap asiático, tarjetas, córners y remates con datos y modelos propios.
- [ ] Cuotas de referencia y probabilidad implícita sin margen.
- [ ] Explicaciones asistidas por IA (solo explica probabilidades ya calculadas).

## Fase 7 — Seguridad, legal y despliegue

- [ ] Revisión de seguridad, privacidad, licencias y obligaciones legales.
- [ ] Despliegue aprobado explícitamente.
