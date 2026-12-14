import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { forecast, HOUR, observations } from '../../supabase/functions/park-weather-worker/contract';
import { collect } from '../../supabase/functions/park-weather-worker/collect';
import { archiveRows } from '../../supabase/functions/park-weather-worker/inmetArchive';
import { clock, measuredDays, total, windowHours } from '@/features/commercial-map/weather/series';

const now = Date.parse('2026-11-29T12:00:00Z');
const sample = (mm: number | null = 0) => ({
  geometry: { coordinates: [-54.4789, -27.845] },
  properties: {
    meta: {
      updated_at: '2026-11-29T10:00:00Z',
      units: { precipitation_amount: 'mm', air_temperature: 'celsius', probability_of_precipitation: '%' },
    },
    timeseries: [
      {
        time: new Date(now).toISOString(),
        data: {
          instant: { details: { air_temperature: 23 } },
          next_1_hours: {
            details: { precipitation_amount: mm, probability_of_precipitation: 105 },
            summary: { symbol_code: 'sleet' },
          },
          next_6_hours: { details: { precipitation_amount: 20 } },
        },
      },
    ],
  },
});
describe('Tempo no Parque', () => {
  // jsdom lacks the Edge runtime's AbortSignal.timeout.
  beforeAll(() => vi.stubGlobal('AbortSignal', { timeout: () => new AbortController().signal }));
  afterAll(() => vi.unstubAllGlobals());
  it('uses only hourly intervals and declared units, preserves zero and capture/source time', () => {
    const input = sample();
    input.properties.timeseries.push(input.properties.timeseries[0]);
    const r = forecast(input, now);
    expect(r.hours).toHaveLength(1);
    expect(r.hours[0]).toMatchObject({ mm: 0, temp: 23, chance: null, wind: null, symbol: 'sleet' });
    expect(r.capturedAt).not.toBe(r.sourceTime);
    input.properties.meta.units.precipitation_amount = 'inches';
    expect(forecast(input, now).hours[0].mm).toBeNull();
    expect(forecast(sample(5), now).hours[0].start).toBe(r.hours[0].start);
    expect(forecast(sample(5), now).hours[0].mm).toBe(5);
  });
  it('counts a midnight-ending gauge interval on the preceding São Paulo day', () => {
    const rows = [{ CD_ESTACAO: 'A810', DT_MEDICAO: '2026-11-29', HR_MEDICAO: '0300', CHUVA: '2.4' }];
    const obs = observations(
      [...rows, ...rows, { ...rows[0], CHUVA: '9999' }, { ...rows[0], HR_MEDICAO: '0400', CHUVA: null }],
      now,
    );
    expect(obs).toHaveLength(2);
    expect(obs[0].mm).toBe(2.4);
    expect(obs[1].mm).toBeNull();
    const d = measuredDays(obs, now);
    expect(d.at(-2)?.hours.at(-1)?.mm).toBe(2.4);
    expect(d.at(-2)?.mm).toBeNull();
    expect(d.at(-1)?.coverage).toBe(0);
    expect(clock(now)).toBe('09:00');
    expect(
      total(
        windowHours(
          [
            { start: now, mm: 0 },
            { start: now, mm: 0 },
          ],
          now,
          1,
        ),
      ),
    ).toBe(0);
    expect(total(windowHours([], now, 1))).toBeNull();
    expect(() => archiveRows('wrong station', now)).toThrow();
  });
  it.each([429, 204, 304])('records %i without retry or replacing a good reading', async (code) => {
    let writes = 0;
    const metrics = await collect(
      'forecast',
      {
        claim: async () => ({ token: 't', modified: null }),
        finish: async (_s, _t, r) => {
          writes++;
          expect(r.payload).toBeNull();
          if (code === 429) expect(Date.parse(r.next)).toBeGreaterThan(now + HOUR);
        },
      },
      async () => new Response(null, { status: code }),
      now,
    );
    expect(writes).toBe(1);
    expect(metrics.calls).toBe(1);
  });
  it('classifies timeout and skips fetch on a shared lease hit', async () => {
    const store = { claim: async () => ({ token: 'x', modified: null }), finish: async () => {} };
    const timeout = async () => {
      throw new DOMException('timeout', 'TimeoutError');
    };
    expect((await collect('forecast', store, timeout, now)).outcome).toBe('timeout');
    expect((await collect('forecast', { ...store, claim: async () => null }, timeout, now)).calls).toBe(0);
  });
});
