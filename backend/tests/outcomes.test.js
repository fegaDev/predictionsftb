import { describe, expect, it } from 'vitest';
import { observedOutcome, selectionWon } from '../src/modules/evaluation/outcomes.js';

describe('resultados observados', () => {
  it('determina el 1X2 y la doble oportunidad desde el marcador', () => {
    expect(observedOutcome('match_result', { homeGoals: 2, awayGoals: 1 })).toBe('home');
    expect(observedOutcome('match_result', { homeGoals: 0, awayGoals: 0 })).toBe('draw');
    expect(observedOutcome('match_result', { homeGoals: 1, awayGoals: 3 })).toBe('away');
  });

  it('evalúa doble oportunidad como eventos solapados', () => {
    const homeWin = { homeGoals: 2, awayGoals: 1 };
    expect(selectionWon('double_chance', 'home_or_draw', homeWin)).toBe(true);
    expect(selectionWon('double_chance', 'home_or_away', homeWin)).toBe(true);
    expect(selectionWon('double_chance', 'draw_or_away', homeWin)).toBe(false);

    const draw = { homeGoals: 1, awayGoals: 1 };
    expect(selectionWon('double_chance', 'home_or_draw', draw)).toBe(true);
    expect(selectionWon('double_chance', 'home_or_away', draw)).toBe(false);
  });

  it('evalúa más/menos 2.5 y ambos marcan', () => {
    expect(observedOutcome('over_under_2_5', { homeGoals: 2, awayGoals: 1 })).toBe('over');
    expect(observedOutcome('over_under_2_5', { homeGoals: 1, awayGoals: 1 })).toBe('under');
    expect(selectionWon('both_teams_score', 'yes', { homeGoals: 1, awayGoals: 1 })).toBe(true);
    expect(selectionWon('both_teams_score', 'no', { homeGoals: 2, awayGoals: 0 })).toBe(true);
  });

  it('devuelve null sin marcador o con mercado desconocido', () => {
    expect(observedOutcome('match_result', { homeGoals: null, awayGoals: null })).toBeNull();
    expect(selectionWon('inventado', 'x', { homeGoals: 1, awayGoals: 0 })).toBeNull();
  });
});
