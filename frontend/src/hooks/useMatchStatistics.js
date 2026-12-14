import { getMatchStatistics } from '../lib/api.js';
import { useApiResource } from './useApiResource.js';

export function useMatchStatistics(matchId) {
  return useApiResource(
    ({ signal }) => getMatchStatistics(matchId, { signal }),
    [matchId],
  );
}
