import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useMapDocument } from "@/features/commercial-map/hooks/useMapPresence";
import { useAuth } from "@/hooks/useAuth";
import { useCurrentOrg } from "@/hooks/useCurrentOrg";
import { useLocation } from "@/lib/app-router";
import { contexts, InfraError, read } from "../api";
import { parseFilters, type Scope } from "../domain";
import NetworkSheetWarmup from "../network/NetworkSheetWarmup";
import {
  identity,
  SessionContext,
  useNetwork,
  volatile,
  type Session,
} from "../scope";
import { Loading, Failure } from "../ui";
import { parkModule } from "./parkModule";
import type { ParkSlot } from "./retention";
import "../infra.css";

const Park = parkModule(() => import("./Park"), <Loading />);

interface Admission {
  slot: ParkSlot | null;
  inModule: boolean;
}

export default function ParkCache({ slot, inModule }: Admission) {
  const { user } = useAuth();
  const { orgId } = useCurrentOrg();
  const { search } = useLocation();
  const scopes = useQuery({
    ...volatile,
    queryKey: ["infra-scopes", user?.id, orgId],
    enabled: !!user && !!orgId,
    queryFn: ({ signal }) => contexts(orgId!, signal),
    refetchInterval: (q) =>
      !inModule && q.state.data?.length ? 60_000 : false,
  });
  const edition = inModule ? parseFilters(search).edicao : undefined;
  const last = useRef<string | undefined>(undefined);
  useLayoutEffect(() => {
    if (inModule) last.current = edition;
  }, [inModule, edition]);
  const requested = inModule ? edition : last.current;
  const choices = scopes.data;
  if (
    !user ||
    !orgId ||
    !choices?.length ||
    (scopes.error &&
      !(scopes.error instanceof InfraError && scopes.error.code === "offline"))
  )
    return null;
  const scope = requested
    ? choices.find((x) => String(x.edition) === requested)
    : (choices.find((x) => x.edition === 2028) ?? choices[0]);
  if (!scope || !scope.rights.includes("view")) return null;
  return (
    <RetainedPark
      key={[user.id, orgId, scope.project_id, scope.id, ...scope.rights].join(
        "/",
      )}
      user={user.id}
      org={orgId}
      scope={scope}
      choices={choices}
      verify={scopes.refetch}
      slot={slot?.scope === scope.id && inModule ? slot : null}
    />
  );
}

function RetainedPark({
  user,
  org,
  scope,
  choices,
  verify,
  slot,
}: {
  user: string;
  org: string;
  scope: Scope;
  choices: Scope[];
  verify: () => void;
  slot: ParkSlot | null;
}) {
  const client = useQueryClient();
  const { pathname } = useLocation();
  const warm =
    /^\/(?:portal\/?$|comissoes\/infraestrutura(?:-e-seguranca-do-trabalho)?(?:\/|$))/.test(
      pathname,
    );
  const online = useNetwork();
  const documentState = useMapDocument();
  const [state] = useState(() => ({
    key: identity({ ...scope, user, org }),
    park: {} as Session["park"],
    reports: { key: "", page: 1 },
    letters: {},
    container: document.createElement("div"),
  }));
  const depot = useRef<HTMLDivElement>(null);
  const [admitted, admit] = useState<ParkSlot | null>(null);
  const [failed, fail] = useState<Error | null>(null);
  const [attempt, retry] = useState(0);
  const pulse = useQuery({
    ...volatile,
    queryKey: [...state.key, "revision"],
    queryFn: ({ signal }) => read<string[]>(scope.id, "revision", {}, signal),
    networkMode: "always",
  });
  const denied =
    pulse.error instanceof InfraError &&
    ["42501", "PGRST301", "PGRST302", "PGRST303"].includes(pulse.error.code);
  const invalid =
    denied || (!!pulse.data && pulse.data.data.join() !== scope.rights.join());
  useEffect(() => {
    if (invalid) verify();
  }, [invalid, verify]);

  // Recheck the small rights/revision response before displaying a parked
  // session. Do not remount WebGL or show cached objects during admission.
  const revalidate = pulse.refetch;
  const visible = slot && documentState.visible ? slot : null;
  useLayoutEffect(() => {
    admit(null);
    fail(null);
    if (!visible) return;
    let current = true;
    state.park.origin = visible.memory.origin;
    void revalidate({ cancelRefetch: false }).then(({ data, error }) => {
      if (!current) return;
      if (error || !data) {
        fail(error ?? new Error("Acesso não confirmado."));
        return;
      }
      if (data.data.join() !== scope.rights.join()) return;
      void client.refetchQueries(
        {
          queryKey: [...state.key, "base_revision"],
          exact: true,
          stale: true,
        },
        { cancelRefetch: false },
      );
      admit(visible);
    });
    return () => {
      current = false;
    };
  }, [visible, attempt, revalidate, scope.rights, client, state]);

  const active = !!visible && visible === admitted && !invalid;
  useLayoutEffect(() => {
    const node = state.container;
    const target = active ? visible.node : depot.current;
    if (!target) return;
    node.dataset.infraPark = active ? "active" : "suspended";
    node.className = "if-map-page";
    node.style.height = "100%";
    node.inert = !active;
    target.appendChild(node);
    return () => node.remove();
  }, [active, visible, state]);
  useEffect(
    () => () => {
      client.removeQueries({
        queryKey: state.key,
        predicate: (q) =>
          [
            "park",
            "atlas",
            "layers",
            "network_sheet",
            "base_revision",
          ].includes(String(q.queryKey[5])),
      });
    },
    [state, client],
  );

  return (
    <>
      <div
        ref={depot}
        aria-hidden="true"
        inert
        style={{
          position: "fixed",
          inset: 0,
          visibility: "hidden",
          pointerEvents: "none",
          contain: "strict",
        }}
      />
      {visible &&
        !active &&
        createPortal(
          failed ? (
            <Failure error={failed} retry={() => retry((n) => n + 1)} />
          ) : (
            <Loading>Preparando o mapa…</Loading>
          ),
          visible.node,
        )}
      {pulse.data &&
        !invalid &&
        createPortal(
          <SessionContext.Provider
            value={{
              ...scope,
              user,
              org,
              choices,
              online,
              park: state.park,
              reports: state.reports,
              letters: state.letters,
              serverAt: pulse.data.server_at,
              mountRevision: pulse.data.mount_revision,
              stale: !online || !!pulse.error,
              refresh: verify,
            }}
          >
            <NetworkSheetWarmup />
            <Park
              active={active}
              warmWhenHidden={warm && documentState.visible}
            />
          </SessionContext.Provider>,
          state.container,
        )}
    </>
  );
}
