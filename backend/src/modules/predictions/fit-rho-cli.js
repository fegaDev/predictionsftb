import { closeDatabase, getDatabase } from '../../database/index.js';
import { findMatchById } from '../matches/matches.repository.js';
import { pairedBrierTest } from './calibration.service.js';
import { evaluateRho, fitRho } from './dixon-coles.service.js';
import { MODEL } from './model.config.js';
import { applyDixonColes } from './poisson.js';
import { getMatchPredictions } from './predictions.service.js';

/**
 * Ajusta el parámetro rho de Dixon-Coles por máxima verosimilitud (log loss de
 * 1X2) sobre una ventana temporal y muestra el resultado. Con `--test-from` y
 * `--test-to` evalúa también fuera de muestra con test pareado por partido.
 *
 * Uso:
 *   node src/modules/predictions/fit-rho-cli.js \
 *     --train-from=2024-07-01 --train-to=2025-07-01 \
 *     --test-from=2025-07-01 --test-to=2027-07-01 \
 *     [--competition=<id de competición en la base activa>]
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
  'test-from': null,
  'test-to': null,
  competition: null,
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
const hasTest = Boolean(args['test-from'] || args['test-to']);

if (hasTest && (!args['test-from'] || !args['test-to'])) {
  console.error('Indica --test-from y --test-to juntos, o ninguno.');
  process.exit(1);
}

const testFrom = hasTest ? toIso(args['test-from'], 'test-from') : null;
const testTo = hasTest ? toIso(args['test-to'], 'test-to') : null;

if (hasTest && testFrom < trainTo) {
  console.error(
    'La ventana de prueba empieza antes de que termine el entrenamiento: se solapan y habría fuga de datos.',
  );
  process.exit(1);
}

const competitionId = args.competition ? Number(args.competition) : null;
if (args.competition && (!Number.isInteger(competitionId) || competitionId <= 0)) {
  console.error(`--competition debe ser un entero positivo; recibido "${args.competition}".`);
  process.exit(1);
}

const db = getDatabase();

function loadSamples(fromIso, toIsoValue) {
  const conditions = [
    "status = 'finished'",
    'home_goals IS NOT NULL',
    'away_goals IS NOT NULL',
    'kickoff_at >= @fromIso',
    'kickoff_at < @toIso',
  ];
  const params = { fromIso, toIso: toIsoValue };
  if (competitionId) {
    conditions.push('competition_id = @competitionId');
    params.competitionId = competitionId;
  }

  const rows = db
    .prepare(
      `SELECT id FROM matches
       WHERE ${conditions.join(' AND ')}
       ORDER BY kickoff_at ASC, id ASC`,
    )
    .all(params);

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
  return samples;
}

const format = (value) => (value === null || value === undefined ? '-' : value.toFixed(4));
const printMarket = (label, metrics) =>
  console.log(
    `  ${label.padEnd(20)} brier=${format(metrics.brier)} logloss=${format(metrics.logLoss)} acierto=${(metrics.accuracy * 100).toFixed(1)}% (n=${metrics.matches})`,
  );

const train = loadSamples(trainFrom, trainTo);

if (train.length === 0) {
  console.error('No hay partidos finalizados suficientes en la ventana de entrenamiento.');
  closeDatabase();
  process.exit(1);
}

const fitted = fitRho(train);
const trainBase = evaluateRho(train, 0);
const trainFitted = evaluateRho(train, fitted.rho);

console.log(
  `Entrenamiento: ${args['train-from']} → ${args['train-to']} (${train.length} partidos)` +
    (competitionId ? ` · competición=${competitionId}` : ''),
);
console.log(`rho actual del modelo (global): ${MODEL.rho}`);
console.log(`rho ajustado: ${fitted.rho}`);
console.log('');
console.log('1X2 en entrenamiento (dentro de muestra, orientativo):');
printMarket('rho = 0', trainBase.match_result);
printMarket(`rho = ${fitted.rho}`, trainFitted.match_result);

if (hasTest) {
  const test = loadSamples(testFrom, testTo);

  if (test.length === 0) {
    console.error('No hay partidos finalizados suficientes en la ventana de prueba.');
    closeDatabase();
    process.exit(1);
  }

  const testBase = evaluateRho(test, 0);
  const testFitted = evaluateRho(test, fitted.rho);
  const paired = pairedBrierTest(
    test,
    (sample) => sample.matrix,
    (sample) =>
      applyDixonColes(sample.matrix, {
        lambdaHome: sample.lambdaHome,
        lambdaAway: sample.lambdaAway,
        rho: fitted.rho,
      }),
  );

  console.log('');
  console.log(
    `PRUEBA fuera de muestra: ${args['test-from']} → ${args['test-to']} (${test.length} partidos)`,
  );
  for (const market of ['match_result', 'double_chance', 'over_under_2_5', 'both_teams_score']) {
    printMarket(`${market} rho = 0`, testBase[market]);
    printMarket(`${market} rho = ${fitted.rho}`, testFitted[market]);
  }

  if (paired.meanDiff !== null) {
    console.log('');
    console.log(
      `Diferencia de Brier 1X2 pareada (rho - sin rho): ${paired.meanDiff.toFixed(5)} ± ${paired.se.toFixed(5)} (ee), t=${paired.t === null ? '-' : paired.t.toFixed(2)}, n=${paired.n}`,
    );
    console.log('|t| < 2 es compatible con ruido: no adoptar solo por una media menor.');
  }
} else {
  console.log('');
  console.log('Para evaluarlo fuera de muestra añade --test-from/--test-to, o congela una');
  console.log('versión con MODEL.rho y compara con npm run compare-models.');
}

closeDatabase();
