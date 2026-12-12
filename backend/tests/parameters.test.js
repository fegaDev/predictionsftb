import { describe, expect, it } from 'vitest';
import { estimateParameters, predictLambdas } from '../src/modules/predictions/parameters.js';

function match(homeTeamId, awayTeamId, homeGoals, awayGoals) {
  return { homeTeamId, awayTeamId, homeGoals, awayGoals };
}

describe('estimación de parámetros', () => {
  it('rechaza una muestra vacía', () => {
    expect(() => estimateParameters([])).toThrow(/no hay partidos/i);
  });

  it('detecta un ataque fuerte respecto a la media', () => {
    const matches = [
      match(1, 2, 4, 0),
      match(1, 3, 3, 1),
      match(2, 1, 0, 3),
      match(3, 1, 1, 2),
      match(2, 3, 1, 1),
      match(3, 2, 2, 0),
    ];

    const parameters = estimateParameters(matches, { shrinkage: 1 });
    const strongAttack = parameters.teams.get(1).homeAttack;
    const weakAttack = parameters.teams.get(2).homeAttack;

    expect(strongAttack).toBeGreaterThan(1);
    expect(strongAttack).toBeGreaterThan(weakAttack);
  });

  it('suaviza hacia la media cuando no hay partidos en una condición', () => {
    const matches = [match(1, 2, 2, 1), match(1, 3, 1, 1)];

    const parameters = estimateParameters(matches, { shrinkage: 3 });
    const team = parameters.teams.get(1);

    // El equipo 1 nunca jugó como visitante: su ataque visitante queda neutral.
    expect(team.awayMatches).toBe(0);
    expect(team.awayAttack).toBeCloseTo(1, 10);
    expect(team.awayDefence).toBeCloseTo(1, 10);
  });

  it('produce goles esperados positivos y recorta valores extremos', () => {
    const matches = [match(1, 2, 3, 0), match(2, 1, 1, 2)];
    const parameters = estimateParameters(matches, { shrinkage: 0.001 });

    const lambdas = predictLambdas(
      parameters,
      { homeTeamId: 1, awayTeamId: 2 },
      { min: 0.5, max: 1.2 },
    );

    expect(lambdas.lambdaHome).toBeGreaterThan(0);
    expect(lambdas.lambdaHome).toBeLessThanOrEqual(1.2);
    expect(lambdas.lambdaAway).toBeLessThanOrEqual(1.2);
    expect(lambdas.clamped).toBe(true);
  });

  it('falla si falta el histórico de un equipo', () => {
    const matches = [match(1, 2, 1, 0)];
    const parameters = estimateParameters(matches);

    expect(() =>
      predictLambdas(parameters, { homeTeamId: 1, awayTeamId: 99 }),
    ).toThrow(/histórico/i);
  });
});
