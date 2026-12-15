# Decisiones

Registro breve de decisiones técnicas. Formato: fecha, decisión, motivo y
alternativas descartadas. No duplicar contenido de `AGENTS.md`.

---

## 2026-12-12 — Fase 0: decisiones iniciales

### D-001 · Gestor de paquetes: npm
- **Decisión:** usar `npm` con **workspaces** (`frontend`, `backend`) desde un
  `package.json` raíz.
- **Motivo:** está disponible en el entorno (11.19.1), no requiere instalar otro
  gestor y los workspaces evitan duplicar dependencias comunes.
- **Alternativas descartadas:** pnpm/yarn (sin necesidad medible).
- **Estado:** *pendiente de autorización* para crear `package.json` e instalar.

### D-002 · Lenguaje: JavaScript puro con módulos ESM
- **Decisión:** JavaScript (no TypeScript) tanto en frontend como en backend, con
  `import`/`export` y modo estricto.
- **Motivo:** el stack fijado en `AGENTS.md` indica JavaScript; se evita una capa
  de compilación adicional. La validación de datos se hace en tiempo de
  ejecución con Zod.
- **Riesgo:** menos garantías estáticas; se compensa con Zod y pruebas.
- **Alternativas descartadas:** TypeScript (no contemplado en el stack; se puede
  reconsiderar con aprobación expresa).

### D-003 · Estructura: monolito modular en un solo repositorio
- **Decisión:** un repositorio con carpetas `frontend/` y `backend/`.
- **Motivo:** menor complejidad operativa en el MVP.

### D-004 · Base de datos: SQLite con migraciones propias
- **Decisión:** SQLite con migraciones versionadas y consultas parametrizadas.
- **Motivo:** volumen y concurrencia del MVP no justifican PostgreSQL; SQLite es
  reproducible y sin servidor. Se migrará solo si hay necesidad medida.
- **Alternativas descartadas:** PostgreSQL (complejidad innecesaria ahora).

### D-005 · Fechas: almacenar en UTC, mostrar en America/Lima
- **Decisión:** persistir ISO 8601 UTC; presentar en `DISPLAY_TIMEZONE`
  (`America/Lima` por defecto) desde `lib/` del frontend.
- **Motivo:** coherencia de datos y experiencia local.

### D-006 · Contratos de error uniformes
- **Decisión:** errores como `{ error: { code, message } }`, sin trazas internas.
- **Motivo:** seguridad y consistencia para el cliente.

### D-007 · Datos: fixtures sintéticos hasta tener proveedor autorizado
- **Decisión:** ningún dato real inventado; toda muestra de desarrollo va
  etiquetada como sintética. Detalle en [`DATA_SOURCES.md`](DATA_SOURCES.md).

### D-008 · git local, sin remoto
- **Decisión:** inicializar git localmente cuando se autorice; sin remotos ni
  `push` sin aprobación explícita.
- **Estado:** *pendiente de autorización*.

---

## 2026-12-12 — Fase 1: esqueleto funcional

### D-009 · Acceso a SQLite con `better-sqlite3`
- **Decisión:** `better-sqlite3` (Opción A) en lugar de `node:sqlite`.
- **Motivo:** API síncrona estable y ampliamente usada; los binarios
  precompilados funcionaron en Windows con Node 24 (verificado).
- **Nota:** npm 11 muestra un aviso de *install scripts* no aprobados; el módulo
  carga y opera correctamente, así que no se ejecutó `install-scripts approve`.
- **Alternativa descartada:** `node:sqlite` (API aún experimental).

### D-010 · CORS propio en lugar del paquete `cors`
- **Decisión:** middleware de ~15 líneas con lista blanca por `CORS_ORIGIN`.
- **Motivo:** el caso de uso es un único origen conocido; evita una dependencia.
- **Riesgo:** si se necesitan preflight avanzados o credenciales, se sustituye
  por el paquete `cors` con aprobación.

### D-011 · Un único `.env` en la raíz
- **Decisión:** el backend carga `/.env` (raíz) con `process.loadEnvFile`; el
  frontend lee ese mismo archivo mediante `envDir: '..'` en `vite.config.js`.
- **Motivo:** evitar dos archivos de entorno y confusión de rutas.

### D-012 · Inyección de la base de datos en `createApp`
- **Decisión:** `createApp({ db, version, corsOrigin })` recibe sus dependencias.
- **Motivo:** pruebas con SQLite en memoria y con dobles que fallan, sin tocar
  variables globales ni el disco.

### D-013 · Versionado de dependencias observado
- `express ^5.3.0`, `zod ^4.6.7`, `better-sqlite3 ^13.2.0`.
- `vitest ^5.1.2`, `supertest ^7.3.2`, `eslint ^10.17.0`, `@eslint/js ^10.0.1`,
  `globals ^17.15.0`.
- `react ^19.3.1`, `react-dom ^19.3.1`, `react-router-dom ^7.18.7`.
- `vite ^8.4.2`, `@vitejs/plugin-react ^6.3.1`, `tailwindcss ^4.3.5`,
  `@tailwindcss/vite ^4.3.5`.

---

## 2026-12-12 — Fase 2: ingesta y visualización

### D-014 · Fixtures sintéticos con forma de proveedor externo
- **Decisión:** los fixtures imitan la estructura `fixture/league/teams/goals`
  de un proveedor real y usan ids `syn-*` con `source = "synthetic"`.
- **Motivo:** ejercita el adaptador y la normalización de verdad; sustituir el
  proveedor sintético por uno real no obliga a tocar el resto.
- **Garantía:** ningún dato puede confundirse con un resultado real; la UI lo
  indica y el `source` queda en la base de datos.

### D-015 · Ingesta idempotente con `upsert` por `(source, external_ref)`
- **Decisión:** cada registro se inserta o actualiza por su clave natural;
  `captured_at` se conserva y `updated_at` refleja la última ingesta.
- **Motivo:** evitar duplicados y permitir refrescar datos sin borrar historial
  de captura. Todo ocurre en una transacción.

### D-016 · Filtro por día local traducido a rango UTC
- **Decisión:** `?date=` se interpreta en `DISPLAY_TIMEZONE` y se convierte a
  `[inicio, fin)` UTC con `Intl` (sin librería de fechas).
- **Motivo:** `kickoff_at` se guarda en UTC, pero el usuario piensa en días
  locales. Se calculan los límites del día siguiente para cubrir días de 23/25 h.

### D-017 · Componentes de UI estilo shadcn escritos a mano
- **Decisión:** `Card`, `Badge` y utilidades (`cn`) siguen las convenciones de
  shadcn/ui, pero se escriben en el repo en lugar de ejecutar el CLI.
- **Motivo:** el CLI añade Radix y muchos archivos que aún no se usan; las
  dependencias añadidas son `clsx`, `tailwind-merge` y
  `class-variance-authority`. Los componentes Radix se incorporarán cuando
  aporten valor (diálogos, menús, selectores complejos).
- **Riesgo:** los componentes no serán idénticos a los del catálogo; se
  sustituirán cuando se instale shadcn/ui formalmente.

### D-018 · Comando `seed` para la demostración
- **Decisión:** `npm run seed` ejecuta migraciones e ingesta sintética.
- **Motivo:** arrancar la demo con un solo comando sin insertar datos
  implícitamente al iniciar el servidor.

---

## 2026-12-12 — Fase 3: motor Poisson

### D-019 · Estimación por razones suavizadas, no por máxima verosimilitud
- **Decisión:** fuerzas de ataque/defensa como cociente respecto a la media de la
  competición, con suavizado de 3 "partidos equivalentes" hacia esa media.
- **Motivo:** es explicable, determinista, estable con muestras pequeñas y fácil
  de auditar. Un ajuste MLE iterativo añade complejidad que aún no está
  justificada por los datos disponibles.
- **Alternativa descartada:** MLE/Dixon-Coles (se reconsiderará cuando haya
  datos reales y evaluación walk-forward que lo respalde).

### D-020 · Umbrales de abstención explícitos
- **Decisión:** 20 partidos finalizados de competición y 4 por equipo antes del
  corte; si no se cumplen, la API responde `available: false` con motivos.
- **Motivo:** preferimos no predecir antes que predecir con datos insuficientes.
  Los umbrales están en `model.config.js` y documentados en `MODEL_CARD.md`.

### D-021 · Histórico sintético determinista con semilla
- **Decisión:** mini-liga de 4 equipos por competición (48 partidos) generada con
  PRNG sembrado, fijada en el código.
- **Motivo:** el motor necesita histórico para poder estimar; una semilla fija
  hace que pruebas y demo sean reproducibles. Se mantiene la etiqueta
  `source = "synthetic"` y el aviso en la UI.
- **Riesgo:** los resultados no tienen valor estadístico real; la calibración
  queda pendiente de datos autorizados.

### D-022 · Predicción bajo demanda (sin persistencia todavía)
- **Decisión:** en Fase 3 las predicciones se calculan en cada petición; no se
  guardan. La congelación inmutable y el historial llegan en Fase 4.
- **Motivo:** separar el motor determinista de la persistencia/evaluación reduce
  el riesgo de congelar predicciones con un motor aún en revisión.

---

## 2026-12-12 — Fase 4: evaluación cronológica

### D-023 · Predicciones append-only con triggers
- **Decisión:** `predictions` no admite `UPDATE` ni `DELETE`; dos triggers de
  SQLite abortan cualquier intento. La corrección se registra como evaluación
  nueva.
- **Motivo:** el historial debe ser auditable. Confiar solo en la disciplina del
  código es insuficiente; la base de datos impone la regla.
- **Consecuencia:** para cambiar una predicción hay que crear otra versión de
  modelo o un registro nuevo, nunca editar el existente.

### D-024 · Walk-forward con corte en la hora de inicio
- **Decisión:** el backtest congela cada partido finalizado usando
  `data_cutoff_at = kickoff_at` y salta los posteriores a `now`.
- **Motivo:** replica el escenario real "predecir justo antes de jugar" y evita
  fugas de información futura. No se reentrena en bloque con el futuro.
- **Limitación:** el histórico disponible por partido crece con el calendario;
  los primeros partidos carecen de muestra y quedan sin predicción.

### D-025 · Doble oportunidad evaluada por selección binaria
- **Decisión:** 1X2, over/under y ambos marcan se agregan como multiclase por
  partido; la doble oportunidad se evalúa como tres selecciones binarias
  solapadas.
- **Motivo:** `homeOrDraw`, `homeOrAway` y `drawOrAway` no son clases
  mutuamente excluyentes y suman más de 1. Tratarlas como multiclase produciría
  Brier y log loss incorrectos.
- **Consecuencia:** las métricas de doble oportunidad y las de 1X2 no son
  directamente comparables entre sí; se comparan por separado.

### D-026 · Comparación con línea base sobre los mismos partidos
- **Decisión:** `baselineComparison` solo incluye partidos en los que ambos
  modelos tienen evaluación.
- **Motivo:** la línea base se congela incluso cuando Poisson se abstiene; sin
  alinear la muestra, la comparación favorecería artificialmente a quien cubre
  más partidos.
- **Resultado actual (sintético):** con 11 partidos, el Brier de 1X2 es 0.744
  para Poisson y 0.736 para la línea base. **No se afirma superioridad**; la
  muestra es demasiado pequeña y los datos no son reales.

### D-027 · Scripts separados en lugar de ingesta automática
- **Decisión:** `backtest`, `freeze` y `evaluate` son comandos explícitos
  (`npm run demo:prepare` los encadena). El servidor solo lee.
- **Motivo:** mantener la API pública de solo lectura y hacer visible cuándo se
  congelan y evalúan predicciones. En producción se programarían con un job
  interno autenticado.

---

## 2026-12-12 — Fase 5: panel de rendimiento y proveedor real

### D-028 · Recharts con carga diferida
- **Decisión:** el panel de rendimiento usa Recharts y se carga con
  `React.lazy`/`Suspense`; queda en un chunk separado (~474 kB).
- **Motivo:** los gráficos son útiles pero pesados. La página de partidos no debe
  pagar ese coste si el usuario no entra al panel.
- **Accesibilidad:** cada gráfico va acompañado de una tabla equivalente (en
  `details` o visible), `accessibilityLayer` de Recharts y etiquetas con
  `aria-labelledby`.
- **Alternativa descartada:** SVG propio; se alejaba del stack acordado y exigía
  mantener ejes, tooltips y leyendas a mano.

### D-029 · Cobertura calculada contra partidos finalizados
- **Decisión:** el endpoint de rendimiento devuelve
  `coverage.evaluatedMatches / coverage.finishedMatches` para el periodo
  filtrado, con una nota explicando que la abstención baja la cobertura.
- **Motivo:** separar "¿cómo de bien predice?" de "¿a cuántos partidos llega?".
  Un Brier bueno sobre muy pocos partidos no es representativo.
- **Limitación:** la cobertura es global por modelo y mercado; no se desglosa por
  competición.

### D-030 · Adaptador API-Football inactivo por defecto
- **Decisión:** se implementa cliente, mapeo y comando
  `ingest:api-football`, pero sin clave no se ejecuta y la app sigue usando solo
  fixtures sintéticos. La clave se lee exclusivamente en el backend desde
  `API_FOOTBALL_KEY`.
- **Motivo:** preparar la integración real sin asumir credenciales ni licencia.
  El adaptador se prueba con `fetch` inyectado, sin llamadas de red.
- **Pendiente:** verificar licencia, cuota, cobertura y coste antes de usar datos
  reales (ver `DATA_SOURCES.md`).
- **Riesgo:** los estados de API-Football incluyen códigos que el normalizador no
  conocía (`SUSP`, `LIVE`, `AWD`, `WO`…); se mapean explícitamente y hay pruebas
  para los casos límite.

---

## 2026-12-14 — Proveedor football-data.org

### D-031 · football-data.org como proveedor principal del MVP
- **Decisión:** integrar football-data.org v4 en lugar de API-Football como
  primera fuente real. API-Football queda como alternativa ya implementada.
- **Motivo:** plan gratuito sin tarjeta con fixtures, resultados y tablas, API
  sencilla y cuota clara (12 competiciones, 10 req/min). Para el MVP informativo
  es suficiente y reduce coste y riesgo inicial. API-Football cubre más ligas y
  estadísticas, pero exige verificar plan y licencia.
- **Consecuencia:** si la liga objetivo no está en el plan gratuito, habrá que
  evaluar un plan de pago o volver a API-Football/Sportmonks.

### D-032 · Una llamada de partidos por competición y derivar el resto
- **Decisión:** el adaptador pide
  `/competitions/{código}/matches?season=...` una vez por competición y deriva
  competiciones y equipos de esos partidos. Si no hay temporada configurada,
  consulta `currentSeason` una sola vez por competición.
- **Motivo:** minimiza llamadas (importante con 10 req/min), garantiza que los
  identificadores de competición y equipo coinciden con los referenciados por
  los partidos y evita fallos por listas desincronizadas.
- **Coste:** si una competición no tiene partidos en la temporada, no aparece.
  Es aceptable para fixtures y resultados.

### D-033 · Limitador de frecuencia en el cliente
- **Decisión:** el cliente espacia las peticiones con
  `FOOTBALL_DATA_MIN_INTERVAL_MS` (6 s por defecto) y serializa las llamadas.
- **Motivo:** respetar el límite del plan gratuito sin depender de que el código
  llamante recuerde esperar. En pruebas se inyecta `minIntervalMs: 0`.
- **Pendiente:** para producción, además de cache, evaluar un plan con más cuota.

### D-034 · Descartar partidos con equipos TBD
- **Decisión:** los partidos sin ambos equipos definidos se omiten y el comando
  informa cuántos se descartaron.
- **Motivo:** no inventar identificadores ni nombres. Un partido de eliminatoria
  sin rival definido no puede normalizarse de forma segura.
- **Consecuencia:** la cobertura inicial puede ser menor que el total publicado
  por el proveedor.

### D-035 · La clave vive solo en `.env`, nunca en `.env.example`
- **Decisión:** `.env.example` contiene únicamente nombres de variables, sin
  valores. Las claves reales se escriben en `.env`, que está en `.gitignore`.
- **Motivo:** `.env.example` sí se versiona; un secreto ahí termina en el
  historial de Git aunque después se borre.
- **Consecuencia:** al rotar una clave hay que actualizar `.env` a mano; el
  ejemplo no sirve como respaldo.
- **Recomendación:** si una clave se llega a commitear, rotarla en el proveedor
  en lugar de intentar borrar el commit.

### D-036 · Datos reales en una base separada de los sintéticos
- **Decisión:** la ingesta real usa `DATABASE_URL=./data/sports-real.db`; la base
  de demostración con fixtures sintéticos no se toca.
- **Motivo:** mezclar fuentes en la misma competición invalida la evaluación y
  hace imposible distinguir qué parte del rendimiento es real.
- **Consecuencia:** el panel y los comandos de evaluación deben ejecutarse con la
  misma `DATABASE_URL` que se ingirió.

### D-037 · Corrección del prefijo `/v4` en el cliente HTTP
- **Decisión:** el cliente de football-data.org recorta la barra inicial del
  `path` y garantiza barra final en la base antes de construir la URL.
- **Motivo:** `new URL('/competitions/PL/matches', '.../v4')` descarta `/v4` y
  producía 404. Las pruebas previas solo comprobaban parte de la URL.
- **Consecuencia:** las pruebas ahora comparan la URL completa, incluido el
  prefijo de la base.

### D-038 · Backtest real con tres temporadas en el plan gratuito
- **Decisión:** usar las temporadas 2024/25, 2025/26 y 2026/27 de Premier League
  como conjunto real de evaluación (1 140 partidos, 909 finalizados), todo en la
  base `sports-real.db`.
- **Motivo:** el plan gratuito sí devuelve temporadas anteriores; con una sola
  media temporada (109 partidos evaluables) cualquier comparación con la línea
  base era anecdótica. Con 851 partidos la cobertura sube al 93.6 %.
- **Resultado:** 1X2 Brier 0.625 frente a 0.660 de la línea base, con degradación
  suave por temporada (0.613 → 0.629 → 0.645). Se documenta sin afirmar
  significancia ni estabilidad.
- **Consecuencia:** la comparación sigue limitada a una liga y a mercados
  derivados del mismo modelo de goles.

### D-039 · Calibración por exponente de la matriz: implementada y desactivada
- **Decisión:** añadir `applyExponent` (matriz de marcadores elevada a `γ` y
  renormalizada) y el comando `npm run calibrate`, pero mantener
  `MODEL.calibrationExponent = 1` y la versión `0.1.0`.
- **Motivo:** un exponente menor que 1 aplana la distribución y actúa sobre la
  matriz completa, de modo que los cuatro mercados siguen siendo coherentes.
  Se ajusta solo con la temporada de entrenamiento y se valida en las
  posteriores.
- **Resultado fuera de muestra:** γ = 0.88 (2024/25) y γ = 1.05 (2025/26); el
  1X2 empeora en dos de tres cortes y las mejoras en over/under y ambos marcan
  son de ~0.003 de Brier. No compensa una versión nueva del modelo.
- **Consecuencia:** no se congela una versión calibrada ni se rehace el backtest;
  las predicciones existentes siguen siendo válidas. El comando permite repetir
  el experimento con más datos.
- **Alternativa considerada:** calibrar 1X2 por separado de los demás mercados;
  descartada porque rompe la coherencia entre mercados derivados.

### D-040 · Calibración por selección: implementada y descartada con test pareado
- **Decisión:** añadir `applyOutcomeWeights` (pesos por resultado sobre la matriz,
  renormalizados) y el modo `--method=selection` de `npm run calibrate`, pero no
  activarlos: `MODEL` sigue sin pesos y en `0.1.0`.
- **Motivo:** es el equivalente coherente de calibrar local/empate/visitante por
  separado; multiplicar 1X2 directamente por pesos dejaría de sumar 1 y rompería
  doble oportunidad.
- **Resultado fuera de muestra:** mejora en los tres cortes (ΔBrier −0.0011 y
  −0.0053), pero con pesos inestables entre temporadas (empate 1.03 frente a
  1.23). El test pareado da t = −0.59 (n=511) y t = −1.10 (n=142): compatible
  con ruido.
- **Consecuencia:** `pairedBrierTest` queda en el comando para que cualquier
  mejora futura se mida con su incertidumbre y no solo con la media.
- **Siguiente hipótesis:** el sesgo de empates apunta a la independencia de los
  goles; el candidato con fundamento es Dixon-Coles, no más calibración post-hoc.

### D-041 · Tres ligas y Dixon-Coles: dados por buenos y descartados
- **Decisión:** ampliar la base real a Premier League, LaLiga y Serie A
  (3 420 partidos, 2 738 finalizados) y probar Dixon-Coles como versión `0.2.0`
  con `rho = -0.035`. No se adopta: `MODEL` sigue en `0.1.0` con `rho = 0`.
- **Motivo:** con una liga las conclusiones eran frágiles. El modelo supera a la
  línea base en las tres ligas por separado (t = −2.51, −4.95, −5.15 en 1X2).
- **Resultado de Dixon-Coles:** `rho` estable (−0.035 con 2024/25, −0.045 con
  2025/26), pero ΔBrier 1X2 = −0.0010 ± 0.0017 (t = −0.62); en LaLiga y Serie A
  el efecto es ~0. Solo ambos marcan alcanza |t| = 2.28 con una mejora de 0.003.
- **Consecuencia:** se conservan `applyDixonColes`, `fit:rho` y el nuevo
  `compare-models` (comparación pareada por partido entre versiones). Cualquier
  cambio futuro de modelo debe superar ese test antes de congelar versión.

### D-042 · Dixon-Coles por liga: descartado
- **Decisión:** probar `rho` ajustado por competición (Premier League, LaLiga,
  Serie A) con entrenamiento 2024/25 y prueba 2025/26–2026/27. No se adopta:
  `MODEL` sigue en `0.1.0` con `rho = 0` global.
- **Resultado:** Premier League ρ = −0.045 con ΔBrier −0.0011 (t = −1.79,
  n = 511); LaLiga ρ = +0.035 con Δ +0.0002 (t = +0.38); Serie A ρ = −0.100
  con Δ +0.0014 (t = +1.08). Solo la primera mejora y sin alcanzar |t| ≥ 2.
- **Consecuencia:** `fit:rho` acepta `--competition` y ventanas `--test-from/
  --test-to` con test pareado integrado, para repetir el experimento cuando
  haya más temporadas. No se congela ninguna versión por liga.

### D-044 · Las 12 competiciones gratuitas y sus resultados por liga
- **Decisión:** ingerir las 12 competiciones del plan gratuito de
  football-data.org (PL, PD, SA, BL1, FL1, DED, PPL, ELC, BSA, CL, WC, EC):
  10 575 partidos y 8 843 finalizados. El usuario confirma que la licencia
  gratuita de la API cubre este uso; la UI añade atribución visible a
  football-data.org. Si en el futuro se monetiza o cambia el plan, se
  re-verifican los términos comerciales.
- **Resultado:** en la ventana de prueba 2025/26–2026/27 (4 836 partidos) el
  modelo `0.1.0` bate a la línea base con |t| ≥ 2 en 8 de 11 ligas. No bate
  al Championship (Δ −0.0017, t = −0.26) y las copas internacionales tienen
  cobertura baja por histórico intra-competición escaso.
- **Consecuencia:** el panel de rendimiento muestra el desglose por las 12
  competiciones; no se afirma ventaja en Championship ni en torneos cortos.

### D-045 · Refresco automático y preparación para publicar
- **Decisión:** nuevo `npm run refresh` (copia de seguridad, ingesta de la
  temporada actual de las 12 ligas, backtest incremental, congelación en
  vivo y evaluación). El backtest omite partidos ya congelados de la versión
  activa. Para publicar: servicio en un solo proceso (`docs/DEPLOY.md`),
  cabeceras de seguridad y limitador en producción, atribución de la fuente.
- **Motivo:** la ingesta manual envejecía los datos en días; sin refresco,
  `/predicciones` mostraba un mundo detenido una semana después.
### D-045 · Refresco automático y preparación para publicar
- **Decisión:** nuevo `npm run refresh` (copia de seguridad, ingesta de la
  temporada actual de las 12 ligas, backtest incremental, congelación en
  vivo y evaluación). El backtest omite partidos ya congelados de la versión
  activa. Para publicar: servicio en un solo proceso (`docs/DEPLOY.md`),
  cabeceras de seguridad y limitador en producción, atribución de la fuente.
- **Motivo:** la ingesta manual envejecía los datos en días; sin refresco,
  `/predicciones` mostraba un mundo detenido una semana después.
- **Consecuencia:** el refresco está pensado como tarea semanal en el host.
  Sigue sin haber remoto ni despliegue real: eso requiere la cuenta/host
  del usuario. El primer refresco completo generó 70 733 probabilidades de
  backtest y 22 516 en vivo (verificado).

### D-046 · Fly.io descartado por exigir pago; Render gratuito con snapshot
- **Decisión:** no desplegar en Fly.io (su plan personal gratuito exige
  registrar una tarjeta para crear recursos) y desplegar en **Render Free**
  sin tarjeta. Como el plan free pierde el sistema de archivos al dormirse
  (15 min sin tráfico), la SQLite se persiste como snapshot gzip en
  Supabase Storage: se descarga al arrancar si no hay base local y se
  re-sube tras cada refresco programado.
- **Motivo:** es el único camino público sin tarjeta que conserva el
  histórico auditable. Las alternativas gratuitas (Postgres free de 30 días,
  reconstruir la base en cada arranque) pierden datos o degradan el servicio.
- **Consecuencia:** el despliegue es un Web Service `free` desde
  `render.yaml` (Blueprint), con programador interno de refresco. Límites
  aceptados: despertar de ~1 minuto, 750 horas de instancia/mes y snapshot
  como única persistencia. Si algún día hay tarjeta, el paso natural es un
  disco persistente pagado y jubilar el snapshot.
- **Pendiente del usuario:** crear el bucket en Supabase, subir
  `sports-real.db.gz` y crear el servicio desde el Blueprint (los secretos
  solo se escriben en los dashboards, nunca en Git ni en el chat).
- **Desplegado y verificado (2026-12-15):**
  https://predictionsftb.onrender.com responde con el snapshot restaurado
  (12 competiciones, 1 727 partidos programados con predicción). Primera
  visita tras dormirse: ~1 minuto de despertar, como documenta Render.

### D-043 · Producción local en un solo proceso y copia de seguridad
- **Decisión:** `server.js` sirve `frontend/dist` si existe (con fallback SPA
  fuera de `/api`) y se añade `npm run db:backup` (API `backup` de
  better-sqlite3) más CI en GitHub Actions (test, lint, build).
- **Motivo:** sin esto, para “ver el proyecto” hacían falta dos procesos de
  desarrollo y la base SQLite no tenía copia consistente fuera de Git.
- **Consecuencia:** `npm run build` + `DATABASE_URL=./data/sports-real.db
  npm run start -w backend` sirve UI y API en el puerto 3001. La licencia de
  los datos reales sigue pendiente (D-036/DATA_SOURCES), así que esto no es
  todavía un despliegue público.

---

## Pendiente de decidir

- Momento de introducir shadcn/ui formalmente (previsto: Fase 5).
- Frecuencia de congelación/evaluación en un despliegue real (cron, job interno).
- Si se persiste el histórico de entrenamiento por predicción o solo su
  referencia (`data_cutoff_at` + versión de modelo).
- Criterio para retirar una versión de modelo con mal rendimiento sostenido.
