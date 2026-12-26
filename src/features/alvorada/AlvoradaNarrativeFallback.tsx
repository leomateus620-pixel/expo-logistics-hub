import { useEffect, useState } from 'react';
import { loadAlvoradaAsset } from './alvoradaAssets';
import { versionAlvoradaAsset } from './assetVersion';
import type { AlvoradaIntroStage, AlvoradaPhase } from './timeline';
import { ORBITAL_SKY_URL } from './earthAssets';
import { SantaRosaCaption } from './SantaRosaCaption';
import './alvorada-narrative.css';

interface AlvoradaNarrativeFallbackProps {
  phase: AlvoradaPhase;
  stage: AlvoradaIntroStage;
}

/** The WebGL warm-up may already own the Milky Way request. */
function useSkyObjectUrl() {
  const [url, setUrl] = useState<string | null>(null);
  useEffect(() => {
    let active = true;
    let objectUrl: string | null = null;
    loadAlvoradaAsset(ORBITAL_SKY_URL)
      .then((blob) => {
        if (!active) return;
        objectUrl = URL.createObjectURL(blob);
        setUrl(objectUrl);
      })
      .catch(() => undefined);
    return () => {
      active = false;
      if (objectUrl) URL.revokeObjectURL(objectUrl);
    };
  }, []);
  return url;
}

/** Transparent local renders share the real scene's globe, livery and plume.
 * These two images are requested only if their fallback stage is mounted. */
export function AlvoradaNarrativeFallback({ phase, stage }: AlvoradaNarrativeFallbackProps) {
  const sky = useSkyObjectUrl();

  return (
    <div
      className="alvorada-narrative"
      data-testid="alvorada-narrative-fallback"
      data-stage={stage}
      data-phase={phase}
      role="img"
      aria-label="Alvorada de Santa Rosa"
    >
      {sky && <img className="alvorada-narrative__stars" src={sky} decoding="async" alt="" />}
      {stage === 'globe' && (
        <img className="alvorada-narrative__rocket" src={versionAlvoradaAsset('/alvorada/flyby-fallback.webp')} alt="" decoding="async" />
      )}
      <div className="alvorada-narrative__planet" aria-hidden="true">
        <img src={versionAlvoradaAsset('/alvorada/globe-fallback.webp')} alt="" decoding="async" draggable={false} />
      </div>
      <SantaRosaCaption />
      <div className="alvorada-narrative__veil" aria-hidden="true" />
      <div className="alvorada-narrative__horizon" aria-hidden="true" />
    </div>
  );
}
