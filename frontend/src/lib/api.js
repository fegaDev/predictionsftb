const BASE_URL = (import.meta.env.VITE_API_BASE_URL ?? '/api').replace(/\/$/, '');

/**
 * Cliente HTTP mínimo. Centraliza la URL base y normaliza los errores
 * para que los componentes no dependan del formato de respuesta.
 */
export async function getJson(path, { signal } = {}) {
  const response = await fetch(`${BASE_URL}${path}`, {
    signal,
    headers: { Accept: 'application/json' },
  });

  let body = null;
  try {
    body = await response.json();
  } catch {
    // Respuesta sin cuerpo JSON: se maneja como error genérico abajo.
  }

  if (!response.ok) {
    const message = body?.error?.message ?? `La API respondió ${response.status}`;
    throw new Error(message);
  }

  return body;
}
