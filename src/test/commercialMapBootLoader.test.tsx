import { Suspense } from 'react';
import { MemoryRouter } from 'react-router-dom';
import { act, cleanup, fireEvent, render, renderHook, screen } from '@testing-library/react';
import { useCommercialMapBootVisit } from '@/features/commercial-map/hooks/useCommercialMapBootVisit';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { CommercialMapBootLoader, commercialMapBootProgress } from '@/features/commercial-map/components/CommercialMapBootLoader';
import { beginCommercialMapBoot, captureCommercialMapStageRecorder, claimCommercialMapBootVisit, releaseCommercialMapBootVisit, getCommercialMapBootSnapshot, markCommercialMapStage, measureCommercialMapStage, summarizeCommercialMapBoot, resetCommercialMapReady } from '@/features/commercial-map/utils/performanceDiagnostics';

beforeEach(() => beginCommercialMapBoot());
afterEach(() => { cleanup(); vi.useRealTimers(); vi.restoreAllMocks(); });

describe('Commercial Map real readiness loader', () => {
  it('offers retry and list after 30 visible active seconds without granting readiness, then accepts late success', async () => {
    vi.useFakeTimers();
    const retry = vi.fn(), list = vi.fn();
    render(<CommercialMapBootLoader onRetry={retry} onOpenList={list} />);
    await act(async () => vi.advanceTimersByTime(29_999));
    expect(screen.queryByRole('button')).toBeNull();
    await act(async () => vi.advanceTimersByTime(251));
    expect(screen.getByRole('status')).toHaveTextContent('demorando');
    expect(screen.getByRole('progressbar')).toHaveAttribute('aria-valuenow', '0');
    expect(getCommercialMapBootSnapshot().commercialMapReady).toBe(false);
    fireEvent.click(screen.getByRole('button', { name: 'Tentar novamente' }));
    fireEvent.click(screen.getByRole('button', { name: 'Abrir lista' }));
    expect(retry).toHaveBeenCalledOnce(); expect(list).toHaveBeenCalledOnce();
    expect(document.querySelector('[data-map-boot-wait]')).toBeInTheDocument();
    await act(async () => markCommercialMapStage('commercial-map-ready'));
    expect(screen.queryByRole('progressbar')).toBeNull();
  });
  it('opens the authorized list as soon as data is ready while the scene continues preparing', async () => {
    const list = vi.fn();
    render(<CommercialMapBootLoader onOpenList={list} />);
    expect(screen.queryByRole('button', { name: 'Abrir lista' })).toBeNull();
    await act(async () => {
      markCommercialMapStage('essential-data:ok');
      markCommercialMapStage('critical-scene:start');
    });
    expect(screen.getByRole('status')).toHaveTextContent('Montando terreno, vias e lotes');
    fireEvent.click(screen.getByRole('button', { name: 'Abrir lista' }));
    expect(list).toHaveBeenCalledOnce();
    expect(screen.queryByRole('button', { name: 'Tentar novamente' })).toBeNull();
    expect(getCommercialMapBootSnapshot().commercialMapReady).toBe(false);
  });
  it('pauses the stall clock in a hidden tab or inactive 3D workspace', async () => {
    vi.useFakeTimers();
    const hidden = vi.spyOn(document, 'hidden', 'get').mockReturnValue(false);
    const view = render(<CommercialMapBootLoader />);
    await act(async () => vi.advanceTimersByTime(10_000));
    hidden.mockReturnValue(true);
    act(() => document.dispatchEvent(new Event('visibilitychange')));
    await act(async () => vi.advanceTimersByTime(90_000));
    hidden.mockReturnValue(false);
    act(() => document.dispatchEvent(new Event('visibilitychange')));
    view.rerender(<CommercialMapBootLoader active={false} />);
    await act(async () => vi.advanceTimersByTime(90_000));
    expect(screen.queryByRole('button')).toBeNull();
    view.rerender(<CommercialMapBootLoader active />);
    await act(async () => vi.advanceTimersByTime(19_750));
    expect(screen.queryByRole('button')).toBeNull();
    await act(async () => vi.advanceTimersByTime(250));
    expect(screen.getByRole('button', { name: 'Tentar novamente' })).toBeInTheDocument();
  });
  it('resets the timeout on stage progress, new preparation and route reentry and cancels on unmount', async () => {
    vi.useFakeTimers();
    const view = render(<CommercialMapBootLoader />);
    await act(async () => vi.advanceTimersByTime(25_000));
    await act(async () => markCommercialMapStage('essential-data:cached'));
    await act(async () => vi.advanceTimersByTime(25_000));
    expect(screen.queryByRole('button')).toBeNull();
    await act(async () => vi.advanceTimersByTime(5_000));
    expect(screen.getByRole('button')).toBeInTheDocument();
    await act(async () => resetCommercialMapReady());
    expect(screen.queryByRole('button')).toBeNull();
    await act(async () => vi.advanceTimersByTime(25_000));
    await act(async () => beginCommercialMapBoot());
    await act(async () => vi.advanceTimersByTime(10_000));
    expect(screen.queryByRole('button')).toBeNull();
    view.unmount();
    await act(async () => vi.advanceTimersByTime(90_000));
    expect(getCommercialMapBootSnapshot().marks['boot-stalled']).toBeUndefined();
  });
  it('keeps concurrent module completions attached to the boot that requested them', async () => {
    const now = vi.spyOn(performance, 'now').mockReturnValue(100);
    let finishPrevious!: () => void;
    const previousModule = new Promise<void>(resolve => { finishPrevious = resolve; });
    const previousRecord = captureCommercialMapStageRecorder();
    const previousImport = previousModule.then(() => previousRecord('module-ready'));

    now.mockReturnValue(200);
    beginCommercialMapBoot();
    let finishCurrent!: () => void;
    const currentModule = new Promise<void>(resolve => { finishCurrent = resolve; });
    const currentRecord = captureCommercialMapStageRecorder();
    const currentImport = currentModule.then(() => currentRecord('module-ready'));

    now.mockReturnValue(250);
    finishPrevious();
    await previousImport;
    expect(getCommercialMapBootSnapshot().marks['module-ready']).toBeUndefined();
    expect(getCommercialMapBootSnapshot().startedAt).toBe(200);

    now.mockReturnValue(300);
    finishCurrent();
    await currentImport;
    expect(getCommercialMapBootSnapshot().marks['module-ready']).toBe(300);
    expect(getCommercialMapBootSnapshot().failed).toBe(false);
  });
  it('retains a successor lazy boot when the previous page cleanup runs before its claim', () => {
    const previous = {}, next = {};
    claimCommercialMapBootVisit(previous);
    beginCommercialMapBoot();
    const requestedAt = getCommercialMapBootSnapshot().marks['module-requested'];
    const record = captureCommercialMapStageRecorder();
    releaseCommercialMapBootVisit(previous);
    record('module-ready');
    claimCommercialMapBootVisit(next);
    expect(getCommercialMapBootSnapshot().marks['module-requested']).toBe(requestedAt);
    expect(getCommercialMapBootSnapshot().marks['module-ready']).toBeDefined();
    releaseCommercialMapBootVisit(next);
  });
  it('excludes Portal dwell from first route timing and reports document age separately', () => {
    const now = vi.spyOn(performance, 'now').mockReturnValue(120_000);
    beginCommercialMapBoot();
    now.mockReturnValue(122_500);
    markCommercialMapStage('first-interactive');
    expect(summarizeCommercialMapBoot()).toMatchObject({ interactiveMs: 2500, documentToInteractiveMs: 122500, routeStartedAt: 120000 });
  });
  it('ignores pre-route and obsolete asynchronous completion without muting the new route', async () => {
    const owner = {};
    claimCommercialMapBootVisit(owner);
    const stale = captureCommercialMapStageRecorder();
    releaseCommercialMapBootVisit(owner);
    const outside = captureCommercialMapStageRecorder();
    markCommercialMapStage('prewarm-should-not-enter-boot');
    beginCommercialMapBoot();
    stale('essential-data:end', { failed: true });
    outside('b12-worker:end');
    expect(getCommercialMapBootSnapshot().marks['prewarm-should-not-enter-boot']).toBeUndefined();
    expect(getCommercialMapBootSnapshot().marks['essential-data:end']).toBeUndefined();
    expect(getCommercialMapBootSnapshot().marks['b12-worker:end']).toBeUndefined();
    captureCommercialMapStageRecorder()('essential-data:end', { duration: 3 });
    expect(getCommercialMapBootSnapshot().marks['essential-data:end']).toBeDefined();
    expect(getCommercialMapBootSnapshot().failed).toBe(false);
  });
  it('does not finish an old measured operation in a new boot generation', async () => {
    let finish!: (value: string) => void;
    const pending = measureCommercialMapStage('essential-data', () => new Promise<string>(resolve => { finish = resolve; }));
    beginCommercialMapBoot();
    finish('old data');
    await pending;
    expect(getCommercialMapBootSnapshot().marks['essential-data:end']).toBeUndefined();
  });
  it('requires a new ready event after context loss, even when the route already presented once', async () => {
    render(<CommercialMapBootLoader />);
    await act(async () => markCommercialMapStage('commercial-map-ready'));
    expect(screen.queryByRole('progressbar')).toBeNull();
    await act(async () => resetCommercialMapReady());
    expect(screen.getByRole('progressbar')).toBeInTheDocument();
    await act(async () => markCommercialMapStage('essential-scene:failed', undefined, true));
    expect(screen.getByRole('button', { name: 'Tentar novamente' })).toBeInTheDocument();
    await act(async () => { resetCommercialMapReady(); markCommercialMapStage('commercial-map-ready'); });
    expect(screen.queryByRole('progressbar')).toBeNull();
  });
  it('preserves a new factory session but resets a cached page remount before children and data marks', async () => {
    markCommercialMapStage('module-ready');
    const firstModuleAt = getCommercialMapBootSnapshot().marks['module-requested'];
    const first = renderHook(useCommercialMapBootVisit, { wrapper: MemoryRouter });
    expect(getCommercialMapBootSnapshot().marks['module-requested']).toBe(firstModuleAt);
    markCommercialMapStage('essential-data:end');
    markCommercialMapStage('first-interactive');
    first.rerender();
    expect(getCommercialMapBootSnapshot().interactive).toBe(true);
    await act(async () => first.unmount());
    const next = renderHook(useCommercialMapBootVisit, { wrapper: MemoryRouter });
    expect(getCommercialMapBootSnapshot().interactive).toBe(false);
    expect(getCommercialMapBootSnapshot().marks['essential-data:end']).toBeUndefined();
    expect(getCommercialMapBootSnapshot().marks['module-ready']).toBeDefined();
    markCommercialMapStage('essential-data:cached');
    const cachedAt = getCommercialMapBootSnapshot().marks['essential-data:cached'];
    next.rerender();
    expect(getCommercialMapBootSnapshot().marks['essential-data:cached']).toBe(cachedAt);
    next.unmount();
  });
  it('retains the visit across discarded pre-commit Suspense retries', async () => {
    let ready = false;
    let resolve!: () => void;
    const pending = new Promise<void>((done) => { resolve = done; });
    function SuspendedPage() {
      useCommercialMapBootVisit();
      if (!ready) throw pending;
      return <span>map content</span>;
    }
    render(<MemoryRouter><Suspense fallback={<CommercialMapBootLoader force />}><SuspendedPage /></Suspense></MemoryRouter>);
    const requestedAt = getCommercialMapBootSnapshot().marks['module-requested'];
    await act(async () => { markCommercialMapStage('essential-data:cached'); ready = true; resolve(); });
    expect(screen.getByText('map content')).toBeInTheDocument();
    expect(getCommercialMapBootSnapshot().marks['module-requested']).toBe(requestedAt);
    expect(getCommercialMapBootSnapshot().marks['essential-data:cached']).toBeDefined();
  });
  it('reports a cached SPA route relative to that visit rather than the document age', () => {
    vi.spyOn(performance, 'now').mockReturnValue(100_000);
    beginCommercialMapBoot();
    expect(summarizeCommercialMapBoot().navigationToModuleMs).toBe(0);
  });
  it('does not advance for elapsed time, module availability, or an unfinished data request', () => {
    markCommercialMapStage('renderer-module-ready');
    markCommercialMapStage('essential-data:start');
    expect(commercialMapBootProgress(getCommercialMapBootSnapshot()).progress).toBe(0);
    markCommercialMapStage('essential-data:end');
    expect(commercialMapBootProgress(getCommercialMapBootSnapshot()).progress).toBe(0);
    markCommercialMapStage('essential-data:ok');
    expect(commercialMapBootProgress(getCommercialMapBootSnapshot()).progress).toBe(23);
  });

  it('keeps the loading cover after first draw until responsive readiness is qualified', async () => {
    render(<CommercialMapBootLoader />);
    await act(async () => {
      markCommercialMapStage('essential-data:cached');
      markCommercialMapStage('critical-scene:end');
      markCommercialMapStage('first-draw');
    });
    expect(screen.getByRole('progressbar')).toHaveAttribute('aria-valuenow', '55');
    await act(async () => markCommercialMapStage('first-interactive'));
    expect(screen.getByRole('progressbar')).toBeInTheDocument();
    await act(async () => markCommercialMapStage('essential-scene:prepared'));
    expect(screen.getByRole('progressbar')).toHaveAttribute('aria-valuenow', '85');
    await act(async () => markCommercialMapStage('commercial-map-ready'));
    expect(screen.queryByRole('progressbar')).toBeNull();
  });

  it('records an unsuccessful data attempt without marking the renderer as failed', async () => {
    const now = vi.spyOn(performance, 'now');
    now.mockReturnValue(100);
    markCommercialMapStage('essential-data:start');
    now.mockReturnValue(500);
    markCommercialMapStage('essential-data:end', 400, true);
    expect(getCommercialMapBootSnapshot().failed).toBe(false);
    expect(commercialMapBootProgress(getCommercialMapBootSnapshot()).progress).toBe(0);
    await measureCommercialMapStage('essential-data', async () => 'success');
    markCommercialMapStage('essential-data:ok');
    expect(getCommercialMapBootSnapshot().failed).toBe(false);
    expect(summarizeCommercialMapBoot().dataMs).toBe(400);
    expect(summarizeCommercialMapBoot().interactiveMs).toBeNull();
  });

  it('offers an explicit retry and starts a fresh readiness session on reentry', async () => {
    const retry = vi.fn();
    render(<CommercialMapBootLoader error="Connexion indisponible" onRetry={retry} />);
    fireEvent.click(screen.getByRole('button', { name: 'Tentar novamente' }));
    expect(retry).toHaveBeenCalledOnce();
    await act(async () => markCommercialMapStage('first-interactive'));
    beginCommercialMapBoot();
    expect(getCommercialMapBootSnapshot().interactive).toBe(false);
    expect(getCommercialMapBootSnapshot().commercialMapReady).toBe(false);
    expect(getCommercialMapBootSnapshot().marks['first-draw']).toBeUndefined();
  });
});
