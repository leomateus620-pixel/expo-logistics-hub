import type { ReactNode } from "react";
import { trackLoadingVisibility } from "./loadingMotion";

interface Props {
  scene: "session" | "portal" | "module" | "agenda" | "venue" | "program";
  message: ReactNode;
  title: ReactNode;
  children: ReactNode;
  detail?: string;
  settled?: boolean;
}

/** Purely presentational. Callers own both readiness and the available region. */
export function LoadingScene({
  scene,
  message,
  title,
  children,
  detail,
  settled,
}: Props) {
  return (
    <div
      ref={trackLoadingVisibility}
      data-wait={scene}
      data-settled={settled || undefined}
      className="loading-scene"
    >
      <div className="loading-scene__body">
        <div className="loading-scene__art" aria-hidden="true">
          {children}
        </div>
        <div className="loading-scene__title" aria-busy="true">
          {title}
        </div>
        <p
          className="loading-scene__message"
          role="status"
          aria-live="polite"
          aria-atomic="true"
        >
          {message}
        </p>
        {detail && <p className="loading-scene__detail">{detail}</p>}
      </div>
    </div>
  );
}
