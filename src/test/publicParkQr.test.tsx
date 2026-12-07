import { act, render, screen } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { normalizeParkQrCode, PARK_QR_RETRY_DELAYS_MS, parkQrUrl } from '@/features/commercial-map/public/publicParkQr';

const resolveParkQr = vi.fn();
vi.mock('@/features/commercial-map/public/park/parkData', () => ({
  resolveParkQr: (...args: unknown[]) => resolveParkQr(...args),
}));
vi.mock('@/features/commercial-map/public/park/fenasoja.webp', () => ({ default: 'brand.webp' }));

import PublicParkQrPage from '@/features/commercial-map/public/park/PublicParkQrPage';

const CODE = '92571dfde29f4f03871ba12aedd93439';
const open = (code: string) => render(
  <MemoryRouter initialEntries={['/q/' + code]}>
    <Routes><Route path="/q/:code" element={<PublicParkQrPage />} /></Routes>
  </MemoryRouter>,
);
const flush = (ms = 0) => act(async () => { await vi.advanceTimersByTimeAsync(ms); });

describe('QR Code do Parque Completo', () => {
  beforeEach(() => { vi.useFakeTimers(); resolveParkQr.mockReset(); });
  afterEach(() => { vi.useRealTimers(); });

  it('aceita o código em maiúsculas e recusa textos que não são código', () => {
    expect(normalizeParkQrCode(CODE.toUpperCase())).toBe(CODE);
    expect(normalizeParkQrCode(' ' + CODE + ' ')).toBe(CODE);
    expect(normalizeParkQrCode(CODE.slice(1))).toBeNull();
    expect(normalizeParkQrCode('g'.repeat(32))).toBeNull();
    expect(normalizeParkQrCode(undefined)).toBeNull();
    expect(parkQrUrl(CODE)).toBe('https://mapafenasoja.com/q/' + CODE);
  });

  it('consulta o servidor com o código normalizado', async () => {
    resolveParkQr.mockResolvedValue('expired');
    open(CODE.toUpperCase());
    await flush();
    expect(resolveParkQr).toHaveBeenCalledWith(CODE, expect.anything());
    expect(screen.getByRole('heading').textContent).toBe('Este QR Code expirou');
  });

  it('repete sozinha após falha de conexão antes de avisar indisponibilidade', async () => {
    resolveParkQr.mockRejectedValueOnce(new Error('offline')).mockResolvedValue('expired');
    open(CODE);
    await flush();
    expect(screen.getByRole('heading').textContent).toBe('Verificando QR Code…');
    await flush(PARK_QR_RETRY_DELAYS_MS[0]);
    expect(resolveParkQr).toHaveBeenCalledTimes(2);
    expect(screen.getByRole('heading').textContent).toBe('Este QR Code expirou');
  });

  it('só mostra indisponível depois de esgotar as tentativas', async () => {
    resolveParkQr.mockRejectedValue(new Error('offline'));
    open(CODE);
    await flush();
    for (const delay of PARK_QR_RETRY_DELAYS_MS) {
      expect(screen.getByRole('heading').textContent).toBe('Verificando QR Code…');
      await flush(delay);
    }
    expect(resolveParkQr).toHaveBeenCalledTimes(PARK_QR_RETRY_DELAYS_MS.length + 1);
    expect(screen.getByRole('heading').textContent).toBe('QR Code temporariamente indisponível');
  });
});
