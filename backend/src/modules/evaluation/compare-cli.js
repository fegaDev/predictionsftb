import { closeDatabase, getDatabase } from '../../database/index.js';

/**
 * Compara dos versiones del modelo sobre los mismos partidos evaluados.
 *
 * Para cada mercado calcula el Brier medio de cada versión, la diferencia
 * pareada por partido, su error estándar y un t aproximado. Con |t| < 2 la
 * diferencia es compatible con ruido: no se debe adoptar un cambio por una
 * mejora pequeña.
 *
 * Uso:
 *   node src/modules/evaluation/compare-cli.js \
 *     --model-a=poisson-1x2@0.1.0 --model-b=poisson-1x2@0.2.0 \
 *     --from=2025-07-01 --to=2027-07-01 [--competition=PL]
 */

function parseArgs(argv) {
  const args = { 'model-a': null, 'model-b': null, from: null, to: null, competition: null };
  for (const raw of argv) {
    if (!raw.startsWith('--')) continue;
    const [key, value] = raw.slice(2).split('=');
    if (!(key in args) || !value) {
      throw new Error(`Argumento no reconocido: ${raw}. Usa --clave=valor.`);
    }
    args[key] = value;
  }
  if (!args['model-a'] || !args['model-b']) {
    throw new Error('Indica --model-a y --model-b como modelId@version');
  }
  return args;
}

const MULTICLASS_MARKETS = new Set(['match_result', 'over_under_2_5', 'both_teams_score']);
const MARKET_LABELS = {
  match_result: '1X2',
  double_chance: 'Doble oportunidad',
  over_under_2_5: 'Más/menos 2.5',
  both_teams_score: 'Ambos marcan',
};

function resolveVersion(db, spec) {
  const separator = spec.lastIndexOf('@');
  if (separator <= 0) {
    throw new Error(`Versión inválida "${spec}". Formato esperado: modelId@version`);
  }
  const modelId = spec.slice(0, separator);
  const version = spec.slice(separator + 1);
  const row = db
    .prepare('SELECT id, model_id, version FROM model_versions WHERE model_id = ? AND version = ?')
    .get(modelId, version);
  if (!row) {
    throw new Error(`No existe la versión ${modelId}@${version} en la base de datos`);
  }
  return row;
}

function loadMatchBrier(db, versionId, filters) {
  const conditions = ['p.model_version_id = @versionId', "e.status = 'evaluated'"];
  const params = { versionId, ...filters };

  if (filters.from) conditions.push('m.kickoff_at >= @from');
  if (filters.to) conditions.push('m.kickoff_at < @to');
  if (filters.competition) conditions.push('c.id = @competition');

  const rows = db
    .prepare(
      `SELECT p.match_id AS matchId, p.market AS market, e.brier AS brier
       FROM prediction_evaluations e
       JOIN predictions p ON p.id = e.prediction_id
       JOIN matches m ON m.id = p.match_id
       JOIN competitions c ON c.id = m.competition_id
       WHERE ${conditions.join(' AND ')}`,
    )
    .all(params);

  // Por partido y mercado: multiclase suma sus selecciones; doble oportunidad
  // usa la media para no triplicar el peso de cada partido.
  const grouped = new Map();
  for (const row of rows) {
    const key = `${row.matchId}|${row.market}`;
    const entry = grouped.get(key) ?? {
      matchId: row.matchId,
      market: row.market,
      sum: 0,
      count: 0,
    };
    entry.sum += row.brier;
    entry.count += 1;
    grouped.set(key, entry);
  }

  const byMarket = new Map();
  for (const entry of grouped.values()) {
    const value = MULTICLASS_MARKETS.has(entry.market) ? entry.sum : entry.sum / entry.count;
    if (!byMarket.has(entry.market)) byMarket.set(entry.market, new Map());
    byMarket.get(entry.market).set(entry.matchId, value);
  }
  return byMarket;
}

function pairedStats(pairs) {
  const n = pairs.length;
  if (n < 2) return { n, mean: null, se: null, t: null };
  const mean = pairs.reduce((total, value) => total + value, 0) / n;
  const variance = pairs.reduce((total, value) => total + (value - mean) ** 2, 0) / (n - 1);
  const se = Math.sqrt(variance / n);
  return { n, mean, se, t: se === 0 ? null : mean / se };
}

const format = (value) => (value === null ? '-' : value.toFixed(4));

const args = parseArgs(process.argv.slice(2));
const db = getDatabase();

const versionA = resolveVersion(db, args['model-a']);
const versionB = resolveVersion(db, args['model-b']);
const filters = { from: args.from, to: args.to, competition: args.competition };

const statsA = loadMatchBrier(db, versionA.id, filters);
const statsB = loadMatchBrier(db, versionB.id, filters);

console.log(`A: ${versionA.model_id}@${versionA.version}`);
console.log(`B: ${versionB.model_id}@${versionB.version}`);
console.log(
  `Periodo: ${args.from ?? 'inicio'} → ${args.to ?? 'fin'}` +
    (args.competition ? ` | competición: ${args.competition}` : ''),
);
console.log('');

const markets = [...new Set([...statsA.keys(), ...statsB.keys()])].sort();
let any = false;

for (const market of markets) {
  const a = statsA.get(market) ?? new Map();
  const b = statsB.get(market) ?? new Map();
  const shared = [...a.keys()].filter((matchId) => b.has(matchId));

  if (shared.length === 0) continue;
  any = true;

  const meanA = shared.reduce((total, id) => total + a.get(id), 0) / shared.length;
  const meanB = shared.reduce((total, id) => total + b.get(id), 0) / shared.length;
  const stats = pairedStats(shared.map((id) => b.get(id) - a.get(id)));

  const label = MARKET_LABELS[market] ?? market;
  console.log(
    `${label.padEnd(18)} n=${String(shared.length).padStart(4)} ` +
      `brierA=${format(meanA)} brierB=${format(meanB)} ` +
      `Δ=${format(stats.mean)} ± ${format(stats.se)} t=${stats.t === null ? '-' : stats.t.toFixed(2)}`,
  );
}

if (!any) {
  console.log('No hay partidos evaluados en común para esas versiones y ese periodo.');
}

console.log('');
console.log('Δ = brierB - brierA (negativo = B mejor). |t| < 2 es compatible con ruido.');

closeDatabase();
