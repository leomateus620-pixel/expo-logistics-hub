import { useEffect, useState } from 'react';
import { useMutation, useQuery } from '@tanstack/react-query';
import { Copy, Download, RotateCw } from 'lucide-react';
import { supabase } from '@/integrations/supabase/client';
import { toast } from '@/hooks/use-toast';
import { PUBLIC_PARK_URL } from './publicMapHost';
import { PARK_QR_PRINT_WIDTH, PARK_QR_RENDER, parkQrUrl } from './publicParkQr';

type ParkQr = { code: string; issuedAt: string; expiresAt: string; active: boolean };
type ParkQrRpc = {
  rpc: (
    name: 'park_qr_current' | 'park_qr_issue',
    args?: { _previous: string | null },
  ) => PromiseLike<{ data: ParkQr | null; error: { message: string } | null }>;
};
const qrDb = supabase as unknown as ParkQrRpc;
const expiresFormat = new Intl.DateTimeFormat('pt-BR', {
  dateStyle: 'long', timeStyle: 'short', timeZone: 'America/Sao_Paulo',
});

async function getParkQr() {
  const { data, error } = await qrDb.rpc('park_qr_current');
  if (error) throw error;
  return data;
}

export default function ParkQrPanel() {
  const current = useQuery({
    queryKey: ['public-park-sharing', 'qr'],
    queryFn: getParkQr,
    gcTime: 0,
    retry: false,
    refetchOnWindowFocus: 'always',
    refetchInterval: 30_000,
    meta: { persist: false },
  });
  const issue = useMutation({
    mutationFn: async (previous: string | null) => {
      const { error } = await qrDb.rpc('park_qr_issue', { _previous: previous });
      if (error) throw error;
    },
    onSuccess: () => current.refetch(),
  });
  const qr = current.isError ? null : current.data;
  const url = qr?.active ? parkQrUrl(qr.code) : null;
  const [png, setPng] = useState<{ url: string; image: string; print: string }>();
  const [renderFailed, setRenderFailed] = useState(false);
  const image = png?.url === url ? png.image : undefined;
  const print = png?.url === url ? png.print : undefined;

  useEffect(() => {
    if (!url) return;
    let mounted = true;
    setRenderFailed(false);
    void import('qrcode').then(({ toDataURL }) => Promise.all([
      toDataURL(url, { ...PARK_QR_RENDER, scale: 12 }),
      toDataURL(url, { ...PARK_QR_RENDER, width: PARK_QR_PRINT_WIDTH }),
    ])).then(([image, print]) => {
      if (mounted) setPng({ url, image, print });
    }).catch(() => { if (mounted) setRenderFailed(true); });
    return () => { mounted = false; };
  }, [url]);

  useEffect(() => {
    if (!qr?.active) return;
    const delay = Date.parse(qr.expiresAt) - Date.now();
    if (delay > 2_147_000_000) return;
    // This only refreshes the display. Expiry and all issuance use the server clock.
    const timer = window.setTimeout(() => void current.refetch(), Math.max(1_000, delay + 100));
    return () => window.clearTimeout(timer);
  }, [current.refetch, qr?.active, qr?.expiresAt]);

  const copy = async () => {
    if (!url) return;
    try {
      await navigator.clipboard.writeText(url);
      toast({ title: 'Link copiado' });
    } catch {
      toast({ title: 'Não foi possível copiar', description: 'Selecione o endereço do QR Code para copiar.', variant: 'destructive' });
    }
  };

  return <section className="public-map-qr" aria-label="QR Code do Parque Completo">
    <p>Destino <a href={PUBLIC_PARK_URL} target="_blank" rel="noreferrer">mapafenasoja.com/parque-completo</a></p>
    {current.isPending ? <p role="status">Consultando QR Code…</p> : current.isError ? <>
      <p role="alert">Não foi possível consultar o QR Code.</p>
      <button type="button" onClick={() => void current.refetch()}>Tentar novamente</button>
    </> : <>
      {qr && <p>{qr.active ? 'Válido até ' : 'Expirou em '}
        <time dateTime={qr.expiresAt}>{expiresFormat.format(new Date(qr.expiresAt))}</time> (horário de Brasília)
      </p>}
      {url ? <>
        {image ? <img src={image} alt="QR Code para abrir o Parque Completo" width={216} height={216} /> :
          <p role="status">{renderFailed ? 'Não foi possível gerar a imagem do QR Code.' : 'Preparando imagem…'}</p>}
        <input value={url} readOnly aria-label="Endereço do QR Code" onFocus={(event) => event.currentTarget.select()} />
        <div className="public-map-qr__actions">
          {print && <a download="fenasoja-parque-completo-qr.png" href={print}><Download aria-hidden="true" />Baixar PNG</a>}
          <button type="button" onClick={() => void copy()}><Copy aria-hidden="true" />Copiar link</button>
        </div>
      </> : <div className="public-map-qr__actions">
        <button type="button" disabled={issue.isPending} onClick={() => issue.mutate(qr?.code ?? null)}>
          <RotateCw aria-hidden="true" />{issue.isPending ? 'Emitindo…' : 'Emitir QR Code'}
        </button>
      </div>}
      {issue.isError && <p role="alert">Não foi possível emitir. A publicação precisa estar ativa.</p>}
    </>}
  </section>;
}
