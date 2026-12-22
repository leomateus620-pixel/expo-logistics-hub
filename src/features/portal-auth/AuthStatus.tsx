import { useId } from "react";
import { Button } from "@/components/ui/button";
import { useAuth } from "@/hooks/useAuth";

import { LoadingScene } from "@/components/loading/LoadingScene";
import { LoadingBrand } from "@/components/loading/LoadingBrand";
import { PortalHorizon } from "./PortalHorizon";

interface AuthStatusProps {
  message?: string;
  scene?: "session" | "portal" | "module";
  settled?: boolean;
}

function PortalSignal({ message }: { message: string }) {
  const light = useId();
  return (
    <span className="portal-signal">
      <svg
        aria-hidden="true"
        className="portal-signal__gate"
        viewBox="0 0 52 42"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.7"
        strokeLinejoin="round"
        strokeLinecap="round"
      >
        <path d="M4 34V12Q26-8 48 12V34M2 34H50" />
        <g className="portal-signal__sun" stroke="#ffdc71">
          <path d="M15 27a11 11 0 0 1 22 0Z" fill="#ffdc71" />
          <path d="M11 31Q20 28 41 31M26 12V9M18 14l-2-3M34 14l2-3M15 35l7-5M27 35l2-5M36 35l-1-4" />
        </g>
        <path
          className="portal-signal__left"
          fill="#10345c"
          d="M4 14Q12 7 24 7V34H4ZM11 11V34M18 8V34"
        />
        <path
          className="portal-signal__right"
          fill="#10345c"
          d="M48 14Q40 7 28 7V34H48ZM41 11V34M34 8V34"
        />
      </svg>
      <span>{message}</span>
      <svg
        aria-hidden="true"
        className="portal-signal__ray"
        viewBox="0 0 200 12"
        preserveAspectRatio="none"
      >
        <defs>
          <linearGradient id={light}>
            <stop stopColor="#ffc84e" stopOpacity=".25" />
            <stop offset=".36" stopColor="#fff4ae" />
            <stop offset=".58" stopColor="#ffc84e" />
            <stop offset="1" stopColor="#ffc84e" stopOpacity="0" />
          </linearGradient>
        </defs>
        <path
          d="M0 0C12 21 89-6 200 7"
          stroke={"url(#" + light + ")"}
          strokeWidth="1.65"
          fill="none"
        />
      </svg>
    </span>
  );
}

export function AuthStatus({
  message = "Verificando sua sessão…",
  scene = "session",
  settled,
}: AuthStatusProps) {
  return (
    <LoadingScene
      scene={scene}
      settled={settled}
      message={
        scene === "portal" ? <PortalSignal message={message} /> : message
      }
      title={<LoadingBrand />}
    >
      {scene !== "module" && <PortalHorizon />}
    </LoadingScene>
  );
}

export function SessionVerificationError() {
  const { retryVerification, signOut } = useAuth();
  return (
    <main className="grid min-h-[100dvh] place-items-center bg-background p-6 text-center">
      <section
        role="alert"
        className="grid max-w-md gap-4 rounded-2xl border bg-card p-6"
      >
        <h1 className="text-xl font-semibold">
          Não foi possível verificar sua sessão
        </h1>
        <p className="text-sm text-muted-foreground">
          Verifique a conexão e tente novamente.
        </p>
        <Button className="min-h-11" onClick={retryVerification}>
          Tentar novamente
        </Button>
        <Button
          className="min-h-11"
          variant="ghost"
          onClick={() => void signOut()}
        >
          Sair
        </Button>
      </section>
    </main>
  );
}
