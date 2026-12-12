import { getCompetitions } from '../lib/api.js';
import { useApiResource } from './useApiResource.js';

export function useCompetitions() {
  return useApiResource(({ signal }) => getCompetitions({ signal }), []);
}
