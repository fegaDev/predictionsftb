import { useApiResource } from './useApiResource.js';
import { getUpcomingPredictions } from '../lib/api.js';

export function useUpcomingPredictions({ date, competitionId, limit = 20 } = {}) {
  return useApiResource(
    ({ signal }) =>
      getUpcomingPredictions({ date, competitionId, limit }, { signal }),
    [date, competitionId, limit],
  );
}
