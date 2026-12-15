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
- [x] Commit inicial en git.

## Fase 2 — Ingesta y visualización de partidos

- [x] Adaptador de proveedor con fixtures sintéticos etiquetados.
- [x] Normalización de equipos, competiciones y estados.
- [x] `GET /api/competitions` y `GET /api/matches?date=&competitionId=`.
- [x] `GET /api/matches/:id` con detalle y fecha de captura.
- [x] Dashboard de partidos con filtros, hora local y estados vacío/error.
- [x] Detalle de partido con datos disponibles y aviso de datos sintéticos.
- [x] Pruebas de normalización, ingesta idempotente, fechas y API.
- [x] Adaptador API-Football preparado (cliente, mapeo y `.env`), sin llamadas
      reales ni datos reales.
- [x] Adaptador football-data.org preparado y elegido para el MVP (cliente,
      mapeo, limitador, CLI y pruebas).
- [x] Ingesta real de tres temporadas de Premier League (2024/25, 2025/26,
      2026/27: 1 140 partidos, 909 finalizados) en base separada
      `sports-real.db`, backtest walk-forward (851 evaluables) y corrección del
      prefijo `/v4`.
- [x] Calibración probada fuera de muestra: exponente global y pesos por
      selección, ambos descartados (t pareado ≈ -0,6 y -1,1). Comando
      `npm run calibrate` disponible.
- [x] Base real ampliada a Premier League, LaLiga y Serie A (3 420 partidos,
      2 738 finalizados). El modelo supera a la línea base en las tres ligas.
- [x] Dixon-Coles implementado (`applyDixonColes`, `npm run fit:rho`, versión
      0.2.0 de prueba) y descartado con test pareado (1X2 t = -0.62). Comando
      `npm run compare-models` añadido para comparar versiones por partido.
- [x] Commit de la fase 2.

## Fase 3 — Motor base y Poisson

- [x] Línea base (frecuencias) con métrica de referencia.
- [x] Poisson local/visitante con parámetros previos al partido.
- [x] Distribución de marcadores normalizada y mercados derivados (1X2, doble
      oportunidad, over/under 2.5, ambos marcan).
- [x] Pruebas de invariantes (suma de probabilidades, masa total, abstención,
      ausencia de datos futuros).
- [x] `GET /api/matches/:id/predictions` y panel de predicción en el detalle.
- [x] `docs/MODEL_CARD.md`.
- [x] Calibración y evaluación cronológica (Fase 4).
- [x] Commit de la fase 3.

## Fase 4 — Evaluación cronológica

- [x] Predicciones congeladas e inmutables con fecha de corte.
- [x] Evaluación walk-forward, calibración, Brier y log loss.
- [x] Historial auditable y comparación con línea base.
- [x] `GET /api/predictions/history`, `GET /api/models` y
      `GET /api/models/:id/performance`.
- [x] Comandos `npm run backtest`, `npm run freeze`, `npm run evaluate` y
      `npm run demo:prepare`.
- [x] Pruebas de inmutabilidad, walk-forward, void por aplazamiento y métricas.
- [x] Commit de la fase 4.

## Fase 5 — Dashboard de rendimiento y UX

- [x] Panel de cobertura, calibración y métricas por mercado.
- [x] Gráficos accesibles y tratamiento de errores/datos incompletos.
- [x] Filtros por versión de modelo, mercado, periodo y competición.
- [x] Desglose por liga en rendimiento (Brier 1X2 modelo vs línea base con
      test pareado por competición).
- [x] Historial reciente de predicciones evaluadas en el panel, con filtro de
      competición y enlace al detalle.
- [x] Carga diferida de Recharts para no penalizar la página de partidos.
- [x] Página `/predicciones` con los próximos partidos y su probabilidad
      (`GET /api/predictions/upcoming`); se etiqueta como cálculo al momento,
      no como predicción congelada.
- [x] Detalle de partido finalizado: predicción congelada prepartido y su
      evaluación, en lugar de una abstención.
- [x] Estadísticas previas del detalle (`GET /api/matches/:id/statistics`):
      forma reciente, local/visitante, últimos enfrentamientos y medias de la
      competición, solo con datos anteriores al inicio.
- [x] Experimento Dixon-Coles por liga (`fit:rho --competition`), descartado.
- [x] Las 12 competiciones del plan gratuito ingeridas (10 575 partidos) y
      evaluadas por liga: ventaja clara frente a la línea base en 8 de 11
      ligas; sin ventaja en Championship; copas con cobertura baja.
- [x] Refresco automático `npm run refresh` (copia, ingesta temporada
      actual, backtest incremental, congelación en vivo y evaluación).
- [x] Commit de la fase 5.

## Fase 6 — Mercados adicionales, cuotas e IA (condicionado a datos)

- [ ] Hándicap asiático, tarjetas, córners y remates con datos y modelos propios.
- [ ] Cuotas de referencia y probabilidad implícita sin margen.
- [ ] Explicaciones asistidas por IA (solo explica probabilidades ya calculadas).

## Fase 7 — Seguridad, legal y despliegue

- [x] CI (GitHub Actions: test, lint, build), copia de seguridad de la base
      (`npm run db:backup`), refresco automático (`npm run refresh`), modo de
      un solo proceso (la API sirve el frontend compilado si existe
      `frontend/dist`), cabeceras de seguridad y limitador en producción, y
      guía `docs/DEPLOY.md`.
- [x] Licencia de la fuente: plan gratuito de football-data.org confirmado
      por el usuario, con atribución visible en la UI. *Re-verificar si se
      monetiza o cambia de plan.*
- [x] Despliegue público en **Render Free** (`render.yaml`) con snapshot
      externo de la base (Supabase Storage), sin tarjeta:
      https://predictionsftb.onrender.com (verificado el 2026-12-15:
      health ok, 12 competiciones y predicciones restauradas desde el
      snapshot). Fly.io se descartó por exigir pago registrado incluso en
      su plan gratuito.
