import { createContext, useContext } from 'react';
import type { ParkAppearance, ParkQualityPreference } from '../state/parkAppearance';

export interface MapPreferences {
  appearance: ParkAppearance;
  quality: ParkQualityPreference;
  rain_enabled: boolean;
  night_enabled: boolean;
  hydrology_enabled: boolean;
}

export const DEFAULT_MAP_PREFERENCES: MapPreferences = {
  appearance: 'warm-natural', quality: 'auto',
  rain_enabled: true, night_enabled: true, hydrology_enabled: true,
};

export const MapPreferencesContext = createContext(DEFAULT_MAP_PREFERENCES);
export const useMapFeatures = () => useContext(MapPreferencesContext);
