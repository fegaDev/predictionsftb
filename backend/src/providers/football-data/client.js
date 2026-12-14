/**
 * Cliente HTTP para football-data.org (API v4).
 *
 * - La clave viaja en la cabecera `X-Auth-Token` y nunca se registra.
 * - Timeout y reintentos limitados para 429/5xx.
 * - Limitador de frecuencia configurable: el plan gratuito permite 10
 *   peticiones por minuto; por defecto se espacian 6 s entre llamadas.
 * - `fetchImpl`, `sleepImpl` y `now` se inyectan para probar sin red ni esperas.
 */

export const DEFAULT_FOOTBALL_DATA_BASE_URL = 'https://api.football-data.org/v4';

const RETRYABLE_STATUS = new Set([429, 500, 502, 503, 504]);

export function createFootballDataClient({
  apiKey,
  baseUrl = DEFAULT_FOOTBALL_DATA_BASE_URL,
  fetchImpl = globalThis.fetch,
  timeoutMs = 10_000,
  maxRetries = 1,
  retryDelayMs = 1_000,
  minIntervalMs = 6_000,
  sleepImpl = (ms) => new Promise((resolve) => setTimeout(resolve, ms)),
  now = () => Date.now(),
} = {}) {
  if (!apiKey) {
    throw new Error(
      'Falta FOOTBALL_DATA_KEY. Configúrala en .env (nunca en el frontend ni en Git).',
    );
  }
  if (typeof fetchImpl !== 'function') {
    throw new Error('No hay implementación de fetch disponible');
  }

  let lastRequestAt = null;
  let queue = Promise.resolve();

  async function throttle() {
    if (lastRequestAt === null || minIntervalMs <= 0) return;
    const elapsed = now() - lastRequestAt;
    if (elapsed < minIntervalMs) {
      await sleepImpl(minIntervalMs - elapsed);
    }
  }

  async function execute(path, params = {}) {
    // `path` es relativo a la base (p. ej. '/competitions/PL/matches'). Con una
    // barra inicial, `new URL(path, base)` descartaría el prefijo '/v4' de la
    // base; por eso se recorta y se garantiza la barra final.
    const normalizedBase = baseUrl.endsWith('/') ? baseUrl : `${baseUrl}/`;
    const url = new URL(String(path).replace(/^\/+/, ''), normalizedBase);
    for (const [key, value] of Object.entries(params)) {
      if (value === undefined || value === null || value === '') continue;
      url.searchParams.set(key, String(value));
    }

    let lastError = null;

    for (let attempt = 0; attempt <= maxRetries; attempt += 1) {
      await throttle();

      let response;
      try {
        response = await fetchImpl(url, {
          headers: {
            Accept: 'application/json',
            'X-Auth-Token': apiKey,
          },
          signal: AbortSignal.timeout(timeoutMs),
        });
      } catch (error) {
        const timedOut = error.name === 'TimeoutError' || error.name === 'AbortError';
        lastError = new Error(
          timedOut
            ? `football-data.org no respondió en ${timeoutMs} ms`
            : `Error de red al llamar a football-data.org: ${error.message}`,
        );

        if (attempt < maxRetries) {
          await sleepImpl(retryDelayMs * (attempt + 1));
          continue;
        }
        throw lastError;
      } finally {
        lastRequestAt = now();
      }

      let body;
      try {
        body = await response.json();
      } catch {
        // Respuesta sin JSON: se evalúa como error abajo.
      }

      if (response.ok) return body;

      const message = body?.message ?? `football-data.org respondió ${response.status}`;
      lastError = new Error(message.split('\n')[0].trim());
      lastError.status = response.status;

      if (RETRYABLE_STATUS.has(response.status) && attempt < maxRetries) {
        await sleepImpl(retryDelayMs * (attempt + 1));
        continue;
      }

      throw lastError;
    }

    throw lastError ?? new Error('Fallo desconocido al llamar a football-data.org');
  }

  /**
   * Serializa las peticiones para que el limitador funcione también si el
   * adaptador se usa en paralelo.
   */
  function request(path, params = {}) {
    const run = queue.then(
      () => execute(path, params),
      () => execute(path, params),
    );
    queue = run.then(
      () => undefined,
      () => undefined,
    );
    return run;
  }

  return { request };
}
