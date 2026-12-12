import { getHealth } from '../lib/api.js';
import { useApiResource } from './useApiResource.js';

export function useHealth() {
  return useApiResource(({ signal }) => getHealth({ signal }), []);
}
