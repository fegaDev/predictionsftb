const BASE_URL = (import.meta.env.VITE_API_BASE_URL ?? '/api').replace(/\/$/, '');

function buildQuery(params = {}) {
  const search = new URLSearchParams();
  for (const [key, value] of Object.entries(params)) {
    if (value === undefined || value === null || value === '') continue;
    search.set(key, String(value));
  }
  const query = search.toString();
  return query ? `?${query}` : '';
}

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
    const error = new Error(message);
    error.status = response.status;
    throw error;
  }

  return body;
}

export function getHealth({ signal } = {}) {
  return getJson('/health', { signal });
}

export function getCompetitions({ signal } = {}) {
  return getJson('/competitions', { signal });
}

export function getMatches(params, { signal } = {}) {
  return getJson(`/matches${buildQuery(params)}`, { signal });
}

export function getMatch(id, { signal } = {}) {
  return getJson(`/matches/${id}`, { signal });
}

export function getMatchPredictions(id, { signal } = {}) {
  return getJson(`/matches/${id}/predictions`, { signal });
}

export function getModels({ signal } = {}) {
  return getJson('/models', { signal });
}

export function getModelPerformance(id, params = {}, { signal } = {}) {
  return getJson(`/models/${id}/performance${buildQuery(params)}`, { signal });
}

export function getPredictionHistory(params = {}, { signal } = {}) {
  return getJson(`/predictions/history${buildQuery(params)}`, { signal });
}

export function getUpcomingPredictions(params = {}, { signal } = {}) {
  return getJson(`/predictions/upcoming${buildQuery(params)}`, { signal });
}

export function getMatchStatistics(id, { signal } = {}) {
  return getJson(`/matches/${id}/statistics`, { signal });
}
