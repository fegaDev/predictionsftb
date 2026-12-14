import { getPredictionHistory } from '../lib/api.js';
import { useApiResource } from './useApiResource.js';

export function usePredictionHistory({
  matchId,
  market,
  mode = 'backtest',
  modelId,
  modelVersionId,
  competitionId,
  limit = 20,
} = {}) {
  return useApiResource(
    ({ signal }) =>
      getPredictionHistory(
        { matchId, market, mode, modelId, modelVersionId, competitionId, limit },
        { signal },
      ),
    [matchId, market, mode, modelId, modelVersionId, competitionId, limit],
  );
}
