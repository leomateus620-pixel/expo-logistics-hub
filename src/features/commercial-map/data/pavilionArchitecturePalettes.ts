import type { PhotographedPavilionId } from './pavilionArchitecture2026';

export type PavilionArchitectureMaterialKey = 'wall' | 'accent' | 'roof' | 'trim' | 'dark' | 'glass' | 'green' | 'white' | 'platform' | 'metal' | 'brick' | 'cladding';
export type PavilionArchitecturePalette = Readonly<Record<PavilionArchitectureMaterialKey, string>>;

/** Albedo estimates under neutral light, not measured paint specifications. */
export const PAVILION_ARCHITECTURE_PALETTES: Readonly<Record<PhotographedPavilionId, PavilionArchitecturePalette>> = {
  B1: { wall: '#d9d9d3', accent: '#484b4d', roof: '#989d9c', trim: '#45494c', dark: '#626566', glass: '#424e4e', green: '#304d3a', white: '#e2e1db', platform: '#99978f', metal: '#62686b', brick: '#a65e4e', cladding: '#c6cac7' },
  B3: { wall: '#deddd3', accent: '#9b8352', roof: '#b09d88', trim: '#344e43', dark: '#686c6b', glass: '#3e4e4c', green: '#344e43', white: '#c8cbc4', platform: '#99968c', metal: '#868d88', brick: '#a9604c', cladding: '#b6b9b2' },
  B4: { wall: '#ddded7', accent: '#4d5150', roof: '#c7ba9f', trim: '#494e4e', dark: '#5b6061', glass: '#536362', green: '#354f42', white: '#c4c8c3', platform: '#96948a', metal: '#686e70', brick: '#dfdfd9', cladding: '#cab89f' },
  B5: { wall: '#deded8', accent: '#a29474', roof: '#b9b9af', trim: '#4e5353', dark: '#756f6b', glass: '#4f5a59', green: '#354f42', white: '#d6d8d1', platform: '#93938b', metal: '#7f8787', brick: '#dfdfda', cladding: '#afb5b9' },
  B6: { wall: '#dbdcd4', accent: '#585d5e', roof: '#bcbcb4', trim: '#4d5253', dark: '#696c6b', glass: '#3d4b4b', green: '#354f42', white: '#dfdfd6', platform: '#8f908b', metal: '#8f9795', brick: '#ac6750', cladding: '#a4aaa8' },
  B10: { wall: '#d6d5cb', accent: '#868682', roof: '#a9aaa4', trim: '#414043', dark: '#555454', glass: '#586865', green: '#31433c', white: '#e1e2dc', platform: '#97958d', metal: '#6d7071', brick: '#e1dfd6', cladding: '#c7c8c1' },
  B8: { wall: '#c8cbc7', accent: '#565957', roof: '#8e9494', trim: '#373e40', dark: '#555653', glass: '#454d4e', green: '#68774c', white: '#c5c3b6', platform: '#8d8a7d', metal: '#707875', brick: '#c6c9c6', cladding: '#c6ced0' },
};

export function resolvePavilionArchitecturePalette(id?: string): PavilionArchitecturePalette | null {
  return id && Object.prototype.hasOwnProperty.call(PAVILION_ARCHITECTURE_PALETTES, id)
    ? PAVILION_ARCHITECTURE_PALETTES[id as PhotographedPavilionId]
    : null;
}
