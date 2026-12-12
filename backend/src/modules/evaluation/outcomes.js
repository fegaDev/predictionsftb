/**
 * Resultado observado y acierto por selección.
 *
 * Las selecciones de doble oportunidad son eventos binarios que se solapan
 * (un triunfo local cumple "local o empate" y "local o visitante"), así que no
 * se pueden tratar como clases mutuamente excluyentes.
 */

export function observedOutcome(market, { homeGoals, awayGoals }) {
  if (!Number.isInteger(homeGoals) || !Number.isInteger(awayGoals)) return null;

  switch (market) {
    case 'match_result':
    case 'double_chance':
      if (homeGoals > awayGoals) return 'home';
      if (homeGoals === awayGoals) return 'draw';
      return 'away';

    case 'over_under_2_5':
      return homeGoals + awayGoals >= 3 ? 'over' : 'under';

    case 'both_teams_score':
      return homeGoals >= 1 && awayGoals >= 1 ? 'yes' : 'no';

    default:
      return null;
  }
}

/** ¿Acertó esta selección concreta? `null` si el mercado no es evaluable. */
export function selectionWon(market, selection, score) {
  const { homeGoals, awayGoals } = score;
  if (!Number.isInteger(homeGoals) || !Number.isInteger(awayGoals)) return null;

  switch (market) {
    case 'match_result':
      return observedOutcome(market, score) === selection;

    case 'double_chance':
      if (selection === 'home_or_draw') return homeGoals >= awayGoals;
      if (selection === 'home_or_away') return homeGoals !== awayGoals;
      if (selection === 'draw_or_away') return awayGoals >= homeGoals;
      return null;

    case 'over_under_2_5':
      return observedOutcome(market, score) === selection;

    case 'both_teams_score':
      return observedOutcome(market, score) === selection;

    default:
      return null;
  }
}
