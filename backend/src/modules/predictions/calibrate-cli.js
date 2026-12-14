import { closeDatabase, getDatabase } from '../../database/index.js';
import { findMatchById } from '../matches/matches.repository.js';
import {
  evaluateCalibration,
  evaluateOutcomeWeights,
  fitExponent,
  fitOutcomeWeights,
  pairedBrierTest,
} from './calibration.service.js';
import { applyExponent, applyOutcomeWeights } from './poisson.js';
import { MODEL } from './model.config.js';
import { getMatchPredictions } from './predictions.service.js';

/**
 * Ajusta el exponente de calibración en una ventana de entrenamiento y lo
 * evalúa fuera de muestra en una ventana posterior.
 *
 * Uso:
 *   node src/modules/predictions/calibrate-cli.js \
 *     --method=selection \
 *     --train-from 2024-07-01 --train-to 2025-07-01 \
 *     --test-from 2025-07-01 --test-to 2027-07-01
 *
 * `--method=exponent` (por defecto) prueba un único exponente sobre la matriz;
 * `--method=selection` ajusta pesos por resultado (local/empate/visitante).
 * La ventana de prueba debe empezar cuando termina el entrenamiento o después:
 * el comando aborta si se solapan, para no filtrar datos futuros.
 */

function parseArgs(argv) {
  const args = {
    method: 'exponent',
    'train-from': '2024-07-01',
    'train-to': '2025-07-01',
    'test-from': '2025-07-01',
    'test-to': '2027-07-01',
  };

  for (const raw of argv) {
    if (!raw.startsWith('--')) continue;
    const [key, value] = raw.slice(2).split('=');
    if (!(key in args) || !value) {
      throw new Error(`Argumento no reconocido: ${raw}. Usa --clave=valor.`);
    }
    args[key] = value;
  }

  return args;
}

const toIso = (value) => {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) {
    throw new Error(`Fecha inválida: "${value}"`);
  }
  return date.toISOString();
};

const args = parseArgs(process.argv.slice(2));
const trainFrom = toIso(args['train-from']);
const trainTo = toIso(args['train-to']);
const testFrom = toIso(args['test-from']);
const testTo = toIso(args['test-to']);

if (new Date(testFrom) < new Date(trainTo)) {
  console.error('La ventana de prueba debe empezar después de la de entrenamiento.');
  process.exit(1);
}

const db = getDatabase();

function loadSamples(fromIso, toIsoBound) {
  const rows = db
    .prepare(
      `SELECT id FROM matches
       WHERE status = 'finished'
         AND home_goals IS NOT NULL
         AND away_goals IS NOT NULL
         AND kickoff_at >= @fromIso
         AND kickoff_at < @toIso
       ORDER BY kickoff_at ASC, id ASC`,
    )
    .all({ fromIso, toIso: toIsoBound });

  const samples = [];
  for (const { id } of rows) {
    const match = findMatchById(db, id);
    const result = getMatchPredictions(db, match, {
      now: new Date(match.kickoff_at),
      requireScheduled: false,
      includeMatrix: true,
    });

    if (!result.available) continue;
    samples.push({
      matrix: result.rawScoreMatrix,
      homeGoals: match.home_goals,
      awayGoals: match.away_goals,
    });
  }

  return samples;
}

const format = (value) => (value === null ? '-' : value.toFixed(4));

function printMetrics(label, metrics, { baseline } = {}) {
  const market = metrics.match_result;
  console.log(
    `  ${label.padEnd(26)} partidos=${String(market.matches).padStart(3)} ` +
      `brier=${format(market.brier)} logloss=${format(market.logLoss)} ` +
      `acierto=${market.accuracy === null ? '-' : (market.accuracy * 100).toFixed(1) + '%'}` +
      (baseline ? `   (1X2)` : ''),
  );
  for (const [name, m] of Object.entries(metrics)) {
    if (name === 'match_result') continue;
    console.log(
      `  ${' '.repeat(26)} ${name.padEnd(17)} brier=${format(m.brier)} logloss=${format(m.logLoss)} acierto=${
        m.accuracy === null ? '-' : (m.accuracy * 100).toFixed(1) + '%'
      }`,
    );
  }
}

const train = loadSamples(trainFrom, trainTo);
const test = loadSamples(testFrom, testTo);

if (train.length === 0 || test.length === 0) {
  console.error(
    `Ventanas insuficientes: entrenamiento=${train.length}, prueba=${test.length}. ` +
      'Revisa las fechas y que los partidos estén finalizados.',
  );
  closeDatabase();
  process.exit(1);
}

console.log(
  `Entrenamiento: ${train.length} partidos (${args['train-from']} → ${args['train-to']})`,
);
console.log(`Prueba:        ${test.length} partidos (${args['test-from']} → ${args['test-to']})`);
console.log(`Exponente actual del modelo: ${MODEL.calibrationExponent}`);
console.log('');

let evaluate;
let label;
let transform;

if (!['exponent', 'selection'].includes(args.method)) {
  console.error(`Método desconocido: "${args.method}". Usa exponent o selection.`);
  closeDatabase();
  process.exit(1);
}

if (args.method === 'selection') {
  const fitted = fitOutcomeWeights(train);
  const weights = fitted.weights;
  console.log(
    `Pesos ajustados (solo entrenamiento): local=${weights.home.toFixed(3)} ` +
      `empate=${weights.draw.toFixed(3)} visitante=${weights.away.toFixed(3)}`,
  );
  console.log(`Log loss 1X2 en entrenamiento: ${format(fitted.logLoss)}`);
  evaluate = (samples) => evaluateOutcomeWeights(samples, weights);
  label =
    `calibrado (local=${weights.home.toFixed(2)} empate=${weights.draw.toFixed(2)} ` +
    `visitante=${weights.away.toFixed(2)})`;
  transform = (sample) => applyOutcomeWeights(sample.matrix, weights);
} else {
  const fitted = fitExponent(train);
  console.log(`Exponente ajustado (solo entrenamiento): ${fitted.exponent}`);
  console.log(`Log loss 1X2 en entrenamiento: ${format(fitted.logLoss)}`);
  evaluate = (samples) => evaluateCalibration(samples, fitted.exponent);
  label = `calibrado (${fitted.exponent})`;
  transform = (sample) => applyExponent(sample.matrix, fitted.exponent);
}
console.log('');

console.log('ENTRENAMIENTO (dentro de muestra, orientativo):');
printMetrics('sin calibrar', evaluateCalibration(train, 1));
printMetrics(label, evaluate(train));
console.log('');

console.log('PRUEBA (fuera de muestra, es lo que cuenta):');
printMetrics('sin calibrar', evaluateCalibration(test, 1));
printMetrics(label, evaluate(test));

const paired = pairedBrierTest(test, (sample) => sample.matrix, transform);
if (paired.meanDiff !== null) {
  console.log('');
  console.log(
    `Diferencia de Brier 1X2 pareada por partido (calibrado - sin calibrar): ` +
      `${paired.meanDiff.toFixed(5)} ± ${paired.se.toFixed(5)} (ee), t=${paired.t.toFixed(2)}, n=${paired.n}`,
  );
  console.log(
    '|t| < 2 es compatible con ruido: no se debe adoptar el ajuste solo por una mejora pequena.',
  );
}
console.log('');

console.log(
  'Si la mejora fuera de muestra es consistente, fija el ajuste en model.config.js,',
);
console.log('sube la version del modelo y repite backtest y evaluate. Si no, documenta el');
console.log('resultado negativo en MODEL_CARD y deja el modelo sin calibrar.');

closeDatabase();
