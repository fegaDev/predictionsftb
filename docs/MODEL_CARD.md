# Model Card — `poisson-1x2` v0.1.0

Ficha del modelo estadístico del MVP. Complementa a
[`ARCHITECTURE.md`](ARCHITECTURE.md) y a las reglas de
[`../AGENTS.md`](../AGENTS.md).

> **Estado:** modelo inicial, **no calibrado** y entrenado únicamente con datos
> sintéticos. Las probabilidades son estimaciones con incertidumbre, no
> certezas, y no constituyen consejo de apuestas.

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
  con un resultado extremo no altera las probabilidades de un corte anterior.

**No validado todavía (Fase 4):** calibración, Brier score, log loss, evaluación
walk-forward, comparación formal con la línea base. Hasta entonces no se afirma
que el modelo aporte valor predictivo.

## 11. Condiciones de uso

- Presentar siempre el instante de cálculo (`dataCutoffAt`), la versión del
  modelo y el tamaño muestral.
- No usar etiquetas como «seguro», «garantizado» o «apuesta infalible».
- No recomendar importes ni automatizar apuestas.
- Mostrar la incertidumbre y la posibilidad de abstención.
