import { animate } from 'motion/mini';
import { useLayoutEffect, useRef, type RefObject } from 'react';
import type { Panel } from './useConversation';

// Measure the two resting layouts only. The card never needs a second, hidden copy
// or a React render on each animation frame.
export function useDailyMotion(element: RefObject<HTMLElement | null>, mode: Panel, visible: boolean) {
  const previous = useRef<{ mode: Panel; width: number; height: number }>(undefined);
  useLayoutEffect(() => {
    const node = element.current;
    const orb = node?.querySelector<HTMLElement>('.fa-orb');
    const from = previous.current;
    previous.current = undefined;
    if (!node || !orb || !visible || (mode !== 'compact' && mode !== 'welcome')) return;
    // Disable the shell's normal chat transition before measuring the destination.
    // Otherwise getComputedStyle initially reports the width of the expanded card.
    if (from?.mode === 'welcome' && mode === 'compact') node.style.transition = 'none';
    const width = node.offsetWidth;
    const height = node.offsetHeight;
    previous.current = { mode, width, height };
    node.style.removeProperty('transition');
    if (!from || from.mode === mode || !node.animate) return;
    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)');
    if (reduced.matches) return;
    const entering = mode === 'welcome';
    const ease: [number, number, number, number] = [0.23, 0.84, 0.22, 1];
    const animations: ReturnType<typeof animate>[] = [];
    if (entering) {
      const dx = width - from.width;
      const dy = height - from.height;
      animations.push(
        animate(
          node,
          { clipPath: [`inset(${dy}px 0px 0px ${dx}px round 27px)`, 'inset(0px 0px 0px 0px round 24px)'] },
          { duration: 0.36, ease },
        ),
        animate(
          orb,
          {
            transform: [
              `translate(${dx + 8 - orb.offsetLeft}px, ${dy + 8 - orb.offsetTop}px) scale(${36 / orb.offsetWidth})`,
              'translate(0px, 0px) scale(1)',
            ],
          },
          { duration: 0.36, ease },
        ),
      );
    } else {
      animations.push(
        animate(
          node,
          {
            width: [from.width, width],
            height: [from.height, height],
            borderRadius: ['24px', '27px'],
          },
          { duration: 0.22, ease },
        ),
      );
    }
    let done = false;
    function finish() {
      if (done) return;
      done = true;
      for (const animation of animations) animation.cancel();
      for (const key of ['clip-path', 'width', 'height', 'border-radius']) node?.style.removeProperty(key);
      orb?.style.removeProperty('transform');
    }
    void Promise.all(animations.map((animation) => animation.finished)).then(finish);
    reduced.addEventListener('change', finish);
    return () => {
      reduced.removeEventListener('change', finish);
      finish();
    };
  }, [element, mode, visible]);

  // Changing executive sections or zoom level may resize the resting panel.
  useLayoutEffect(() => {
    const node = element.current;
    if (!visible || !node || mode !== 'welcome' || !window.ResizeObserver) return;
    const observer = new ResizeObserver(() => {
      previous.current = { mode, width: node.offsetWidth, height: node.offsetHeight };
    });
    observer.observe(node);
    return () => observer.disconnect();
  }, [element, mode, visible]);
}
