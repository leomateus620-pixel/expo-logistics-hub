import type { Texture } from 'three';
import type { RootState } from '@react-three/fiber';
import type { CommercialMapTree } from '../data/commercialTrees';
import type { createUltraSession, UltraStatus } from '../state/parkSession';
import type { MapEntity } from '../types';
import type { CommercialMapQualityTier } from '../utils/viewport';

export interface ParkView {
  presenting: boolean;
  exterior: boolean;
  treesVisible: boolean;
  leafAtlas: Texture | null;
  tier: CommercialMapQualityTier;
  trees: readonly CommercialMapTree[];
  surfaces: readonly MapEntity[];
}

export interface Request {
  session: ReturnType<typeof createUltraSession>;
  get(): RootState;
  signal: AbortSignal;
  view(): ParkView;
  report(status: UltraStatus): void;
  fail(reason: 'context' | 'device' | 'asset'): void;
}

export interface UltraRuntime {
  frame(): void;
  resume(): void;
}
