/** Utilidades de fecha. Todos los instantes se manejan en UTC; los filtros
 *  por día se interpretan en la zona horaria de presentación. */

const DATE_ONLY_PATTERN = /^(\d{4})-(\d{2})-(\d{2})$/;

export function isValidDateOnly(value) {
  if (typeof value !== 'string') return false;
  const match = DATE_ONLY_PATTERN.exec(value);
  if (!match) return false;

  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  const date = new Date(Date.UTC(year, month - 1, day));

  return (
    date.getUTCFullYear() === year &&
    date.getUTCMonth() === month - 1 &&
    date.getUTCDate() === day
  );
}

/**
 * Desfase en milisegundos entre la hora local de `timeZone` y UTC para un
 * instante dado. Para America/Lima (UTC-5) devuelve -18000000.
 */
export function getTimeZoneOffsetMs(timeZone, instant) {
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone,
    hour12: false,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
  }).formatToParts(instant);

  const read = (type) => Number(parts.find((part) => part.type === type).value);

  const wallClockAsUtc = Date.UTC(
    read('year'),
    read('month') - 1,
    read('day'),
    read('hour') % 24,
    read('minute'),
    read('second'),
  );

  return wallClockAsUtc - Math.floor(instant.getTime() / 1000) * 1000;
}

function zonedMidnightUtcMs(dateOnly, timeZone) {
  const match = DATE_ONLY_PATTERN.exec(dateOnly);
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);

  const naive = Date.UTC(year, month - 1, day);

  // Dos iteraciones para estabilizar el desfase aunque haya cambio de horario.
  let timestamp = naive;
  for (let i = 0; i < 2; i += 1) {
    timestamp = naive - getTimeZoneOffsetMs(timeZone, new Date(timestamp));
  }
  return timestamp;
}

function addDays(dateOnly, days) {
  const match = DATE_ONLY_PATTERN.exec(dateOnly);
  const base = Date.UTC(Number(match[1]), Number(match[2]) - 1, Number(match[3]));
  return new Date(base + days * 86_400_000).toISOString().slice(0, 10);
}

/**
 * Rango UTC [inicio, fin) que corresponde a un día completo en `timeZone`.
 * Se usa el inicio del día siguiente para contemplar días de 23/25 horas.
 */
export function zonedDayRangeUtc(dateOnly, timeZone) {
  const startMs = zonedMidnightUtcMs(dateOnly, timeZone);
  const endMs = zonedMidnightUtcMs(addDays(dateOnly, 1), timeZone);

  return {
    startUtc: new Date(startMs).toISOString(),
    endUtc: new Date(endMs).toISOString(),
  };
}

/** Fecha (YYYY-MM-DD) "hoy" en la zona indicada. */
export function todayInTimeZone(timeZone, now = new Date()) {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(now);

  const read = (type) => parts.find((part) => part.type === type).value;
  return `${read('year')}-${read('month')}-${read('day')}`;
}
