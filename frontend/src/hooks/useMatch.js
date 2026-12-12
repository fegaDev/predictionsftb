import { getMatch } from '../lib/api.js';
import { useApiResource } from './useApiResource.js';

export function useMatch(id) {
  return useApiResource(({ signal }) => getMatch(id, { signal }), [id]);
}
