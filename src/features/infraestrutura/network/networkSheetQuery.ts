import { queryOptions, useQuery } from "@tanstack/react-query";
import { InfraError, read } from "../api";
import { identity, useScope, volatile, type Session } from "../scope";
import type { NetworkSheet } from "./networkSheet";

export type SheetSelection =
  | { network: "water"; drawing: "A0" | "A2" }
  | { network: "power"; drawing: "A0"; historical?: boolean };

export const mainNetworkSheets: SheetSelection[] = [
  { network: "power", drawing: "A0" },
  { network: "water", drawing: "A0" },
  { network: "water", drawing: "A2" },
];

type SheetScope = Pick<
  Session,
  "user" | "org" | "project_id" | "id" | "rights" | "mountRevision"
>;
const retention = 30 * 60 * 1000;

function denied(error: Error | null) {
  return (
    error instanceof InfraError &&
    ["42501", "PGRST301", "PGRST302", "PGRST303", "P0001", "P0002"].includes(
      error.code,
    )
  );
}

export function networkSheetOptions(
  scope: SheetScope,
  revision: string,
  selection: SheetSelection,
) {
  const historical =
    selection.network === "power" && selection.historical === true;
  const params = {
    network: selection.network,
    drawing: selection.drawing,
    historical,
  };
  return queryOptions({
    ...volatile,
    queryKey: [
      ...identity(scope),
      "network_sheet",
      revision,
      [...scope.rights].sort(),
      params,
      selection.network === "power" ? scope.mountRevision : undefined,
    ],
    queryFn: ({ signal }) =>
      read<NetworkSheet>(scope.id, "network_sheet", params, signal),
    gcTime: retention,
    // An empty projection can precede a private import on the same plan version.
    staleTime: (query) => (query.state.data?.data.reference ? retention : 0),
  });
}

// Park uses this exact key. Either the sheets or the 3D scene can be opened first.
export function useSheetBase(scope: SheetScope, poll: boolean) {
  return useQuery({
    ...volatile,
    queryKey: [...identity(scope), "base_revision"],
    queryFn: ({ signal }) =>
      read<string>(scope.id, "base_revision", {}, signal),
    staleTime: 30000,
    gcTime: retention,
    refetchInterval: poll ? 30000 : false,
  });
}

export function useNetworkSheet(selection: SheetSelection) {
  const scope = useScope();
  const base = useSheetBase(scope, false);
  const revision = base.data?.data ?? "";
  const valid = !!revision && !denied(base.error);
  const sheet = useQuery({
    ...networkSheetOptions(scope, revision, selection),
    enabled: valid,
  });
  return {
    isPending: base.isPending || (valid && sheet.isPending),
    value: valid && !denied(sheet.error) ? sheet.data?.data : undefined,
    error: base.error ?? sheet.error,
    refetch: valid ? sheet.refetch : base.refetch,
  };
}
