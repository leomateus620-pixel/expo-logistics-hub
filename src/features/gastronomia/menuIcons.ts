// Lucide's 24 px grid keeps the silhouettes legible in the park's compact navigation.
// Each instrument has one moving part that also reads at rest.
import { createLucideIcon } from 'lucide-react';

export const SupplierIcon = createLucideIcon('GastroSupplier', [
  [
    'path',
    {
      d: 'M3 9 5 4h14l2 5M4 12v8h16v-8M3 9c0 3 4 3 4.5 0 .5 3 4 3 4.5 0 .5 3 4 3 4.5 0 .5 3 4.5 3 4.5 0',
      key: 'stall',
    },
  ],
  ['path', { d: 'M8 20v-5h4v5m3-4h2', className: 'gastro-icon-detail', key: 'counter' }],
]);
export const RentalIcon = createLucideIcon('GastroRental', [
  ['path', { d: 'M3 4h12v5M3 4v15h6M7 8h4m-4 4h2', key: 'agreement' }],
  [
    'path',
    {
      d: 'M19.5 11a3 3 0 0 0-4.1 4.1L11 19.5V22h3v-2h2v-2l1.3-1.3a3 3 0 0 0 2.2-5.7Z',
      className: 'gastro-icon-detail',
      key: 'key',
    },
  ],
]);
export const ParkPointIcon = createLucideIcon('GastroParkPoint', [
  ['path', { d: 'm3 17 4 1 4-1m4 1 3-1 3 1v3l-4-1-5 1-5-1-4 1z', key: 'map' }],
  [
    'path',
    {
      d: 'M17 8c0 4-5 8-5 8S7 12 7 8a5 5 0 1 1 10 0Zm-5 0h.01',
      className: 'gastro-icon-detail',
      key: 'marker',
    },
  ],
]);
export const EnergyIcon = createLucideIcon('GastroEnergy', [
  ['rect', { x: '3', y: '4', width: '18', height: '16', rx: '3', key: 'meter' }],
  ['path', { d: 'M6 12a6 6 0 0 1 12 0M8 16h8', key: 'scale' }],
  ['path', { d: 'm12 12 3-4', className: 'gastro-icon-detail gastro-icon-needle', key: 'needle' }],
]);
export const SettlementIcon = createLucideIcon('GastroSettlement', [
  ['path', { d: 'M5 3h14v18l-3-2-4 2-4-2-3 2zM8 7h8m-8 4h4', key: 'receipt' }],
  ['path', { d: 'm12 14 2 2 4-5', className: 'gastro-icon-detail', key: 'verified' }],
]);
export const VoucherIcon = createLucideIcon('GastroVoucher', [
  ['path', { d: 'M3 6h18v4a2 2 0 0 0 0 4v4H3v-4a2 2 0 0 0 0-4zM16 7v2m0 3v1m0 3v1', key: 'ticket' }],
  ['path', { d: 'M7 9v3h4V9m-2 0v7', className: 'gastro-icon-detail', key: 'fork' }],
]);
export const BeverageIcon = createLucideIcon('GastroBeverage', [
  ['path', { d: 'M2 14h19l-2 6H4zM8 17h7', key: 'crate' }],
  [
    'path',
    { d: 'M5 14V9l2-3V3h3v3l2 3v5m1 0V9l2-3V4h3v2l2 3v5', className: 'gastro-icon-detail', key: 'bottles' },
  ],
]);
