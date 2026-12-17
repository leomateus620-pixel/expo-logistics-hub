import type { CommercialPhase, CommercialStatus, MapClassification, MapLayer, VerificationStatus } from './types';

export const MAP_REFERENCE_WIDTH = 120;
/** Park-only crop of the official 2026 PDF: 5,500 x 4,150 PDF points. */
export const MAP_REFERENCE_HEIGHT = 90.545455;
export const OFFICIAL_REFERENCE_IMAGE = '/maps/fenasoja-oficial-2026-park.webp';

/** Shared visible top of the textured open-ground presentation, never cadastral height. */
export const OPEN_GROUND_PRESENTATION_HEIGHT = 0.026;
/** Continuous environment ground below semantic natural-field picking areas. */
export const COMMERCIAL_MAP_GROUND_ELEVATION = -0.08;
/** Shared top of the continuous concrete apron along Rua Argentina. */
export const PAVILION_COURT_ELEVATION = 0.068;

export const ROAD_MATERIAL_COLORS = {
  asphalt: '#4b5054',
  pedestrian: '#b8ad99',
  curb: '#dfe2e0',
  gutter: '#34393d',
  selected: '#596168',
  selectionGlow: '#c9d1d5',
  selectionEdge: '#f4d676',
  match: '#93a4ad',
} as const;

export const ROAD_SURFACE_PROFILE = {
  textureSize: 96,
  asphaltTextureBase: 228,
  asphaltGrainAmplitude: 10,
  asphaltRoughness: 0.98,
  asphaltBumpScale: 0.008,
} as const;

export const NATURAL_ROAD_SURFACES = {
  asphalt: '#616669',
  asphaltRoughness: 0.89,
  pedestrian: '#b9b5a9',
} as const;

export const CLASSIFICATION_LABELS: Record<MapClassification, string> = {
  FOOD_POINT: 'Ponto de alimentação',
  SELLABLE_LOT: 'Lote comercial',
  INTERNAL_STAND: 'Estande interno',
  QUADRA: 'Quadra',
  PAVILION: 'Pavilhão',
  BUILDING: 'Edificação permanente',
  RESTAURANT: 'Restaurante',
  FOOD_AREA: 'Área de alimentação',
  RESTROOM: 'Sanitário / fraldário',
  CHEMICAL_RESTROOM: 'Banheiro químico',
  GATE: 'Portão',
  PARKING: 'Estacionamento',
  ROAD: 'Rua / circulação veicular',
  PEDESTRIAN_PATH: 'Circulação de pedestres',
  GREEN_AREA: 'Área verde',
  TREE: 'Árvore',
  WATER: 'Lago / água',
  ADMINISTRATION: 'Administração',
  SECURITY: 'Segurança pública',
  EMERGENCY: 'Emergência / primeiros socorros',
  SERVICE: 'Estrutura de serviço',
  ATTRACTION: 'Atração / área de visitantes',
  EVENT_VENUE: 'Arena / espaço de eventos',
  LIVESTOCK_AREA: 'Área pecuária',
  RURAL_EXHIBITION: 'Exporural',
  RESTRICTED_AREA: 'Área restrita',
  LANDMARK: 'Marco de referência',
  OTHER: 'Estrutura a classificar',
};

export const VERIFICATION_LABELS: Record<VerificationStatus, string> = {
  DRAFT: 'Rascunho',
  NEEDS_REVIEW: 'Precisa de revisão',
  VERIFIED: 'Verificado',
  ARCHIVED: 'Arquivado',
};

export const STATUS_CONFIG: Record<CommercialStatus, {
  label: string;
  shortLabel: string;
  color: string;
  surface: string;
  border: string;
  symbol: string;
  description: string;
}> = {
  AVAILABLE: {
    label: 'Disponível', shortLabel: 'Disponível', color: '#22c55e', surface: '#dcfce7', border: '#15803d', symbol: '✓',
    description: 'Lote liberado para proposta comercial.',
  },
  RESERVED: {
    label: 'Reservado', shortLabel: 'Reservado', color: '#f59e0b', surface: '#fef3c7', border: '#b45309', symbol: '◷',
    description: 'Reserva ativa com prazo de expiração.',
  },
  IN_NEGOTIATION: {
    label: 'Em negociação', shortLabel: 'Negociação', color: '#0ea5e9', surface: '#e0f2fe', border: '#0369a1', symbol: '⇄',
    description: 'Negociação comercial em andamento.',
  },
  SALE_OPEN: {
    label: 'Venda em aberto', shortLabel: 'Em aberto', color: '#eab308', surface: '#fef9c3', border: '#a16207', symbol: '✎',
    description: 'Venda registrada aguardando confirmação da assinatura do contrato.',
  },
  SOLD: {
    label: 'Vendido', shortLabel: 'Vendido', color: '#2563eb', surface: '#dbeafe', border: '#1e40af', symbol: '◆',
    description: 'Contrato assinado confirmado por usuário autorizado.',
  },
  BLOCKED: {
    label: 'Bloqueado', shortLabel: 'Bloqueado', color: '#dc2626', surface: '#fee2e2', border: '#991b1b', symbol: '⌧',
    description: 'Lote bloqueado por decisão administrativa.',
  },
  CEDED: {
    label: 'Espaço cedido', shortLabel: 'Cedido', color: '#ee5251', surface: '#fff0ed', border: '#942c32', symbol: '◇',
    description: 'Espaço destinado por cessão, sem valor comercial.',
  },
  UNAVAILABLE: {
    label: 'Indisponível', shortLabel: 'Indisponível', color: '#64748b', surface: '#e2e8f0', border: '#475569', symbol: '—',
    description: 'Espaço fora do fluxo comercial.',
  },
};

/** Paleta canônica das quatro fases comerciais (projeção de STATUS_CONFIG). */
export const COMMERCIAL_PHASES: readonly CommercialPhase[] = ['AVAILABLE', 'SALE_OPEN', 'SOLD', 'BLOCKED', 'CEDED'];

export const CLASSIFICATION_COLORS: Record<MapClassification, string> = {
  FOOD_POINT: '#916226',
  SELLABLE_LOT: '#3cab57',
  INTERNAL_STAND: '#62bd72',
  QUADRA: '#24543a',
  PAVILION: '#56616e',
  BUILDING: '#7b746b',
  RESTAURANT: '#ee7b22',
  FOOD_AREA: '#f0b429',
  RESTROOM: '#1d74aa',
  CHEMICAL_RESTROOM: '#168eb8',
  GATE: '#f4cd21',
  PARKING: '#d4b985',
  ROAD: ROAD_MATERIAL_COLORS.asphalt,
  PEDESTRIAN_PATH: ROAD_MATERIAL_COLORS.pedestrian,
  GREEN_AREA: '#75bf48',
  TREE: '#3c8b42',
  WATER: '#6fb6cf',
  ADMINISTRATION: '#cf8e76',
  SECURITY: '#313a3c',
  EMERGENCY: '#e63946',
  SERVICE: '#497c77',
  ATTRACTION: '#72a8b5',
  EVENT_VENUE: '#f28c1b',
  LIVESTOCK_AREA: '#d9c06a',
  RURAL_EXHIBITION: '#6fba43',
  RESTRICTED_AREA: '#c05b52',
  LANDMARK: '#b48bcb',
  OTHER: '#91a291',
};

export const DEFAULT_REFERENCE_LAYERS: MapLayer[] = [
  ['quadras', 'Quadras', '#24543a', 5],
  ['commercial', 'Lotes comerciais', '#38a553', 10],
  ['pavilions', 'Pavilhões', '#5d6874', 20],
  ['structures', 'Estruturas permanentes', '#827b72', 30],
  ['food', 'Alimentação', '#ee7b22', 40],
  ['restrooms', 'Banheiros', '#1ba8c7', 50],
  ['safety', 'Emergência e segurança', '#d83c45', 60],
  ['gates', 'Portões', '#f4cd21', 70],
  ['parking', 'Estacionamentos', '#c9ad79', 80],
  ['circulation', 'Ruas e circulação', ROAD_MATERIAL_COLORS.asphalt, 90],
  ['green', 'Áreas verdes', '#6fb846', 100],
  ['exporural', 'Exporural e pecuária', '#69ae42', 120],
  ['reference', 'Referência oficial 2026', '#94a3b8', 130],
].map(([key, name, color, sortOrder]) => ({
  id: `reference:${key}`,
  projectId: 'reference:fenasoja-2026',
  key: String(key),
  name: String(name),
  description: null,
  color: String(color),
  opacity: key === 'reference' ? 0.34 : 1,
  isVisible: true,
  isLocked: key === 'reference',
  sortOrder: Number(sortOrder),
}));

export const CAMERA_PRESETS = {
  overview: { label: 'Visão geral', position: [0, 96, 108] as const, target: [0, 0, 1] as const },
  top: { label: 'Vista superior', position: [0, 142, 0.1] as const, target: [0, 0, 0] as const },
  isometric: { label: 'Isométrica', position: [82, 76, 88] as const, target: [2, 0, 2] as const },
  commercial: { label: 'Área comercial', position: [-1, 49, 47] as const, target: [-4, 0, 2] as const },
  pavilions: { label: 'Pavilhões', position: [-22, 42, 58] as const, target: [-14, 0, 24] as const },
  parking: { label: 'Estacionamentos', position: [47, 58, 35] as const, target: [37, 0, 24] as const },
  gates: { label: 'Portões', position: [3, 100, 105] as const, target: [0, 0, 3] as const },
  exporural: { label: 'Visão geral da Exporural', position: [58, 42, 16] as const, target: [27.5, 0, -22.6] as const },
  'quadra-r': { label: 'Quadra R', position: [48, 27, 4] as const, target: [28, 0, -17.2] as const },
  'quadra-s': { label: 'Quadra S', position: [49, 26, -8] as const, target: [34, 0, -32.1] as const },
  // Stable key retained for saved UI state; the target no longer represents B36/Palco Semear.
  semear: { label: 'Extremo leste da Exporural', position: [62, 18, -7] as const, target: [52.4, 0, -22.6] as const },
};

export const MAP_CAPABILITIES = [
  'map.view',
  'map.edit',
  'map.edit_geometry',
  'map.manage_lots',
  'map.manage_sales',
  'map.manage_contracts',
  'map.manage_layers',
  'map.admin',
] as const;
