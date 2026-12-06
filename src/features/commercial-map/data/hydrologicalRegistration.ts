import type { Coordinate } from '../types';

// Also used by the permanent tanks, entrance and rural well in the base map.
export const HYDROLOGICAL_REGISTRATION = [
  [0.0779550493, -0.000000633084162, -68.9292202],
  [0.00000243943617, 0.0779440006, -48.3707964],
  [0, 0, 1],
] as const;

export function hydrologicalPlanPointToWorldXZ([x, y]: Coordinate): Coordinate {
  const [a, b] = HYDROLOGICAL_REGISTRATION;
  return [a[0] * x + a[1] * y + a[2], b[0] * x + b[1] * y + b[2]];
}

export const RURAL_WELL_SOURCE = ['well-02', 1027.34, 447.20, 'POÇO 02'] as const;
