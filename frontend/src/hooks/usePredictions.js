import { getMatchPredictions } from '../lib/api.js';
import { useApiResource } from './useApiResource.js';

export function usePredictions(matchId) {
  return useApiResource(
    ({ signal }) => getMatchPredictions(matchId, { signal }),
    [matchId],
  );
}
