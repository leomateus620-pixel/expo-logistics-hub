import { useEffect, useRef, useState, type FormEvent } from 'react';
import { ChevronDown, Settings } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from '@/components/ui/dialog';
import { Switch } from '@/components/ui/switch';
import { PARK_APPEARANCES, PARK_QUALITY_CHOICES } from '../state/parkAppearance';
import type { MapPreferences } from './mapPreferences';
import { useMapPreferences } from './useMapPreferences';

const extras = [
  ['rain_enabled', 'Modo chuva'], ['night_enabled', 'Modo noturno'], ['hydrology_enabled', 'Rede hidrológica'],
] as const;

function PreferencesForm({ close }: { close: () => void }) {
  const { query, save } = useMapPreferences();
  const [changes, setChanges] = useState<Partial<MapPreferences>>({});
  const [saving, setSaving] = useState(false);
  const [failed, setFailed] = useState(false);
  const pending = useRef<AbortController>(undefined);
  useEffect(() => () => pending.current?.abort(), []);
  if (!query.data) return <div role="status">{query.isError || query.isPaused
    ? <><p>Não foi possível carregar suas preferências.</p><Button variant="outline" onClick={() => void query.refetch()}>Tentar novamente</Button></>
    : 'Carregando preferências…'}</div>;
  const draft = { ...query.data, ...changes };
  async function submit(event: FormEvent) {
    event.preventDefault();
    if (pending.current) return;
    const controller = new AbortController();
    pending.current = controller;
    setFailed(false);
    setSaving(true);
    try {
      await save(draft, controller.signal);
      if (!controller.signal.aborted) close();
    } catch {
      if (!controller.signal.aborted) setFailed(true);
    } finally {
      pending.current = undefined;
      if (!controller.signal.aborted) setSaving(false);
    }
  }
  return <form className="flex min-h-0 flex-col gap-4" onSubmit={submit}>
    <fieldset className="grid min-h-0 gap-4 overflow-y-auto px-1" disabled={saving}>
      <label className="grid gap-1 text-sm font-medium">Qualidade ao abrir
        <select className="h-11 rounded-md border bg-background px-3" value={draft.quality} onChange={event => setChanges({ ...changes, quality: event.target.value as MapPreferences['quality'] })}>
          {Object.entries(PARK_QUALITY_CHOICES).map(([key, label]) => <option key={key} value={key}>{label}</option>)}
        </select>
      </label>
      <label className="grid gap-1 text-sm font-medium">Cor do mapa
        <select className="h-11 rounded-md border bg-background px-3" value={draft.appearance} onChange={event => setChanges({ ...changes, appearance: event.target.value as MapPreferences['appearance'] })}>
          {Object.entries(PARK_APPEARANCES).map(([key, label]) => <option key={key} value={key}>{label}</option>)}
        </select>
      </label>
      <fieldset><legend className="mb-1 text-sm font-semibold">Recursos para carregar</legend>
        {extras.map(([key, label]) => <label key={key} htmlFor={'map-pref-' + key} className="flex min-h-11 cursor-pointer items-center justify-between gap-4 border-b text-sm">
          {label}<Switch id={'map-pref-' + key} checked={draft[key]} onCheckedChange={enabled => setChanges({ ...changes, [key]: enabled })} />
        </label>)}
      </fieldset>
    </fieldset>
    {failed && <p role="alert" className="text-sm text-destructive">Não foi possível confirmar o salvamento. Verifique a conexão e tente novamente.</p>}
    <DialogFooter><Button type="submit" disabled={saving || query.isFetching}>{saving ? 'Salvando…' : 'Salvar preferências'}</Button></DialogFooter>
  </form>;
}

export function MapPreferencesDialog() {
  const [open, setOpen] = useState(false);
  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <button
          type="button"
          className="portal-map-preferences"
          aria-label="Configurar Mapa Comercial"
        >
          <span className="portal-map-preferences__icon" aria-hidden="true">
            <Settings size={20} strokeWidth={1.9} />
          </span>
          Configurar mapa
          <ChevronDown
            size={15}
            aria-hidden="true"
            className={open ? "rotate-180" : ""}
          />
        </button>
      </DialogTrigger>
      <DialogContent className="portal-map-preferences-dialog">
        <DialogHeader>
          <DialogTitle>Preferências do Mapa Comercial</DialogTitle>
          <DialogDescription>
            Escolha como o mapa abre na sua conta, no computador e no celular.
          </DialogDescription>
        </DialogHeader>
        <PreferencesForm close={() => setOpen(false)} />
      </DialogContent>
    </Dialog>
  );
}
