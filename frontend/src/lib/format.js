const TIME_ZONE = import.meta.env.VITE_DISPLAY_TIMEZONE ?? 'America/Lima';

/**
 * Formatea un instante ISO (UTC) en la zona horaria de presentación.
 * Se devuelve un texto legible o el valor original si no es una fecha válida.
 */
export function formatDateTime(isoString) {
  const date = new Date(isoString);
  if (Number.isNaN(date.getTime())) return isoString;

  return new Intl.DateTimeFormat('es-PE', {
    dateStyle: 'medium',
    timeStyle: 'medium',
    timeZone: TIME_ZONE,
  }).format(date);
}
