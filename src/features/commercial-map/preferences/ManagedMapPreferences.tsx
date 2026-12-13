import { useLayoutEffect, useState, type ReactNode } from 'react';
import { Button } from '@/components/ui/button';
import { CommercialMapBootLoader } from '../components/CommercialMapBootLoader';
import { lightSelection } from '../state/lightClock';
import { readParkPreferences } from '../state/parkAppearance';
import { useCommercialMapStore } from '../state/useCommercialMapStore';
import { MapPreferencesContext, type MapPreferences } from './mapPreferences';
import { useMapPreferences } from './useMapPreferences';

export function ManagedMapPreferences({ children }: { children: ReactNode }) {
  const { query } = useMapPreferences();
  const [visit, setVisit] = useState<MapPreferences>();
  useLayoutEffect(() => {
    if (visit || !query.data || (!query.isFetchedAfterMount && !query.isPaused)) return;
    const settings = query.data;
    useCommercialMapStore.setState({
      appearance: settings.appearance, qualityPreference: settings.quality,
      reducedGraphics: settings.quality === 'fluidity',
      ...lightSelection('opening'), rainModeActive: false, hydrologicalModeActive: false,
    });
    setVisit(settings);
  }, [query.data, query.isFetchedAfterMount, query.isPaused, visit]);
  useLayoutEffect(() => () => {
    const local = readParkPreferences();
    useCommercialMapStore.setState({ ...local, reducedGraphics: local.qualityPreference === 'fluidity',
      ...lightSelection('opening'), rainModeActive: false, hydrologicalModeActive: false });
  }, []);
  if (visit) return <MapPreferencesContext.Provider value={visit}>{children}</MapPreferencesContext.Provider>;
  if (query.isError || query.isPaused) return <main className="grid min-h-[40vh] place-content-center gap-3 p-6" role="alert">
    <p>Não foi possível carregar suas preferências do mapa.</p>
    <Button onClick={() => void query.refetch()}>Tentar novamente</Button>
  </main>;
  return <CommercialMapBootLoader force />;
}
