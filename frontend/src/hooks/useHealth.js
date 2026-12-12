import { useEffect, useState } from 'react';
import { getJson } from '../lib/api.js';

/**
 * Estado del endpoint de salud con las tres fases de UI:
 * loading → success | error.
 */
export function useHealth() {
  const [state, setState] = useState({ phase: 'loading', data: null, error: null });

  useEffect(() => {
    const controller = new AbortController();

    getJson('/health', { signal: controller.signal })
      .then((data) => setState({ phase: 'success', data, error: null }))
      .catch((error) => {
        if (error.name === 'AbortError') return;
        setState({ phase: 'error', data: null, error: error.message });
      });

    return () => controller.abort();
  }, []);

  return state;
}
