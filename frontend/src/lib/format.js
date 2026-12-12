export const TIME_ZONE = import.meta.env.VITE_DISPLAY_TIMEZONE ?? 'America/Lima';

function format(isoString, options) {
  const date = new Date(isoString);
  if (Number.isNaN(date.getTime())) return isoString;
  return new Intl.DateTimeFormat('es-PE', { ...options, timeZone: TIME_ZONE }).format(date);
}

/** Fecha y hora completas en la zona de presentación. */
export function formatDateTime(isoString) {
  return format(isoString, { dateStyle: 'medium', timeStyle: 'short' });
}

/** Solo la hora, para las listas de partidos. */
export function formatTime(isoString) {
  return format(isoString, { hour: '2-digit', minute: '2-digit' });
}

/** Fecha larga, para el detalle del partido. */
export function formatDateLong(isoString) {
  return format(isoString, { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });
}

/** Fecha de hoy (YYYY-MM-DD) en la zona de presentación. */
export function todayInTimeZone(now = new Date()) {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: TIME_ZONE,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(now);

  const read = (type) => parts.find((part) => part.type === type).value;
  return `${read('year')}-${read('month')}-${read('day')}`;
}
