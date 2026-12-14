import { getPredictionHistory } from '../lib/api.js';
import { useApiResource } from './useApiResource.js';

export function usePredictionHistory({ market, mode = 'backtest', limit = 20 } = {}) {
  return useApiResource(
    ({ signal }) => getPredictionHistory({ market, mode, limit }, { signal }),
    [market, mode, limit],
  );
}
