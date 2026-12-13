import { afterEach, describe, expect, it, vi } from 'vitest';
import { isInternalScreen } from './host';
import { destinationPath, screenFor } from './routes';
import { oncePerSession, preferences, storePreferences } from './preferences';
import { Segments, incomplete, joinSegments, looksLikeEcho } from './voice/turns';
import { transport } from './transport';
import {
  confirms,
  percent,
  requestSchema,
  responseSchema,
} from '../../../supabase/functions/_shared/fenasoja-ai/contract';
import {
  add,
  firstName,
  greeting,
  civil,
  parseTimes,
  speak,
  speakRange,
  resolveDay,
  spokenLot,
  money,
} from '../../../supabase/functions/_shared/fenasoja-ai/language';
import catalog from '../../../supabase/functions/_shared/fenasoja-ai/catalog.json';
import { splitEventResponsibles } from '@/components/cronograma-eventos/EventRelationFields';
import type { CronogramaEvent } from '@/components/cronograma-eventos/types';

afterEach(() => {
  vi.restoreAllMocks();
  vi.useRealTimers();
  localStorage.clear();
});
describe('Fenasoja AI • sessão e destinos', () => {
  it.each([
    '/login',
    '/login/mapa-comercial',
    '/areas/area/token',
    '/comissoes/comunicacao/qr',
    '/cronograma-eventos/contagem-oficial',
    '/portal/publico',
    '/mapa-comercial/qr-code',
    '/',
    '/fora',
  ])('não monta em %s', (path) => {
    expect(isInternalScreen(path)).toBe(false);
  });
  it('reconhece todos os destinos institucionais gerados, inclusive aliases', () => {
    for (const u of catalog.units) {
      expect(isInternalScreen(u.home), u.slug).toBe(true);
      expect(destinationPath({ kind: 'module', slug: u.slug, menu: 'home' })).toBe(u.home);
      if (u.agenda) expect(destinationPath({ kind: 'agenda', unit: u.slug })).toBe(u.agenda);
    }
    expect(destinationPath({ kind: 'module', slug: '../../equipe-ia', menu: 'home' })).toBeNull();
    expect(
      destinationPath({ kind: 'map', segment: 'sem-catalogo', dashboard: false, president: true }),
    ).toBeNull();
    expect(screenFor('/portal', '?edicao=2030&org_id=outro&role=admin')).toBeUndefined();
  });
  it('mantém preferências por conta e organização, sem transcript', async () => {
    storePreferences('a.1', { ...preferences('a.1'), silent: true });
    expect(preferences('a.1').silent).toBe(true);
    expect(preferences('a.2').silent).toBe(false);
    expect(preferences('b.1').silent).toBe(false);
    vi.spyOn(document, 'hasFocus').mockReturnValue(true);
    const show = vi.fn();
    await Promise.all([1, 2].map(() => oncePerSession('a.1', 'sid', () => true, show)));
    await oncePerSession('a.1', 'sid', () => true, show);
    expect(show).toHaveBeenCalledTimes(1);
    await oncePerSession('a.1', 'new', () => false, show);
    expect(show).toHaveBeenCalledTimes(1);
    await oncePerSession('a.1', 'new', () => true, show);
    expect(show.mock.calls).toEqual([[false], [true]]);
  });
  it('preserva nomes verificáveis e ignora e-mail e identificadores', () => {
    expect(firstName('Leonardo Matheus Stroschein')).toEqual('Leonardo');
    expect(firstName('ÂNGELA DA SILVA')).toEqual('Ângela');
    expect(firstName('Ana-Lúcia')).toEqual('Ana-Lúcia');
    expect(firstName('admin')).toEqual('');
    expect(firstName('Administrador')).toEqual('');
    expect(firstName('Operadora Comercial')).toEqual('');
    expect(greeting('Marina', false, false, new Date(), false)).not.toContain('agenda');
    expect(firstName('fulano@example.com')).toEqual('');
    expect(greeting(null, false, false, new Date())).toMatch(/^Opa, tudo bem\?/);
  });
  it('separa coautoria explícita de convites sem criar responsáveis implícitos', () => {
    const links = [
      { name: 'Ana', isPrimary: true },
      { name: 'José' },
      { name: 'Rita', role: 'Corresponsável' },
    ];
    const grouped = splitEventResponsibles({ responsiblesRel: links } as CronogramaEvent);
    expect(grouped.responsibles.map((p) => p.label)).toEqual(['Ana', 'Rita']);
    expect(grouped.guests.map((p) => p.label)).toEqual(['José']);
  });
});
describe('Fenasoja AI • voz e datas civis', () => {
  it('interpreta períodos e datas sem inferir o ano errado', () => {
    const day = '2026-12-31';
    expect(civil(new Date('2027-01-01T02:59:59.999Z'))).toEqual({ date: day, time: '23:59' });
    expect(resolveDay('amanhã', day)).toBe('2027-01-01');
    expect(resolveDay('depois de amanhã', day)).toBe('2027-01-02');
    expect(resolveDay('vinte e nove de fevereiro de dois mil e vinte e oito', day)).toBe('2028-02-29');
    expect(resolveDay('31/02/2027', day)).toBe('');
    expect(resolveDay('primeiro de janeiro', day)).toBe(add(day, 1));
    expect(parseTimes('das três às quatro').ambiguous).toBe(true);
    expect(parseTimes('amanhã das 3h às 4h', {}, undefined, true).ambiguous).toBe(true);
    expect(parseTimes('das quinze e quarenta e cinco às dezesseis e vinte e cinco')).toMatchObject({
      start: '15:45',
      end: '16:25',
    });
    expect(parseTimes('das três às quatro da tarde')).toMatchObject({ start: '15:00', end: '16:00' });
    expect(parseTimes('começa às três e meia', { start: '15:00', end: '16:00' }).start).toBe('15:30');
    expect(parseTimes('até quatro e meia', { start: '15:30', end: '16:00' }, 'end').end).toBe('16:30');
  });
  it('fala a transição entre turnos, meio-dia e meia-noite', () => {
    expect(speakRange('15:30', '16:30')).toBe('das três e meia às quatro e meia da tarde');
    expect(speakRange('17:00', '18:00')).toBe('das cinco da tarde às seis da noite');
    expect(speakRange('12:00', '13:00')).toBe('do meio-dia à uma da tarde');
    expect(speakRange('00:00', '01:00')).toBe('da meia-noite à uma da madrugada');
    expect(speakRange('11:00', '12:30')).toBe('das onze da manhã ao meio-dia e meia');
  });
  it('lê números sem mudar a unidade nem a precisão', () => {
    expect(spokenLot('lote cento e quatro do Pavilhão treze')).toBe('lote 104 do pavilhao 13');
    expect(speak('P13 · 15h30 · 7,5%')).toBe(
      'Pavilhão treze · três e meia da tarde · sete vírgula cinco por cento',
    );
    expect(percent(4, 15)).toBe('26,7%');
    expect(() => percent(0, 0)).toThrow();
    expect(speak(money(123401))).toContain('1.234 reais e um centavo');
    expect(money(Number.MAX_SAFE_INTEGER)).toMatch(/,91$/);
  });
  it('espera pausas, não consulta parciais e descarta finais duplicados', () => {
    vi.useFakeTimers();
    const send = vi.fn();
    const parts = new Segments(() => ({ turn: 'a', clean: true, said: '' }), vi.fn(), send);
    expect(incomplete('amanhã das quinze…')).toBe(true);
    expect(joinSegments('amanhã das quinze', 'das quinze às dezesseis')).toBe(
      'amanhã das quinze às dezesseis',
    );
    parts.start();
    parts.read('amanhã', false);
    vi.advanceTimersByTime(800);
    parts.read('amanhã das quinze', true);
    vi.advanceTimersByTime(1700);
    expect(send).not.toHaveBeenCalled();
    parts.read('às dezesseis', true);
    vi.advanceTimersByTime(420);
    parts.read('às dezesseis', true);
    parts.reset();
    vi.advanceTimersByTime(2500);
    expect(send.mock.calls).toEqual([[{ text: 'amanhã das quinze às dezesseis', turn: 'a', clean: true }]]);
  });
  it('bloqueia eco, comandos antigos e uma confirmação sem detecção local', () => {
    vi.useFakeTimers();
    let turn = 'a',
      clean = false;
    const send = vi.fn(),
      said = 'Ficou a revisão final. Posso criar?';
    const parts = new Segments(() => ({ turn, clean, said }), vi.fn(), send);
    expect(looksLikeEcho('posso criar', said)).toBe(true);
    parts.start();
    parts.read('Posso criar?', true);
    vi.advanceTimersByTime(500);
    clean = true;
    parts.start();
    parts.read('Pode criar', true);
    turn = 'b';
    vi.advanceTimersByTime(500);
    expect(send).not.toHaveBeenCalled();
    parts.read('Confirmo.', true);
    vi.advanceTimersByTime(500);
    expect(send.mock.calls[0][0].clean).toBe(false);
    expect(confirms('Sim, mas troca pra sexta')).toBe(false);
    expect(confirms('Pode criar.')).toBe(true);
  });
});
describe('Fenasoja AI • contrato e autorização', () => {
  const envelope = { version: 1, turnId: crypto.randomUUID(), orgId: null };
  const response = {
    version: 1,
    turnId: envelope.turnId,
    status: 'answered',
    text: 'ok',
    spokenText: 'ok',
    source: 'Agenda',
    actions: [],
    asOf: new Date().toISOString(),
  };
  it('rejeita campos de privilégio, conteúdo de voz livre e comandos arbitrários', () => {
    for (const command of [
      { kind: 'execute', rpc: 'x' },
      { kind: 'confirm', partial: true },
      { kind: 'speak', text: 'texto livre' },
      { kind: 'action', action: 'sell' },
    ])
      expect(requestSchema.safeParse({ ...envelope, command }).success).toBe(false);
    expect(requestSchema.safeParse({ ...envelope, role: 'admin', command: { kind: 'hello' } }).success).toBe(
      false,
    );
    expect(responseSchema.safeParse({ ...response, destination: 'https://exemplo.invalid' }).success).toBe(
      false,
    );
    expect(responseSchema.safeParse({ ...response, status: 'created' }).success).toBe(false);
    expect(
      responseSchema.safeParse({ ...response, status: 'denied', localReading: 'recusado' }).success,
    ).toBe(false);
  });
  it('exige listas completas, sem valores privados, iguais à soma dos grupos', () => {
    const group = { label: 'Quadra R', count: 2, names: ['Lote 72', 'Lote 73'] };
    const inventory = {
      type: 'inventory',
      title: 'Expo Rural',
      status: 'SOLD',
      total: 2,
      food: 0,
      modules: 0,
      commercial: 10,
      groups: [group],
    };
    const valid = (card: unknown) => responseSchema.safeParse({ ...response, card }).success;
    expect(valid(inventory)).toBe(true);
    for (const patch of [
      { status: 'AVAILABLE' },
      { commercial: 1 },
      { food: 3 },
      { food: 2, modules: 1 },
      { total: 1 },
      { groups: [{ ...group, names: ['Lote 72'] }] },
      { groups: [{ ...group, price: 30 }] },
      { groups: [group, group], total: 4 },
    ])
      expect(valid({ ...inventory, ...patch })).toBe(false);
  });
  it('permite metragens decimais, exige contagem inteira e fração válida', () => {
    const progress = {
      type: 'progress',
      numerator: 568.78,
      denominator: 1300.41,
      unit: 'm²',
      fields: [],
      complete: true,
      title: 'Expo Rural',
    };
    expect(responseSchema.safeParse({ ...response, card: progress }).success).toBe(true);
    for (const patch of [{ unit: 'espaços' }, { denominator: 0 }, { complete: false }, { numerator: 1400 }])
      expect(responseSchema.safeParse({ ...response, card: { ...progress, ...patch } }).success).toBe(false);
  });
  it('recusa turno incorreto e perda de autorização antes de exibir o cartão', async () => {
    const ctrl = new AbortController();
    const client = transport(
      async () => Response.json(response),
      null,
      () => undefined,
    );
    await expect(
      client.send({ kind: 'hello' }, undefined, ctrl.signal, crypto.randomUUID()),
    ).rejects.toMatchObject({ reason: 'contract' });
    const denied = transport(
      async () => new Response(null, { status: 403 }),
      null,
      () => undefined,
    );
    await expect(denied.check('a'.repeat(30), ctrl.signal)).rejects.toMatchObject({ reason: 'scope' });
  });
});
