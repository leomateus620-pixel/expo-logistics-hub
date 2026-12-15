import { afterEach, expect, it, vi } from 'vitest';
import { offerDaily } from './dailyDelivery';
import { preferences } from './preferences';
import { transport, type AssistantFetch } from './transport';

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});
function attempt(post: AssistantFetch, active = () => true, signal = new AbortController().signal) {
  vi.spyOn(document, 'hasFocus').mockReturnValue(true);
  vi.stubGlobal('BroadcastChannel', undefined);
  const api = transport(post, null, () => undefined);
  const show = vi.fn();
  return { show, result: offerDaily('owner.org', api, preferences('owner'), signal, active, show) };
}
function prepared(turnId: string) {
  return Response.json({
    version: 1,
    asOf: new Date().toISOString(),
    turnId,
    status: 'answered',
    voice: false,
    source: 'Fenasoja AI',
    text: 'Resumo preparado.',
    spokenText: 'Resumo preparado.',
    actions: [],
    context: 'x'.repeat(96),
  });
}
it('abandona a reserva se a rota mudou durante o preparo', async () => {
  const steps: string[] = [];
  let active = true;
  const { result, show } = attempt(
    async ({ command, turnId }) => {
      if (command.kind !== 'daily') throw Error();
      steps.push(command.step);
      active = false;
      return command.step === 'prepare' ? prepared(turnId) : new Response(null, { status: 204 });
    },
    () => active,
  );
  await result;
  expect(steps).toEqual(['prepare', 'abandon']);
  expect(show).not.toHaveBeenCalled();
});
it('não repete o consumo quando se perde a resposta, mesmo com Web Locks', async () => {
  const steps: string[] = [];
  vi.stubGlobal('navigator', {
    locks: { request: async (_: string, _opts: unknown, work: (lock: object) => Promise<void>) => work({}) },
  });
  const { result, show } = attempt(async ({ command, turnId }) => {
    if (command.kind !== 'daily') throw Error();
    steps.push(command.step);
    if (command.step === 'prepare') return prepared(turnId);
    throw Error('conexão encerrada');
  });
  await result;
  expect(steps).toEqual(['prepare', 'consume']);
  expect(show).not.toHaveBeenCalled();
});
it('uma reunião ou o logout impede o preparo', async () => {
  const post = vi.fn<AssistantFetch>();
  vi.stubGlobal('navigator', {
    locks: { query: async () => ({ held: [{ name: 'fenasoja-agenda-meeting-capture' }] }) },
  });
  await attempt(post).result;
  vi.unstubAllGlobals();
  await attempt(post, () => true, AbortSignal.abort()).result;
  expect(post).not.toHaveBeenCalled();
});
