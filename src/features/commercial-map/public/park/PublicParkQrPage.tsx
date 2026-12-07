import { useEffect, useState } from 'react';
import { useParams } from 'react-router-dom';
import { PUBLIC_PARK_URL } from '../publicMapHost';
import { normalizeParkQrCode, PARK_QR_RETRY_DELAYS_MS } from '../publicParkQr';
import { resolveParkQr } from './parkData';
import brand from './fenasoja.webp';

export default function PublicParkQrPage() {
  const code = normalizeParkQrCode(useParams().code);
  const [state, setState] = useState<'checking' | 'expired' | 'missing' | 'unavailable'>('checking');
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    document.title = 'QR Code do Parque Completo · Fenasoja';
    if (!code) {
      setState('missing');
      return;
    }
    const controller = new AbortController();
    let timer: number | undefined;
    setState('checking');
    // Sinal fraco é comum para quem escaneia no parque: repete antes de desistir.
    const check = (retry: number) => {
      void resolveParkQr(code, controller.signal).then((status) => {
        if (controller.signal.aborted) return;
        if (status === 'active') window.location.replace(PUBLIC_PARK_URL);
        else setState(status ?? 'missing');
      }).catch(() => {
        if (controller.signal.aborted) return;
        const delay = PARK_QR_RETRY_DELAYS_MS[retry];
        if (delay === undefined) setState('unavailable');
        else timer = window.setTimeout(() => check(retry + 1), delay);
      });
    };
    check(0);
    const recheckRestoredPage = (event: PageTransitionEvent) => {
      if (event.persisted) setAttempt((n) => n + 1);
    };
    window.addEventListener('pageshow', recheckRestoredPage);
    return () => {
      controller.abort();
      window.clearTimeout(timer);
      window.removeEventListener('pageshow', recheckRestoredPage);
    };
  }, [attempt, code]);

  return (
    <main className="grid min-h-dvh place-items-center bg-[#f4f7f2] p-5 text-[#152f25]">
      <section className="grid w-full max-w-sm justify-items-center gap-4 rounded-2xl border border-[#ccdad0] bg-white p-7 text-center">
        <img src={brand} className="h-12 w-12" alt="Fenasoja" />
        <h1 className="text-xl font-bold" aria-live="polite">{{
          checking: 'Verificando QR Code…',
          expired: 'Este QR Code expirou',
          missing: 'QR Code não encontrado',
          unavailable: 'QR Code temporariamente indisponível',
        }[state]}</h1>
        {state !== 'checking' && <a className="rounded-lg bg-[#1b6042] px-4 py-3 font-semibold text-white" href={PUBLIC_PARK_URL}>Abrir Parque Completo</a>}
        {state === 'unavailable' && <button type="button" className="min-h-11 px-4 underline" onClick={() => setAttempt((n) => n + 1)}>Tentar novamente</button>}
      </section>
    </main>
  );
}
