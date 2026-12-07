import { PUBLIC_MAP_CANONICAL_ORIGIN } from './publicMapHost';

export const PARK_QR_PATH = '/q/';
export const PARK_QR_CODE = /^[a-f0-9]{32}$/;
export const parkQrUrl = (code: string) => PUBLIC_MAP_CANONICAL_ORIGIN + PARK_QR_PATH + code;

/** Código canônico em minúsculas, ou null quando o texto não é um código. */
export function normalizeParkQrCode(value: string | null | undefined): string | null {
  const code = value?.trim().toLowerCase() ?? '';
  return PARK_QR_CODE.test(code) ? code : null;
}

/** Esperas entre novas tentativas automáticas quando a consulta falha por conexão. */
export const PARK_QR_RETRY_DELAYS_MS = [800, 2_000, 4_000];

/** Impressão: correção de erro alta o bastante para dobras e manchas de papel. */
export const PARK_QR_RENDER = {
  errorCorrectionLevel: 'Q', margin: 4,
  color: { dark: '#0a1610', light: '#ffffff' },
} as const;
export const PARK_QR_PRINT_WIDTH = 2048;
