import type { Ref } from 'react';

export function SantaRosaCaption({ ref }: { ref?: Ref<HTMLSpanElement> }) {
  return (
    <span ref={ref} className="alvorada-arrival" aria-hidden="true">
      <span className="alvorada-arrival__caption">
        <strong>Santa Rosa</strong>
        <span>Berço Nacional da Soja</span>
      </span>
      <span className="alvorada-arrival__light" />
    </span>
  );
}
