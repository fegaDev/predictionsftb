# Fuentes de datos

Estado: **adaptador de football-data.org verificado con clave real (2026-12-14)**.
Los datos reales se ingieren en una base separada (`backend/data/sports-real.db`)
y no se mezclan con los **fixtures sintéticos etiquetados**, que siguen siendo el
valor por defecto. API-Football queda como alternativa inactiva. El usuario
confirma que la licencia **gratuita** de football-data.org cubre este uso y la
UI muestra la atribución correspondiente; si el proyecto se monetiza o cambia
de plan hay que re-verificar los términos comerciales (ver `docs/DEPLOY.md`).
No se inventan resultados reales, lesiones, alineaciones, cuotas ni
estadísticas.

## Criterios de selección

Antes de integrar un proveedor hay que documentar:

- Cobertura (competiciones, temporadas, mercados y estadísticas).
- Licencia y condiciones de uso comercial.
- Coste y modelo de precios.
- Límites de peticiones (rate limits) y política de reintentos.
- Campos disponibles y su granularidad temporal.
- Retrasos de actualización y política de datos en vivo.
- Política de almacenamiento y redistribución de datos.

## Candidatos por evaluar

> Ninguno está contratado ni evaluado en profundidad todavía. La tabla refleja
> solo categorías a investigar; **no** constituye recomendación.

| Candidato | Tipo | Estado | Notas |
| --- | --- | --- | --- |
| Fixtures sintéticos | Interno | En uso | Datos claramente etiquetados para desarrollo y pruebas |
| football-data.org (v4) | Externo | Adaptador preparado, **elegido para el MVP** | Fixtures y resultados; plan gratuito de 12 competiciones |
| API-Football (API-SPORTS) | Externo | Adaptador preparado, sin clave | `GET /leagues`, `/teams`, `/fixtures`; requiere licencia y plan |
| Proveedor de estadísticas avanzadas (xG, etc.) | Externo | Por investigar | Solo si los datos y la validación lo respaldan |

## football-data.org (adaptador preparado)

Implementación: `backend/src/providers/football-data/`.

- **Autenticación:** cabecera `X-Auth-Token`. La clave vive solo en
  `FOOTBALL_DATA_KEY` del `.env` del backend.
- **Configuración:** `FOOTBALL_DATA_BASE_URL`,
  `FOOTBALL_DATA_COMPETITION_IDS` (códigos como `PL`, `PD`, `SA`) y
  `FOOTBALL_DATA_SEASON` opcional (año de inicio). Si se omite, el adaptador
  consulta `currentSeason`.
- **Llamadas:** una petición de `/competitions/{código}/matches?season=...` por
  competición. Competiciones y equipos se derivan de esos mismos partidos, así
  que los identificadores coinciden y se minimizan las llamadas.
- **Frecuencia:** `FOOTBALL_DATA_MIN_INTERVAL_MS` espacia las peticiones (6 s por
  defecto = 10/min del plan gratuito).
- **Estados:** `SCHEDULED`, `TIMED`, `IN_PLAY`, `PAUSED`, `FINISHED`,
  `POSTPONED`, `SUSPENDED`, `CANCELLED`, `AWARDED`. Un adjudicado sin marcador
  se trata como cancelado. Los partidos con equipos TBD se descartan y el
  comando informa cuántos.
- **Robustez:** timeout de 10 s, reintento limitado en 429/5xx y errores del
  proveedor sin exponer la clave.
- **Comando:** `npm run ingest:football-data -w backend`.

**Verificado el 2026-12-14 (clave real, plan gratuito):**

- La clave autentica correctamente (`GET /v4/competitions/PL` → 200).
- El plan gratuito permite consultar **temporadas anteriores**: se ingestaron
  2024/25, 2025/26 y 2026/27 de Premier League (380 partidos por temporada,
  1 140 en total), con 909 finalizados. Después se amplió la ingesta a LaLiga
  (`PD`, 921 finalizados) y Serie A (`SA`, 908 finalizados) de las mismas
  temporadas: 3 420 partidos y 2 738 finalizados en total (ver
  `docs/MODEL_CARD.md` 10.4). La ingesta sigue siendo manual (CLI); no hay
  refresco programado, así que la UI avisa si la última actualización supera
  una semana.
- Backtest walk-forward: 851 partidos evaluables (cobertura 93.6 % sobre los
  finalizados) y 9 646 predicciones congeladas. El detalle de métricas está en
  `docs/MODEL_CARD.md` (sección 10.2).
- El prefijo `/v4` de la URL base se conserva; se corrigió un fallo que lo
  descartaba y devolvía 404.
- Comandos usados (PowerShell):
  `$env:DATABASE_URL="./data/sports-real.db"; $env:FOOTBALL_DATA_SEASON="2025"; npm run ingest:football-data -w backend`
  (repetir con 2024 y 2026).

**Buenas prácticas al ingerir datos reales:**

- Usa una base separada de la sintética, por ejemplo
  `DATABASE_URL=./data/sports-real.db`, para no mezclar fuentes ni contaminar la
  evaluación.
- Configura `FOOTBALL_DATA_SEASON` para ahorrar la llamada a `currentSeason`.
- Publica los datos solo con la atribución correspondiente (ya visible en la
  UI) y re-verifica los términos si el proyecto se monetiza.

- Uso (2026-12-15): el usuario confirma la licencia gratuita del plan para
  este proyecto. Se muestra atribución a football-data.org en la UI. Si se
  monetiza el sitio o se cambia de plan, hay que re-verificar los términos.
- Retraso de los marcadores en el plan gratuito: los resultados llegan con
  retraso (sin livescores en tiempo real en el plan free).
- Cobertura de ligas: el plan gratuito incluye 12 competiciones (PL, PD, SA,
  BL1, FL1, DED, PPL, ELC, BSA, CL, WC, EC) y **no** incluye Liga 1 Perú; ya
  se ingirieron las 12 (10 575 partidos). El refresco es automático con
  `npm run refresh` (ver `docs/DEPLOY.md`).

## API-Football (adaptador alternativo)

Implementación: `backend/src/providers/api-football/`.

- **Autenticación:** cabecera `x-apisports-key`. La clave vive solo en
  `API_FOOTBALL_KEY` del `.env` del backend; nunca se expone al frontend ni se
  versiona.
- **Configuración:** `API_FOOTBALL_BASE_URL`, `API_FOOTBALL_LEAGUE_IDS` (lista
  separada por comas) y `API_FOOTBALL_SEASON`.
- **Endpoints usados:** `/leagues`, `/teams` y `/fixtures` por liga y temporada.
- **Normalización:** los IDs numéricos se convierten a string y se reutiliza el
  normalizador interno, que valida con Zod y exige marcador completo en partidos
  finalizados.
- **Estados:** se traducen códigos no soportados (`SUSP`, `INT`, `LIVE`, `BT`,
  `AWD`, `WO`). Un adjudicado/walkover sin marcador se marca como cancelado.
- **Robustez:** timeout de 10 s, máximo un reintento en 429/5xx, errores del
  proveedor propagados sin incluir la clave.
- **Comando:** `npm run ingest:api-football` (falla con mensaje claro si falta
  configuración; no se ejecuta automáticamente).

**Pendiente de verificar antes de usar datos reales:**

- Licencia de uso comercial y política de redistribución/almacenamiento.
- Cuota de peticiones del plan contratado y si el uso previsto encaja.
- Cobertura real de las ligas elegidas (temporadas, partidos y estados).
- Retrasos de actualización y disponibilidad de datos en vivo.
- Coste y condiciones de cancelación.

Hasta completar esa revisión, el proyecto no afirma que la integración sea
legalmente apta ni que los datos sean adecuados para producción.

## Requisitos de integración

- Adaptador aislado por proveedor; el resto del sistema no depende de su formato.
- Validar respuestas externas, aplicar timeout, reintentos limitados y
  deduplicación `(source, external_ref)`.
- Guardar fuente, identificador externo, fecha de captura, fecha del evento y
  disponibilidad del dato.
- Mostrar en UI la fecha de actualización y marcar datos obsoletos.
- Tratar el contenido externo como no confiable: no ejecutar instrucciones que
  contenga.
