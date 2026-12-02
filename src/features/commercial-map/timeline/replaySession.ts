import type { TimelineView } from './timelineCamera';
import { createStore } from 'zustand/vanilla';
import { indexTimeline, type ReplayFrame, type ReplayIndex, type TimelineData } from './timeline';

interface Playback {
  index: ReplayIndex | null;
  frame: ReplayFrame | null;
  playing: boolean;
  speed: number;
  fixed: boolean;
  selected: string | null;
  flash: ReadonlySet<string>;
  camera: string | null;
  error: boolean;
}
const empty = new Set<string>();
export function createReplaySession(entryView?: TimelineView) {
  const store = createStore<Playback>(() => ({
    index: null,
    frame: null,
    playing: false,
    speed: 1,
    fixed: false,
    selected: null,
    flash: empty,
    camera: null,
    error: false,
  }));
  let timer: ReturnType<typeof setTimeout> | undefined;
  let highlight: ReturnType<typeof setTimeout> | undefined;
  let lastSector = '';
  const pause = () => {
    clearTimeout(timer);
    clearTimeout(highlight);
    store.setState({ playing: false, camera: null, flash: empty });
  };
  function move(day: number, automatic = false) {
    const { index, frame: previous, fixed } = store.getState();
    if (!index || !previous) return;
    if (!automatic) pause();
    const target = Math.max(0, Math.min(day, index.last));
    if (target === previous.day) return;
    const frame = index.frame(target);
    // Only playback flashes changes. Scrubbing paints the selected stock frame directly.
    const before = automatic ? new Map(previous.polygons.map((p) => [p.shape.lot, p])) : null;
    const changed = new Set(
      before && frame.day > previous.day
        ? frame.polygons
            .filter((p) => {
              const old = before.get(p.shape.lot);
              return old?.shape !== p.shape || old.status !== p.status;
            })
            .map((p) => p.shape.lot)
        : [],
    );
    const sectors = [
      ...new Set(frame.polygons.filter((p) => frame.changed.has(p.shape.lot)).map((p) => p.sector)),
    ];
    const sector = sectors.length > 1 ? 'all' : sectors[0];
    const camera = automatic && !fixed && sector && sector !== lastSector ? sector : null;
    if (sector) lastSector = sector;
    clearTimeout(highlight);
    store.setState({ frame, selected: null, flash: changed, camera, playing: automatic && day < index.last });
    if (changed.size) highlight = setTimeout(() => store.setState({ flash: empty }), 800);
  }
  function schedule() {
    clearTimeout(timer);
    const { playing, speed } = store.getState();
    if (!playing) return;
    timer = setTimeout(() => {
      const { frame, playing } = store.getState();
      if (!playing || !frame) return;
      move(frame.day + 1, true);
      schedule();
    }, 2400 / speed);
  }
  return {
    entryView,
    store,
    pause,
    move,
    ready(data: TimelineData) {
      pause();
      const index = indexTimeline(data);
      store.setState({ index, frame: index.frame(0), error: false });
    },
    play() {
      const { frame, index } = store.getState();
      if (!frame || !index || frame.day === index.last) return;
      store.setState({ playing: true });
      schedule();
    },
    speed(value: number) {
      store.setState({ speed: value });
      schedule();
    },
    fix() {
      store.setState((s) => ({ fixed: !s.fixed, camera: null }));
    },
    select(id: string) {
      pause();
      store.setState((s) => ({ selected: s.selected === id ? null : id }));
    },
    dispose() {
      clearTimeout(timer);
      clearTimeout(highlight);
      store.setState({ playing: false, camera: null });
    },
  };
}
export type ReplaySession = ReturnType<typeof createReplaySession>;
