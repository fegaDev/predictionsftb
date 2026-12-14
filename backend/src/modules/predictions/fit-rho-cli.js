import { closeDatabase, getDatabase } from '../../database/index.js';
import { findMatchById } from '../matches/matches.repository.js';
import { evaluateRho, fitRho } from './dixon-coles.service.js';
import { MODEL } from './model.config.js';
import { getMatchPredictions } from './predictions.service.js';

/**
 * Ajusta el parámetro rho de Dixon-Coles por máxima verosimilitud (log loss de
 * 1X2) sobre una ventana temporal y muestra el resultado. La validación fuera
 * de muestra se hace después con el backtest y la comparación entre versiones.
 *
 * Uso:
 *   node src/modules/predictions/fit-rho-cli.js \
 *     --train-from=2024-07-01 --train-to=2025-07-01
 */

const toIso = (value, name) => {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) {
    throw new Error(`${name} inválida: "${value}"`);
  }
  return date.toISOString();
};

const args = {
  'train-from': '2024-07-01',
  'train-to': '2025-07-01',
};

for (const raw of process.argv.slice(2)) {
  if (!raw.startsWith('--')) continue;
  const [key, value] = raw.slice(2).split('=');
  if (!(key in args) || !value) {
    console.error(`Argumento no reconocido: ${raw}. Usa --clave=valor.`);
    process.exit(1);
  }
  args[key] = value;
}

const trainFrom = toIso(args['train-from'], 'train-from');
const trainTo = toIso(args['train-to'], 'train-to');

const db = getDatabase();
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
  .all({ fromIso: trainFrom, toIso: trainTo });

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
    lambdaHome: result.expectedGoals.home,
    lambdaAway: result.expectedGoals.away,
  });
}

if (samples.length === 0) {
  console.error('No hay partidos finalizados suficientes en la ventana indicada.');
  closeDatabase();
  process.exit(1);
}

const fitted = fitRho(samples);
const base = evaluateRho(samples, 0).match_result;
const calibrated = evaluateRho(samples, fitted.rho).match_result;

const format = (value) => (value === null ? '-' : value.toFixed(4));

console.log(`Ventana: ${args['train-from']} → ${args['train-to']} (${samples.length} partidos)`);
console.log(`rho actual del modelo: ${MODEL.rho}`);
console.log(`rho ajustado: ${fitted.rho}`);
console.log('');
console.log('1X2 en entrenamiento (dentro de muestra, orientativo):');
console.log(
  `  rho = 0      brier=${format(base.brier)} logloss=${format(base.logLoss)} acierto=${(base.accuracy * 100).toFixed(1)}%`,
);
console.log(
  `  rho = ${String(fitted.rho).padEnd(6)} brier=${format(calibrated.brier)} logloss=${format(calibrated.logLoss)} acierto=${(calibrated.accuracy * 100).toFixed(1)}%`,
);
console.log('');
console.log('Para evaluarlo fuera de muestra: fija MODEL.rho y sube MODEL.version, ejecuta');
console.log('backtest y evaluate, y compara versiones con npm run compare-models.');

closeDatabase();
