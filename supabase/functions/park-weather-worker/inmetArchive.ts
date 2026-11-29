// Download the directory and only A810's member of the official annual ZIP.
import { HOUR, STATION, type Reading } from './contract.ts';

async function range(
  url: string,
  bytes: string,
  headers: Headers,
  fetcher: typeof fetch,
  signal: AbortSignal,
) {
  const requestHeaders = new Headers(headers);
  requestHeaders.set('Range', 'bytes=' + bytes);
  const r = await fetcher(url, { headers: requestHeaders, signal });
  if (r.status !== 206) {
    await r.body?.cancel();
    if ([304, 404, 429].includes(r.status)) return { response: r, bytes: new Uint8Array() };
    throw Error('archive_range');
  }
  const length = Number(r.headers.get('content-length'));
  if (!length || length > 2_000_000) {
    await r.body?.cancel();
    throw Error('archive_size');
  }
  const body = new Uint8Array(await r.arrayBuffer());
  if (body.length !== length) throw Error('archive_partial');
  return { response: r, bytes: body };
}
export function archiveRows(csv: string, now: number): Reading[] {
  const lines = csv.replace(/\r/g, '').split('\n');
  if (
    !lines.slice(0, 9).some((s) => s.trim().endsWith(';' + STATION.id)) ||
    !lines[8]?.includes('PRECIPITAÇÃO TOTAL, HORÁRIO (mm)')
  )
    throw Error('station_identity');
  const rows: Reading[] = [];
  for (const row of lines.slice(9)) {
    const [day, clock, amount] = row.split(';');
    if (!/^\d{4}\/\d\d\/\d\d$/.test(day) || !/^([01]\d|2[0-3])00 UTC$/.test(clock)) continue;
    const t = Date.parse(day.replaceAll('/', '-') + 'T' + clock.slice(0, 2) + ':00:00Z');
    if (!Number.isFinite(t) || t > now || t < now - 366 * 24 * HOUR) continue;
    const mm = /^(?:\d+|\d*[,.]\d+)$/.test(amount) ? Number(amount.replace(',', '.')) : null;
    rows.push({ endedAt: new Date(t).toISOString(), mm: mm !== null && mm <= 2000 ? mm : null });
  }
  return rows;
}
export async function stationArchive(year: number, headers: Headers, fetcher: typeof fetch, now: number) {
  const url = 'https://portal.inmet.gov.br/uploads/dadoshistoricos/' + year + '.zip';
  const signal = AbortSignal.timeout(22000);
  const tail = await range(url, '-131072', headers, fetcher, signal);
  if (tail.response.status !== 206) return { response: tail.response, rows: [] };
  const view = new DataView(tail.bytes.buffer);
  // The central directory may start before our suffix. A810 is located by exact member identity.
  let pos = -1,
    packed = 0,
    expanded = 0,
    crc = 0;
  for (let i = 0; i + 46 < view.byteLength; i++) {
    if (view.getUint32(i, true) !== 0x02014b50) continue;
    const size = view.getUint16(i + 28, true);
    const name = new TextDecoder().decode(tail.bytes.subarray(i + 46, i + 46 + size));
    if (!/(^|\/)INMET_S_RS_A810_SANTA ROSA_[^/]+\.CSV$/i.test(name)) continue;
    if (view.getUint16(i + 10, true) !== 8) throw Error('archive_method');
    pos = view.getUint32(i + 42, true);
    packed = view.getUint32(i + 20, true);
    expanded = view.getUint32(i + 24, true);
    crc = view.getUint32(i + 16, true);
    break;
  }
  if (pos < 0 || packed > 1_000_000 || expanded > 4_000_000) throw Error('station_member');
  const partHeaders = new Headers(headers);
  partHeaders.delete('If-Modified-Since');
  const member = await range(url, pos + '-' + (pos + packed + 1023), partHeaders, fetcher, signal);
  const part = new DataView(member.bytes.buffer);
  if (part.getUint32(0, true) !== 0x04034b50) throw Error('archive_member');
  const start = 30 + part.getUint16(26, true) + part.getUint16(28, true);
  const stream = new Blob([member.bytes.slice(start, start + packed)])
    .stream()
    .pipeThrough(new DecompressionStream('deflate-raw'));
  const data = new Uint8Array(await new Response(stream).arrayBuffer());
  let sum = -1;
  for (const byte of data) {
    sum ^= byte;
    for (let bit = 0; bit < 8; bit++) sum = (sum >>> 1) ^ (sum & 1 ? 0xedb88320 : 0);
  }
  if (data.length !== expanded || ~sum >>> 0 !== crc) throw Error('archive_integrity');
  return { response: tail.response, rows: archiveRows(new TextDecoder('windows-1252').decode(data), now) };
}
