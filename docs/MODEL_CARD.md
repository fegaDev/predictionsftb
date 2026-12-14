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

## 10.3 Intento de calibración post-hoc (2026-12-14) — resultado negativo

Motivado por la calibración en S de la sección 10.2, se probó un ajuste de un
solo parámetro: elevar cada probabilidad de la matriz de marcadores a un
exponente `γ` y renormalizar. Con `γ < 1` la distribución se aplana; al actuar
sobre la matriz completa, todos los mercados derivados siguen siendo coherentes.

`γ` se ajusta minimizando el log loss de 1X2 **solo en la temporada de
entrenamiento** (`npm run calibrate`) y se evalúa en temporadas posteriores:

| Entrenamiento | Prueba | γ ajustado | Brier 1X2 (sin → con) | Log loss 1X2 (sin → con) |
| --- | --- | --- | --- | --- |
| 2024/25 | 2025/26 + 2026/27 | 0.88 | 0.6311 → 0.6321 | 1.8302 → 1.8329 |
| 2024/25 | 2025/26 | 0.88 | 0.6293 → 0.6300 | 1.8271 → 1.8289 |
| 2025/26 | 2026/27 | 1.05 | 0.6358 → 0.6353 | 1.8382 → 1.8368 |

Mercados derivados en la primera partición (511 partidos de prueba): over/under
0.5049 → 0.5022 y ambos marcan 0.5041 → 0.5011 a favor de calibrar; doble
oportunidad 0.2104 → 0.2107 en contra. Son cambios de ~0.003 en Brier.

**Decisión:** no se adopta. El parámetro cambia de forma marcada entre
temporadas (0.88 frente a 1.05), el 1X2 empeora fuera de muestra en dos de tres
cortes y las mejoras en otros mercados son demasiado pequeñas e inconsistentes
para justificar una versión nueva del modelo. La calibración en S observada en
agregado parece deberse a la mezcla de selecciones y temporadas más que a un
sesgo estable corregible con un parámetro global.

El código del ajuste (`applyExponent`, `calibration.service.js` y el comando
`calibrate`) se conserva con `MODEL.calibrationExponent = 1`, es decir,
desactivado. Queda disponible para repetir el experimento cuando haya más ligas
o temporadas. **Siguiente hipótesis, si se quiere insistir:** calibrar por
separado favorito/empate/visitante (más parámetros) o revisar el modelo de
goles antes que añadir capas de calibración.

## 11. Condiciones de uso

- Presentar siempre el instante de cálculo (`dataCutoffAt`), la versión del
  modelo y el tamaño muestral.
- No usar etiquetas como «seguro», «garantizado» o «apuesta infalible».
- No recomendar importes ni automatizar apuestas.
- Mostrar la incertidumbre y la posibilidad de abstención.
