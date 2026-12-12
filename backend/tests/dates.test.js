import { describe, expect, it } from 'vitest';
import {
  getTimeZoneOffsetMs,
  isValidDateOnly,
  todayInTimeZone,
  zonedDayRangeUtc,
} from '../src/lib/dates.js';

describe('utilidades de fecha', () => {
  it('calcula el desfase de America/Lima (UTC-5)', () => {
    const offset = getTimeZoneOffsetMs('America/Lima', new Date('2026-12-12T12:00:00Z'));
    expect(offset).toBe(-5 * 60 * 60 * 1000);
  });

  it('traduce un día local de Lima a su rango UTC', () => {
    expect(zonedDayRangeUtc('2026-12-12', 'America/Lima')).toEqual({
      startUtc: '2026-12-12T05:00:00.000Z',
      endUtc: '2026-12-13T05:00:00.000Z',
    });
  });

  it('acepta solo fechas reales en formato YYYY-MM-DD', () => {
    expect(isValidDateOnly('2026-12-12')).toBe(true);
    expect(isValidDateOnly('2024-02-29')).toBe(true);
    expect(isValidDateOnly('2026-02-29')).toBe(false);
    expect(isValidDateOnly('2026-13-01')).toBe(false);
    expect(isValidDateOnly('12-12-2026')).toBe(false);
  });

  it('obtiene la fecha local del instante indicado', () => {
    // 03:00 UTC del día 13 son las 22:00 del día 12 en Lima.
    expect(todayInTimeZone('America/Lima', new Date('2026-12-13T03:00:00Z'))).toBe(
      '2026-12-12',
    );
  });
});
