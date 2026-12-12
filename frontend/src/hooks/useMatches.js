import { getMatches } from '../lib/api.js';
import { useApiResource } from './useApiResource.js';

export function useMatches({ date, competitionId, status }) {
  return useApiResource(
    ({ signal }) => getMatches({ date, competitionId, status, limit: 100 }, { signal }),
    [date, competitionId, status],
  );
}
