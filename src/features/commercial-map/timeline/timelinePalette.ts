import type { Stock } from './timeline';
import { STATUS_CONFIG } from '../constants';
import { EXTERNAL_LOT_PALETTE } from '../utils/externalLotPresentation';

export function stockColor(status: Stock) {
  switch (status) {
    case 'UNKNOWN':
      return '#aba99e';
    case 'AVAILABLE':
      return EXTERNAL_LOT_PALETTE.grass;
    case 'SALE_OPEN':
      return EXTERNAL_LOT_PALETTE.open;
    case 'SOLD':
      return EXTERNAL_LOT_PALETTE.sold;
    default:
      return STATUS_CONFIG[status].color;
  }
}
