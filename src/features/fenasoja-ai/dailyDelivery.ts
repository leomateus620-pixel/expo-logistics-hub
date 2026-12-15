import { otherCaptureActive } from '@/lib/microphone';
import type { Answer, Transport } from './transport';
import type { Preferences } from './preferences';

const presented = new Set<string>();
const channel = 'fenasoja-ai:daily:v1';
const eligible = () =>
  document.visibilityState === 'visible' &&
  document.hasFocus() &&
  !document.querySelector(
    '[role="dialog"][data-state="open"],[role="alertdialog"][data-state="open"],dialog[open],[aria-modal="true"],[role="menu"][data-state="open"],[role="listbox"][data-state="open"],[data-radix-popper-content-wrapper]',
  );

export function firstFrame(id: string) {
  if (presented.has(id)) return false;
  if (presented.size >= 32) presented.delete(presented.values().next().value!);
  presented.add(id);
  return true;
}

// Locks only reduce duplicate HTTP calls. No local state authorizes an opening.
export async function offerDaily(
  owner: string,
  api: Transport,
  options: Preferences,
  signal: AbortSignal,
  active: () => boolean,
  show: (item: Answer) => void,
) {
  const actor = owner.split('.')[0];
  let bus: BroadcastChannel | undefined;
  let elsewhere = false;
  const live = () => !signal.aborted && !elsewhere && active() && eligible();
  const attempt = async () => {
    if (!live() || (await otherCaptureActive()) || !live()) return;
    const response = await api.send(
      { kind: 'daily', step: 'prepare', regional: options.regional, neutral: options.neutral },
      undefined,
      signal,
      crypto.randomUUID(),
    );
    if (response.status !== 'answered' || !response.context || response.card) return;
    if (!live() || (await otherCaptureActive()) || !live()) {
      await api.mark('abandon', response.context);
      return;
    }
    const item = await api.send(
      { kind: 'daily', step: 'consume' },
      response.context,
      signal,
      crypto.randomUUID(),
    );
    if (item.status !== 'answered' || item.card?.type !== 'daily' || !item.context || !live()) return;
    show(item);
    bus?.postMessage(actor);
  };
  try {
    try {
      bus = new BroadcastChannel(channel);
      bus.onmessage = (event) => {
        if (event.data === actor) elsewhere = true;
      };
    } catch {
      /* storage restricted */
    }
    if (!navigator.locks?.request) return await attempt();
    let entered = false;
    try {
      await navigator.locks.request(channel + ':' + actor, { ifAvailable: true }, async (lock) => {
        if (!lock) return;
        entered = true;
        await attempt();
      });
    } catch {
      // A browser may deny a lock. Never retry a consume whose response was lost.
      if (!entered) await attempt();
    }
  } finally {
    bus?.close();
  }
}
