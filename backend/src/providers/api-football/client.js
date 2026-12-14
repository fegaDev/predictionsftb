/**
 * Cliente HTTP para API-Football (API-SPORTS).
 *
 * Reglas de seguridad y robustez:
 *  - la clave se envía en la cabecera `x-apisports-key` y nunca se registra;
 *  - toda petición tiene timeout;
 *  - solo se reintentan errores transitorios (429/5xx), con un número limitado
 *    de intentos;
 *  - los errores del proveedor se transforman en excepciones con mensaje claro.
 *
 * `fetchImpl` se inyecta para poder probar sin red.
 */

export const DEFAULT_API_FOOTBALL_BASE_URL = 'https://v3.football.api-sports.io';

const RETRYABLE_STATUS = new Set([429, 500, 502, 503, 504]);

function sleep(ms) {
  return new Promise((resolve) => {
    setTimeout(resolve, ms);
  });
}

function describeProviderErrors(errors) {
  if (!errors) return null;
  if (Array.isArray(errors)) return errors.length > 0 ? errors.join('; ') : null;
  const entries = Object.entries(errors).filter(([, value]) => Boolean(value));
  if (entries.length === 0) return null;
  return entries.map(([code, message]) => `${code}: ${message}`).join('; ');
}

export function createApiFootballClient({
  apiKey,
  baseUrl = DEFAULT_API_FOOTBALL_BASE_URL,
  fetchImpl = globalThis.fetch,
  timeoutMs = 10_000,
  maxRetries = 1,
  retryDelayMs = 500,
} = {}) {
  if (!apiKey) {
    throw new Error(
      'Falta API_FOOTBALL_KEY. Configúrala en .env (nunca en el frontend ni en Git).',
    );
  }
  if (typeof fetchImpl !== 'function') {
    throw new Error('No hay implementación de fetch disponible');
  }

  async function request(path, params = {}) {
    const url = new URL(path, baseUrl);
    for (const [key, value] of Object.entries(params)) {
      if (value === undefined || value === null || value === '') continue;
      url.searchParams.set(key, String(value));
    }

    let lastError = null;

    for (let attempt = 0; attempt <= maxRetries; attempt += 1) {
      let response;

      try {
        response = await fetchImpl(url, {
          headers: {
            Accept: 'application/json',
            'x-apisports-key': apiKey,
          },
          signal: AbortSignal.timeout(timeoutMs),
        });
      } catch (error) {
        const timedOut = error.name === 'TimeoutError' || error.name === 'AbortError';
        lastError = new Error(
          timedOut
            ? `API-Football no respondió en ${timeoutMs} ms`
            : `Error de red al llamar a API-Football: ${error.message}`,
        );

        if (attempt < maxRetries) {
          await sleep(retryDelayMs * (attempt + 1));
          continue;
        }
        throw lastError;
      }

      let body;
      try {
        body = await response.json();
      } catch {
        // Respuesta sin JSON: se evalúa como error abajo.
      }

      const providerError = describeProviderErrors(body?.errors);

      if (response.ok && !providerError) {
        return body;
      }

      const message =
        providerError ?? `API-Football respondió ${response.status} ${response.statusText}`.trim();

      if (RETRYABLE_STATUS.has(response.status) && attempt < maxRetries) {
        lastError = new Error(message);
        await sleep(retryDelayMs * (attempt + 1));
        continue;
      }

      const error = new Error(message);
      error.status = response.status;
      throw error;
    }

    throw lastError ?? new Error('Fallo desconocido al llamar a API-Football');
  }

  return { request };
}
