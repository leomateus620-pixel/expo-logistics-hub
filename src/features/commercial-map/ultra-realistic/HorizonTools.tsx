import { useId } from 'react';
import { Binoculars, Compass, MapPinned, RotateCw, Waves } from 'lucide-react';
import { useStore } from 'zustand';
import { Switch } from '@/components/ui/switch';
import type { createUltraSession } from '../state/parkSession';
import { useCommercialMapStore } from '../state/useCommercialMapStore';

const points = ['N', 'NE', 'L', 'SE', 'S', 'SO', 'O', 'NO'];
const countries = { BR: 'Brasil', AR: 'Argentina' };

export function HorizonTools({ session }: { session: ReturnType<typeof createUltraSession> }) {
  const visible = useStore(session.store, s => s.markers);
  const direction = useStore(session.store, s => s.direction);
  const close = useCommercialMapStore(s => s.setActivePanel);
  const readout = useId();
  const guide = session.horizon;
  if (!guide) return null;

  const city = guide.directions[direction];
  const cities = guide.directions.map((item, index) => ({ ...item, index }))
    .sort((a, b) => a.name.localeCompare(b.name, 'pt-BR', { numeric: true }));
  const look = (azimuth?: number) => {
    session.store.setState({ markers: true });
    if (azimuth !== undefined) guide.river(azimuth);
    else guide.city(direction);
    close(null);
  };
  return <div className="park-horizon-settings">
    <div><MapPinned aria-hidden="true" />Cidades e fronteira
      <Switch checked={visible} aria-label="Cidades e fronteira"
        onCheckedChange={markers => session.store.setState({ markers })} />
    </div>
    <div className="horizon-orient">
      <select aria-label="Cidade no horizonte" aria-describedby={readout} value={direction}
        onChange={event => session.store.setState({ direction: Number(event.target.value) })}>
        {(['BR', 'AR'] as const).map(country =>
          <optgroup key={country} label={countries[country]}>
            {cities.map(item => item.country === country &&
              <option key={item.index} value={item.index}>{item.name}</option>)}
          </optgroup>)}
      </select>
      <button type="button" onClick={() => look()} aria-label={`Girar a vista para ${city.name}`}>
        <RotateCw aria-hidden="true" />Girar
      </button>
      <div className="horizon-direction" id={readout} role="status" aria-atomic="true">
        <i className={`horizon-flag is-${city.country}`} aria-hidden="true" />
        {countries[city.country]} · {city.distance} do parque
        <b>{Math.round(city.azimuth)%360}° {points[Math.round(city.azimuth/45)%8]}</b>
      </div>
    </div>
    <p><Waves aria-hidden="true" />Rio Uruguai</p>
    <div role="group" aria-label="Trechos visíveis da água a partir do parque">
      <button type="button" onClick={() => look(334)}><Binoculars aria-hidden="true" />Curva norte <b>334° · NO</b></button>
      <button type="button" onClick={() => look(292)}><Binoculars aria-hidden="true" />Curva oeste <b>292° · O</b></button>
    </div>
    <div role="group" aria-label="Direção da vista a partir do parque">
      <button type="button" onClick={() => look(328)}><Compass aria-hidden="true" />Porto Mauá <b>328° · NO</b></button>
      <button type="button" onClick={() => look(286)}><Compass aria-hidden="true" />Porto Vera Cruz <b>286° · O</b></button>
    </div>
  </div>;
}
