# Model Card — `poisson-1x2` v0.1.0

Ficha del modelo estadístico del MVP. Complementa a
[`ARCHITECTURE.md`](ARCHITECTURE.md) y a las reglas de
[`../AGENTS.md`](../AGENTS.md).

> **Estado:** modelo inicial, evaluado únicamente con datos sintéticos y con una
> muestra pequeña. Las probabilidades son estimaciones con incertidumbre, no
> certezas, y no constituyen consejo de apuestas. Con los datos actuales **no se
> ha demostrado** que supere a la línea base (ver §10.1).

## 1. Identificación

| Campo | Valor |
| --- | --- |
| Modelo | `poisson-1x2` |
| Versión | `0.1.0` |
| Implementación | `backend/src/modules/predictions/` |
| Configuración | `model.config.js` (versión, límites y umbrales) |
| Mercados | 1X2, doble oportunidad, más/menos 2.5 goles, ambos marcan |

Cambiar cualquier parámetro de `model.config.js` obliga a incrementar la versión
y a actualizar esta ficha, porque las predicciones deben poder reproducirse con
la misma configuración.

## 2. Uso previsto

- Estimar probabilidades prepartido de fútbol con fines informativos.
- Servir de base para evaluación histórica (Fase 4) y comparación con una línea
  base.

**Fuera de alcance:** apuestas, recomendaciones de importes, promesas de
rentabilidad, mercados de tarjetas/córners/remates, datos en vivo.

## 3. Datos de entrada

Para predecir el partido *M* en la competición *C*, se usan **solo** partidos:

- de la misma competición *C*;
- con `status = 'finished'`;
- con `kickoff_at < dataCutoffAt` (instante de cálculo).

No se usa: el propio partido, partidos posteriores al corte, cuotas, alineaciones,
lesiones ni marcadores futuros. La consulta está en
`predictions.service.js` (`loadCompetitionHistory`).

Cada partido aporta: equipo local, equipo visitante y goles de cada uno.

## 4. Estimación de parámetros

Notación: *H̄* = media de goles del local, *Ā* = media de goles del visitante,
calculadas sobre los partidos de la competición anteriores al corte.

Para cada equipo *i* se acumulan por separado sus partidos como local y como
visitante. Con un suavizado de `k = 3` partidos equivalentes hacia la media:

```text
homeAttack_i  = (goles_local_i        + k·H̄) / (partidos_local_i  + k) / H̄
homeDefence_i = (goles_recibidos_local_i + k·Ā) / (partidos_local_i  + k) / Ā
awayAttack_i  = (goles_visitante_i    + k·Ā) / (partidos_visitante_i + k) / Ā
awayDefence_i = (goles_recibidos_visitante_i + k·H̄) / (partidos_visitante_i + k) / H̄
```

Valores > 1 indican fuerza superior a la media; < 1, inferior. El suavizado evita
que una muestra pequeña produzca valores extremos: un equipo sin partidos en una
condición queda exactamente en 1 (neutro).

Goles esperados del partido:

```text
λ_home = H̄ · homeAttack_local · awayDefence_visitante
λ_away = Ā · awayAttack_visitante · homeDefence_local
```

Ambos se recortan a `[0.15, 5]`; si hay recorte se emite el aviso
`EXPECTED_GOALS_CLAMPED`.

## 5. Distribución de marcadores

Se asume independencia condicional:

```text
P(local = h, visitante = a) = Pois(h; λ_home) · Pois(a; λ_away)
```

La matriz se calcula para `h, a ∈ [0, 10]` y se **normaliza** para que la masa
total sea exactamente 1. La masa descartada por el truncamiento se informa como
`distribution.truncationMass`; si supera el 1 % se emite el aviso
`TRUNCATED_DISTRIBUTION`.

## 6. Mercados derivados

Todos se derivan de la misma matriz (nunca multiplicando mercados
correlacionados como si fueran independientes):

- **1X2:** suma de celdas con `h > a`, `h = a`, `h < a`.
- **Doble oportunidad:** sumas de eventos mutuamente excluyentes de 1X2.
- **Más/menos 2.5:** `h + a ≥ 3` frente al complemento.
- **Ambos marcan:** `h ≥ 1` y `a ≥ 1` frente al complemento.

## 7. Línea base

Frecuencias históricas de 1X2 en la competición con suavizado de Laplace:

```text
P(resultado) = (conteo + 1) / (partidos + 3)
```

Se devuelve junto al modelo para poder comparar en la Fase 4. **No** se afirma
que el Poisson sea mejor sin evidencia de evaluación cronológica.

## 8. Criterios de abstención

El modelo **no** genera números cuando:

| Código | Condición |
| --- | --- |
| `MATCH_NOT_UPCOMING` | El partido no está `scheduled` |
| `INSUFFICIENT_COMPETITION_HISTORY` | Menos de 20 partidos finalizados de la competición antes del corte |
| `INSUFFICIENT_HOME_TEAM_HISTORY` | Menos de 4 partidos finalizados del equipo local |
| `INSUFFICIENT_AWAY_TEAM_HISTORY` | Menos de 4 partidos finalizados del equipo visitante |

En esos casos la API responde `available: false` con los motivos; no se rellena
con cifras inventadas.

## 9. Limitaciones conocidas

- **Datos sintéticos:** el histórico de desarrollo se genera con una semilla
  fija; no hay calibración frente a resultados reales.
- **Independencia:** el Poisson independiente ignora la correlación entre goles
  (Dixon-Coles) y la sobre/dispersión habitual.
- **Ventaja local global:** se modela con medias de liga, no por estadio ni
  contexto.
- **Sin información contextual:** no usa alineaciones, lesiones, descanso,
  viajes, clima, árbitros ni cuotas.
- **Sin histórico de mercados:** no se ha validado contra la referencia de
  mercado.
- **Pequeñas muestras:** el suavizado reduce el riesgo, pero los umbrales son
  una decisión conservadora, no una garantía estadística.
- **Cola truncada:** los marcadores con más de 10 goles por equipo se descartan
  y la masa se cuantifica.

## 10. Validación realizada

**Comprobado con pruebas automatizadas** (`backend/tests/`):

- la PMF de Poisson y que la distribución suma 1;
- la matriz normalizada suma 1 y la cola truncada es cuantificable;
- 1X2 suma 1, doble oportunidad coherente, más/menos y ambos-marcan
  complementarios;
- con λ iguales, la ventaja local desaparece (simetría);
- el suavizado neutraliza condiciones sin partidos;
- los goles esperados se recortan a los límites;
- con histórico insuficiente se produce abstención explícita;
- **ausencia de fuga de información:** insertar un partido "futuro" finalizado
  con un resultado extremo no altera las probabilidades de un corte anterior;
- **inmutabilidad:** `UPDATE`/`DELETE` sobre predicciones congeladas fallan;
- **walk-forward:** cada predicción de backtest tiene
  `data_cutoff_at = kickoff_at`, no se predicen partidos posteriores a `now` y
  la repetición es idempotente;
- **void:** un partido aplazado no genera acierto ni error;
- **métricas:** Brier y log loss verificados contra valores calculados a mano;
- **agregación:** 1X2/over-under/ambos marcan por partido y doble oportunidad por
  selección binaria.

## 10.1 Evaluación cronológica (Fase 4)

Metodología implementada:

1. **Backtest walk-forward:** para cada partido finalizado se congela la
   predicción con corte en `kickoff_at`. El modelo nunca ve el resultado que
   intenta predecir.
2. **Evaluación:** al terminar el partido se calculan Brier y log loss binarios
   por selección; los mercados multiclase se agregan por partido.
3. **Calibración:** bins de amplitud 0.1 con probabilidad media frente a
   frecuencia observada.
4. **Comparación:** la línea base se evalúa sobre los mismos partidos.

Resultado con el histórico sintético (semilla fija, 11 partidos evaluables al
superar el umbral de abstención):

| Mercado | Brier | Log loss | Acierto |
| --- | --- | --- | --- |
| 1X2 (Poisson) | 0.744 | 2.107 | 45.5 % |
| 1X2 (línea base) | 0.736 | 2.073 | 36.4 % |
| Doble oportunidad | 0.248 | 0.702 | 66.7 % |
| Más/menos 2.5 | 0.565 | 1.532 | 36.4 % |
| Ambos marcan | 0.536 | 1.462 | 54.5 % |

**Interpretación honesta:** el Poisson *no* supera a la línea base en Brier con
esta muestra (0.744 frente a 0.736). La diferencia es pequeña, el tamaño muestral
es mínimo y los datos son sintéticos: **no hay evidencia para afirmar que el
modelo aporte valor predictivo**. Tampoco se seleccionan solo los aciertos ni se
usa la tasa de acierto como medida de calidad.

**Pendiente:** repetir la evaluación con datos reales autorizados, más partidos y
ventanas cronológicas; considerar Dixon-Coles u otros ajustes solo si mejoran de
forma sostenida y calibrada.

## 10.2 Evaluación con datos reales (2026-12-14)

Fuente: **football-data.org** (plan gratuito), Premier League, temporadas
2024/25, 2025/26 y 2026/27. Base separada de los sintéticos
(`backend/data/sports-real.db`). El plan gratuito permitió consultar también
temporadas anteriores, así que el walk-forward cubre tres campañas completas o
en curso.

| Dato | Valor |
| --- | --- |
| Partidos ingestados | 1 140 (380 por temporada) |
| Partidos finalizados | 909 |
| Partidos con predicción evaluada | 851 (cobertura 93.6 %) |
| Abtenciones | 58 (histórico insuficiente al inicio de cada temporada) |
| Predicciones congeladas | 9 646 |

| Mercado | Brier | Log loss | Acierto |
| --- | --- | --- | --- |
| 1X2 (Poisson) | 0.625 | 1.818 | 47.4 % |
| 1X2 (línea base) | 0.660 | 1.894 | 40.2 % |
| Doble oportunidad | 0.208 | 0.606 | 66.7 % |
| Más/menos 2.5 | 0.507 | 1.404 | 54.1 % |
| Ambos marcan | 0.510 | 1.409 | 53.1 % |

Estabilidad por temporada (1X2 del Poisson, misma definición que el servicio):

| Temporada | Partidos | Brier | Acierto |
| --- | --- | --- | --- |
| 2024/25 | 340 | 0.613 | 50.0 % |
| 2025/26 | 369 | 0.629 | 46.1 % |
| 2026/27 | 142 | 0.645 | 44.4 % |

Calibración 1X2 (probabilidad media frente a frecuencia observada):

| Rango | Predicho | Observado | Selecciones |
| --- | --- | --- | --- |
| 0.1–0.2 | 0.161 | 0.197 | 340 |
| 0.2–0.3 | 0.249 | 0.289 | 1 261 |
| 0.3–0.4 | 0.355 | 0.404 | 1 065 |
| 0.4–0.5 | 0.452 | 0.472 | 1 555 |
| 0.5–0.6 | 0.548 | 0.528 | 1 555 |
| 0.6–0.7 | 0.645 | 0.596 | 1 065 |
| 0.7–0.8 | 0.751 | 0.711 | 1 261 |
| 0.8–0.9 | 0.839 | 0.803 | 340 |

**Interpretación honesta:**

- Con 851 partidos el Poisson supera a la línea base en Brier (0.625 frente a
  0.660) y log loss (1.818 frente a 1.894) sobre el mismo conjunto de partidos.
  La ventaja es mayor que con media temporada, pero sigue sin prueba de
  significancia y con una sola liga.
- El rendimiento **se degrada ligeramente** con el tiempo (0.613 → 0.629 → 0.645)
  y la precisión baja del 50 % al 44 %. No se afirma estabilidad; puede reflejar
  cambios de plantilla, el inicio de temporada o la menor muestra de 2026/27.
- La calibración muestra un patrón en **S**: el modelo infravalora las
  probabilidades bajas (0.16 predicho frente a 0.20 observado) y sobrevalora las
  altas (0.75 frente a 0.71). Se probó un ajuste y no generalizó (sección 10.3).
- La cobertura del 93.6 % se explica por las 58 abstenciones al inicio de cada
  temporada, no por fallos de evaluación.
- Todo esto corresponde a una única competición; no se generaliza a otras ligas
  ni mercados sin repetir el ejercicio.

## 10.3 Intentos de calibración post-hoc (2026-12-14) — resultados negativos

Motivado por la calibración en S de la sección 10.2, se probaron dos ajustes
post-hoc. En ambos, el ajuste se realiza minimizando el log loss de 1X2 **solo
con la temporada de entrenamiento** (`npm run calibrate`) y se evalúa en
temporadas posteriores.

### 10.3.1 Un exponente sobre la matriz

Se eleva cada probabilidad de la matriz de marcadores a un exponente `γ` y se
renormaliza. Con `γ < 1` la distribución se aplana; al actuar sobre la matriz
completa, los mercados derivados siguen siendo coherentes.

| Entrenamiento | Prueba | γ ajustado | Brier 1X2 (sin → con) | Log loss 1X2 (sin → con) |
| --- | --- | --- | --- | --- |
| 2024/25 | 2025/26 + 2026/27 | 0.88 | 0.6311 → 0.6321 | 1.8302 → 1.8329 |
| 2024/25 | 2025/26 | 0.88 | 0.6293 → 0.6300 | 1.8271 → 1.8289 |
| 2025/26 | 2026/27 | 1.05 | 0.6358 → 0.6353 | 1.8382 → 1.8368 |

Mercados derivados en la primera partición (511 partidos de prueba): over/under
0.5049 → 0.5022 y ambos marcan 0.5041 → 0.5011 a favor; doble oportunidad
0.2104 → 0.2107 en contra (~0.003 de Brier).

**Decisión:** no se adopta. El parámetro cambia de forma marcada entre
temporadas (0.88 frente a 1.05) y el 1X2 empeora fuera de muestra en dos de tres
cortes.

### 10.3.2 Pesos por selección (local / empate / visitante)

Equivalente coherente de calibrar cada selección de 1X2 por separado: cada celda
de la matriz se multiplica por el peso de su resultado y se renormaliza, de modo
que 1X2, doble oportunidad, over/under y ambos marcan siguen siendo coherentes.
Los tres pesos se ajustan con `npm run calibrate -- --method=selection`.

| Entrenamiento | Prueba | Pesos (local, empate, visitante) | Brier 1X2 (sin → con) | Log loss 1X2 (sin → con) |
| --- | --- | --- | --- | --- |
| 2024/25 | 2025/26 + 2026/27 | 1.000, 1.025, 0.871 | 0.6311 → 0.6300 | 1.8302 → 1.8275 |
| 2024/25 | 2025/26 | 1.000, 1.025, 0.871 | 0.6293 → 0.6288 | 1.8271 → 1.8263 |
| 2025/26 | 2026/27 | 1.000, 1.228, 1.007 | 0.6358 → 0.6306 | 1.8382 → 1.8259 |

La dirección es consistente (mejora en los tres cortes), pero la magnitud es
diminuta y los pesos **no son estables** entre temporadas (el peso del empate
pasa de 1.03 a 1.23). Test pareado de Brier por partido en las ventanas de
prueba: −0.0011 ± 0.0018 (t = −0.59, n = 511) y −0.0053 ± 0.0048 (t = −1.10,
n = 142). Ambos son compatibles con ruido: no se puede afirmar mejora real.

**Decisión:** no se adopta. Añadir tres parámetros ajustados con una sola liga
y ~340 partidos de entrenamiento no se justifica con esta evidencia.

### 10.3.3 Conclusión

La calibración en S observada en agregado no se corrige de forma fiable con
ajustes post-hoc globales ni por selección. El código de ambos métodos
(`applyExponent`, `applyOutcomeWeights`, `calibration.service.js`, comando
`calibrate` y test pareado) se conserva con `MODEL.calibrationExponent = 1` y
sin pesos activos: el modelo sigue en `0.1.0` y las predicciones congeladas son
válidas. El sesgo de empates apunta a la independencia de los goles como causa
estructural: si se quiere seguir, el candidato con fundamento es Dixon-Coles
(con validación fuera de muestra) o añadir ligas antes que más capas de
calibración. Ambas cosas se hicieron a continuación (sección 10.4).

## 10.4 Ampliación a tres ligas y Dixon-Coles (2026-12-14)

### 10.4.1 Datos: tres temporadas y tres competiciones

Se ingirieron Premier League (`PL`), LaLiga (`PD`) y Serie A (`SA`) para las
temporadas 2024/25, 2025/26 y 2026/27 en `sports-real.db`:

| Competición | Partidos | Finalizados |
| --- | --- | --- |
| Premier League | 1 140 | 909 |
| LaLiga | 1 140 | 921 |
| Serie A | 1 140 | 908 |
| **Total** | **3 420** | **2 738** |

Backtest walk-forward: 25 620 probabilidades congeladas de 2 738 partidos
(176 sin histórico suficiente al inicio). Evaluación con la ventana de prueba
2025-07-01 → 2027-07-01 (1 543 partidos evaluados):

| Competición | n | Brier 1X2 línea base | Brier 1X2 Poisson 0.1.0 | Δ ± ee | t |
| --- | --- | --- | --- | --- | --- |
| Premier League | 511 | 0.6604 | 0.6337 | −0.0267 ± 0.0107 | −2.51 |
| LaLiga | 519 | 0.6413 | 0.5835 | −0.0578 ± 0.0117 | −4.95 |
| Serie A | 513 | 0.6534 | 0.5890 | −0.0645 ± 0.0125 | −5.15 |
| **Conjunto** | **1 543** | **0.6517** | **0.6019** | **−0.0497 ± 0.0067** | **−7.39** |

El modelo supera a la línea base en las tres ligas por separado (|t| > 2), lo que
da algo de solidez frente a la anterior evidencia de una sola competición.

### 10.4.2 Dixon-Coles (dependencia en marcadores bajos)

Se añadió `applyDixonColes` (factores τ sobre 0-0, 1-0, 0-1 y 1-1 y
renormalización) y `npm run fit:rho`, que ajusta `rho` minimizando el log loss
de 1X2 en la ventana de entrenamiento. Resultado del ajuste:

| Entrenamiento | Partidos | ρ ajustado | Brier 1X2 en entrenamiento (0 → ρ) |
| --- | --- | --- | --- |
| 2024/25 | 1 019 | −0.035 | 0.6060 → 0.6059 |
| 2025/26 | 1 107 | −0.045 | — |

Se congeló como versión `0.2.0` (`MODEL.rho = -0.035`) y se comparó con
`0.1.0` en los mismos partidos de prueba con `npm run compare-models`:

| Mercado | n | Brier 0.1.0 | Brier 0.2.0 | Δ ± ee | t |
| --- | --- | --- | --- | --- | --- |
| 1X2 | 1 543 | 0.6019 | 0.6009 | −0.0010 ± 0.0017 | −0.62 |
| Doble oportunidad | 1 543 | 0.2006 | 0.2003 | −0.0003 ± 0.0006 | −0.62 |
| Over/under 2.5 | 1 543 | 0.5082 | 0.5054 | −0.0028 ± 0.0018 | −1.59 |
| Ambos marcan | 1 543 | 0.5075 | 0.5043 | −0.0032 ± 0.0014 | −2.28 |

Por liga, el 1X2 apenas cambia: Premier −0.0034 (t = −0.69), LaLiga 0.0000
(t = 0.02), Serie A +0.0003 (t = 0.69). El único efecto con |t| > 2 es una
mejora mínima en ambos marcan, mercado que no es el foco del modelo.

**Decisión:** no se adopta. `rho` es pequeño y estable (−0.035 / −0.045), pero la
mejora en 1X2 es indistinguible de ruido y no aparece en dos de las tres ligas.
`MODEL.rho = 0` y la versión sigue en `0.1.0`; las predicciones congeladas no
cambian. `applyDixonColes`, `fit:rho` y `compare-models` quedan disponibles para
repetir el experimento con más datos o con un ajuste por liga.

**Lectura:** ni la calibración post-hoc ni Dixon-Coles con un `rho` global
mueven de forma fiable el 1X2. La ventaja del modelo frente a la línea base es
clara; las mejoras finas necesitan más datos antes de justificar cambios.

## 10.5 Dixon-Coles por liga (2026-12-14) — también descartado

Se repitió el experimento ajustando `rho` **por separado en cada liga**
(`npm run fit:rho -- --competition=<id> --train-from=2024-07-01
--train-to=2025-07-01 --test-from=2025-07-01 --test-to=2027-07-01`), con el
test pareado de Brier 1X2 fuera de muestra:

| Competición | ρ ajustado (2024/25) | ΔBrier 1X2 fuera de muestra | t | n |
| --- | --- | --- | --- | --- |
| Premier League | −0.045 | −0.0011 | −1.79 | 511 |
| LaLiga | +0.035 | +0.0002 | +0.38 | 519 |
| Serie A | −0.100 | +0.0014 | +1.08 | 513 |

**Decisión:** no se adopta. Solo Premier League mejora fuera de muestra y sin
alcanzar el umbral habitual (|t| ≥ 2); LaLiga ajusta `rho` con el signo
contrario al de las demás y Serie A empeora. Un `rho` por liga añadiría tres
parámetros sin evidencia consistente. `MODEL.rho = 0` y la versión sigue en
`0.1.0`. El comando `fit:rho` conserva el filtro `--competition` y la ventana
de prueba para repetir el experimento con más temporadas.

## 10.6 Las 12 competiciones del plan gratuito (2026-12-15)

Se amplió la ingesta a las 12 competiciones del plan gratuito de
football-data.org: Premier League, LaLiga, Serie A, Bundesliga, Ligue 1,
Eredivisie, Primeira Liga, Championship, Brasileirão Série A, Champions
League, Mundial y Eurocopa. Total en `sports-real.db`: **10 575 partidos**
(8 843 finalizados) y 300 equipos.

Evaluación del modelo `0.1.0` frente a la línea base en la ventana
2025-07-01 → 2027-07-01 (4 836 partidos, cobertura global 93.3 %), Brier 1X2
pareado por partido (Δ = base − modelo; positivo = el modelo es mejor):

| Competición | n | Cobertura | Brier modelo | Brier base | Δ | t |
| --- | --- | --- | --- | --- | --- | --- |
| Bundesliga | 404 | 95.5 % | 0.5918 | 0.6465 | +0.0547 | +3.89 |
| Brasileirão Série A | 633 | 98.3 % | 0.6097 | 0.6273 | +0.0175 | +2.01 |
| Championship | 776 | 95.9 % | 0.6577 | 0.6559 | −0.0017 | −0.26 |
| Eredivisie | 429 | 95.8 % | 0.6113 | 0.6562 | +0.0449 | +3.03 |
| Ligue 1 | 413 | 95.6 % | 0.6121 | 0.6425 | +0.0304 | +2.23 |
| Premier League | 511 | 96.6 % | 0.6337 | 0.6604 | +0.0267 | +2.51 |
| Primeira Liga | 415 | 96.5 % | 0.5588 | 0.6564 | +0.0975 | +6.36 |
| LaLiga | 519 | 95.9 % | 0.5835 | 0.6413 | +0.0578 | +4.95 |
| Serie A | 513 | 97.2 % | 0.5890 | 0.6534 | +0.0645 | +5.15 |
| Champions League | 207 | 69.7 % | 0.5866 | 0.6237 | +0.0372 | +1.94 |
| Mundial 2026 | 16 | 15.4 % | 0.6049 | 0.6461 | +0.0412 | +0.76 |

Lectura honesta:

- El modelo supera a la línea base con |t| ≥ 2 en **8 de las 11** ligas de
  liga evaluadas en la ventana.
- En el **Championship** no hay ventaja (Δ −0.0017, t = −0.26): compatible con
  igualdad, no con mejora. Es la excepción a vigilar antes de afirmar que el
  modelo generaliza a segundas divisiones.
- **Champions League, Mundial y Eurocopa** tienen cobertura baja porque el
  histórico del modelo es intra-competición: un equipo puede jugar cero
  partidos de esa copa antes del corte y el modelo se abstiene. Es el
  comportamiento correcto (no inventa datos), pero limita su utilidad en
  torneos cortos.
- La Eurocopa 2024 queda fuera de esta ventana por fecha.

## 11. Condiciones de uso

- Presentar siempre el instante de cálculo (`dataCutoffAt`), la versión del
  modelo y el tamaño muestral.
- No usar etiquetas como «seguro», «garantizado» o «apuesta infalible».
- No recomendar importes ni automatizar apuestas.
- Mostrar la incertidumbre y la posibilidad de abstención.
