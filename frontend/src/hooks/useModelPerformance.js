import { getModelPerformance } from '../lib/api.js';
import { useApiResource } from './useApiResource.js';

export function useModelPerformance(modelVersionId, { market, from, to } = {}) {
  return useApiResource(
    ({ signal }) =>
      getModelPerformance(modelVersionId, { market, from, to }, { signal }),
    [modelVersionId, market, from, to],
  );
}
