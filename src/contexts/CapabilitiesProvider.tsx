import { isAccessRejection, isTemporaryAccessFailure } from '@/features/portal-auth/accessFailure';
import {
  createContext,
  useContext,
  useMemo,
  useCallback,
  ReactNode,
} from "react";
import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/useAuth";
import { useCurrentOrg } from "@/hooks/useCurrentOrg";

interface CapabilitiesContextValue {
  hasFullAccess: boolean;
  hasCapability: (cap: string) => boolean;
  isLoading: boolean;
  /** Falha ao consultar permissões (não equivale a ausência de permissão). */
  loadError: boolean;
  retry: () => void;
  capSet: Set<string>;
}

const CapabilitiesContext = createContext<CapabilitiesContextValue | undefined>(
  undefined,
);

const VENUE_GESTOR_CAPABILITIES = new Set([
  "venue_events_access",
  "venue_events_create",
  "venue_events_manage",
  "venue_events_cancel",
  "venue_venues_manage",
  "venue_operations_manage",
  "venue_reports_view",
  "venue_events_audit_view",
]);

const VENUE_OPERATOR_CAPABILITIES = new Set([
  "venue_events_access",
  "venue_events_create",
  "venue_operations_manage",
  "venue_reports_view",
]);

/** Operators marked `restricted_scope` only get their explicit capabilities. */
export function resolveRestrictedScope(role: string | null | undefined, caps: ReadonlySet<string>) {
  return role === "operador" && caps.has("restricted_scope");
}

export function CapabilitiesProvider({ children }: { children: ReactNode }) {
  const { user, loading: authLoading } = useAuth();
  const { orgId, myRole, isLoading: orgLoading } = useCurrentOrg();

  const roleIsElevated =
    myRole === "admin" || myRole === "gestor" || myRole === "operador";
  const roleResolved =
    !authLoading &&
    !orgLoading &&
    !!user &&
    !!orgId &&
    myRole !== null &&
    myRole !== undefined;

  // Capabilities are always loaded for operators so a `restricted_scope`
  // marker can demote them to explicit, per-capability access.
  const { data: capabilities, isPending: capPending, error: capError, refetch } = useQuery({
    queryKey: ["user-capabilities", user?.id, orgId],
    queryFn: async ({ signal }) => {
      if (!user || !orgId) return [];
      const { data, error, status } = await supabase
        .from("user_capabilities")
        .select("capability")
        .eq("user_id", user.id)
        .eq("org_id", orgId)
        .abortSignal(signal);
      if (error && isAccessRejection(error)) return null;
      if (error) throw Object.assign(error, { status });
      return (data || []).map((row) => row.capability);
    },
    enabled: roleResolved && myRole !== "admin" && myRole !== "gestor",
    staleTime: 60000,
    meta: { persist: false },
  });

  const needsCaps = roleResolved && myRole !== "admin" && myRole !== "gestor";
  const capsAvailable = needsCaps && capabilities != null && (!capError || isTemporaryAccessFailure(capError));
  const capSet = useMemo(() => new Set<string>(capsAvailable ? capabilities : []), [capsAvailable, capabilities]);
  const isRestricted = resolveRestrictedScope(myRole, capSet);
  const hasFullAccessByRole = roleIsElevated && !isRestricted && (!needsCaps || capsAvailable);
  const hasFullAccess = hasFullAccessByRole || capSet.has("full_access");

  const isLoading =
    authLoading ||
    (!!user &&
      (orgLoading || (!!orgId && (myRole === null || myRole === undefined)))) ||
    (needsCaps && capPending);

  const hasCapability = useCallback(
    (cap: string) => {
      if (cap.startsWith("venue_")) {
        if (myRole === "admin") return true;
        if (myRole === "gestor" && VENUE_GESTOR_CAPABILITIES.has(cap))
          return true;
        if (capsAvailable && !isRestricted && myRole === "operador" && VENUE_OPERATOR_CAPABILITIES.has(cap))
          return true;
        return capSet.has(cap) || capSet.has("venue_events_full_access");
      }
      if (hasFullAccess) return true;
      return capSet.has(cap);
    },
    [hasFullAccess, capSet, myRole, isRestricted, capsAvailable],
  );

  const value = useMemo(
    () => ({ hasFullAccess, hasCapability, isLoading, capSet, loadError: needsCaps && !capsAvailable && !capPending, retry: () => { void refetch(); } }),
    [hasFullAccess, hasCapability, isLoading, capSet, needsCaps, capsAvailable, capPending, refetch],
  );

  return (
    <CapabilitiesContext.Provider value={value}>
      {children}
    </CapabilitiesContext.Provider>
  );
}

export function useCapabilitiesContext() {
  const ctx = useContext(CapabilitiesContext);
  if (!ctx)
    throw new Error(
      "useCapabilitiesContext must be used within CapabilitiesProvider",
    );
  return ctx;
}
