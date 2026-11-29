import { stationArchive } from './inmetArchive.ts';
import { forecast, HOUR, observations, PARK, STATION } from './contract.ts';

export type Source = 'forecast' | 'station';
type Claim = { token: string; modified: string | null };
export interface Result {
  status: 'ok' | 'unchanged' | 'rate_limit' | 'timeout' | 'invalid' | 'unavailable';
  next: string;
  modified: string | null;
  sourceTime: string | null;
  payload: unknown;
}
interface Store {
  claim(source: Source): Promise<Claim | null>;
  finish(source: Source, token: string, result: Result): Promise<void>;
}
const day = (ms: number) => new Date(ms).toISOString().slice(0, 10);
export async function collect(
  source: Source,
  store: Store,
  fetcher = fetch,
  now = Date.now(),
  stationToken?: string,
) {
  const lease = await store.claim(source);
  if (!lease) return { source, outcome: 'cached', calls: 0 };
  const result: Result = {
    status: 'unavailable',
    next: new Date((Math.floor(now / HOUR) + 1) * HOUR).toISOString(),
    modified: null,
    sourceTime: null,
    payload: null,
  };
  const url =
    source === 'forecast'
      ? 'https://api.met.no/weatherapi/locationforecast/2.0/complete?lat=' + PARK.lat + '&lon=' + PARK.lon
      : 'https://apitempo.inmet.gov.br/estacao/' +
        day(now - 8 * 24 * HOUR) +
        '/' +
        day(now) +
        '/' +
        STATION.id;
  const headers = new Headers({ 'User-Agent': 'FenasojaGestao/1.0 (https://fenasojagestao.com)' });
  if ((!stationToken || source === 'forecast') && lease.modified)
    headers.set('If-Modified-Since', lease.modified);
  let calls = 0;
  const counted: typeof fetch = async (input, init) => {
    calls++;
    return fetcher(input, init);
  };
  try {
    let archive;
    if (source === 'station' && !stationToken) {
      const year = new Date(now).getUTCFullYear();
      archive = await stationArchive(year, headers, counted, now);
      if (archive.response.status === 404) archive = await stationArchive(year - 1, headers, counted, now);
    }
    const target =
      source === 'station' && stationToken
        ? url.replace('/estacao/', '/token/estacao/') + '/' + encodeURIComponent(stationToken)
        : url;
    const response =
      archive?.response ??
      (await counted(target, { headers, signal: AbortSignal.timeout(12000), redirect: 'error' }));
    const expires = Date.parse(response.headers.get('expires') || '');
    if (expires > now + HOUR) result.next = new Date(expires).toISOString();
    if (response.status === 304) result.status = 'unchanged';
    else if (response.status === 429) {
      result.status = 'rate_limit';
      const retry = response.headers.get('retry-after') || '';
      const until = /^\d+$/.test(retry) ? now + Number(retry) * 1000 : Date.parse(retry);
      result.next = new Date(Math.max(now + 2 * HOUR, Number.isFinite(until) ? until : 0)).toISOString();
    } else if (response.ok && response.status !== 204) {
      result.status = 'invalid';
      const raw: unknown = archive ? null : await response.json();
      if (source === 'forecast') {
        const run = forecast(raw, now);
        result.payload = run;
        result.sourceTime = run.sourceTime;
      } else {
        const rows = archive?.rows ?? observations(raw, now);
        if (!rows.length) throw Error('station_empty');
        result.payload = rows;
        result.sourceTime = rows[rows.length - 1].endedAt;
      }
      result.status = 'ok';
      result.modified = response.headers.get('last-modified');
    }
  } catch (e) {
    if (
      typeof e === 'object' &&
      e !== null &&
      'name' in e &&
      ['AbortError', 'TimeoutError'].includes(String(e.name))
    )
      result.status = 'timeout';
  }
  await store.finish(source, lease.token, result);
  return {
    source,
    outcome: result.status,
    calls,
    lagMinutes: result.sourceTime ? Math.round((now - Date.parse(result.sourceTime)) / 60000) : null,
  };
}
