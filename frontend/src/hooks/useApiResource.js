import { useEffect, useState } from 'react';

/**
 * Ejecuta una carga asíncrona y expone el estado para la UI:
 * `loading` → `success` | `error`, con `reload()` para reintentar.
 * Cancela la petición anterior cuando cambian las dependencias o se desmonta.
 */
export function useApiResource(load, deps) {
  const [state, setState] = useState({ phase: 'loading', data: null, error: null, status: null });
  const [reloadToken, setReloadToken] = useState(0);

  useEffect(() => {
    const controller = new AbortController();
    setState({ phase: 'loading', data: null, error: null, status: null });

    load({ signal: controller.signal })
      .then((data) => setState({ phase: 'success', data, error: null, status: null }))
      .catch((error) => {
        if (error.name === 'AbortError') return;
        setState({
          phase: 'error',
          data: null,
          error: error.message,
          status: error.status ?? null,
        });
      });

    return () => controller.abort();
  }, [...deps, reloadToken]);

  return { ...state, reload: () => setReloadToken((token) => token + 1) };
}
