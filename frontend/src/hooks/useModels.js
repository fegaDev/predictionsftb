import { getModels } from '../lib/api.js';
import { useApiResource } from './useApiResource.js';

export function useModels() {
  return useApiResource(({ signal }) => getModels({ signal }), []);
}
