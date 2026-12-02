import { PUBLIC_MAP_CANONICAL_ORIGIN } from './publicMapHost';

export const PARK_QR_PATH = '/q/';
export const PARK_QR_CODE = /^[a-f0-9]{32}$/;
export const parkQrUrl = (code: string) => PUBLIC_MAP_CANONICAL_ORIGIN + PARK_QR_PATH + code;
