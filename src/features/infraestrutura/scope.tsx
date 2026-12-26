import {
  type ReactNode,
  createContext,
  useContext,
  useEffect,
  useRef,
  useState,
} from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useLocation, useNavigate } from "@/lib/app-router";
import { toast } from "sonner";
import { InfraError, command, errorText, read } from "./api";
import {
  type Scope,
  type Params,
  type Filters,
  type Receipt,
  address,
  mapPath,
  parseFilters,
  period,
} from "./domain";

export interface Session extends Scope {
  mountRevision?: number;
  choices: Scope[];
  park: import("./map/model").MapMemory;
  reports: {
    key: string;
    page: number;
    q?: string;
    unit?: string;
    team?: string;
    hour?: string;
    subset?: string;
    service?: string;
  };
  letters: {
    q?: string;
    offset?: number;
    selected?: string;
    restore?: boolean;
  };
  org: string;
  user: string;
  serverAt: string;
  tools?: ReactNode;
  online: boolean;
  stale: boolean;
  refresh: () => void;
}
export const SessionContext = createContext<Session | null>(null);
export function useScope() {
  const session = useContext(SessionContext);
  if (!session) throw new Error("Edição indisponível");
  const location = useLocation(),
    navigate = useNavigate(),
    filters = parseFilters(location.search);
  const common = {
    edicao: String(session.edition),
    setor: filters.setor,
    de: filters.de,
    ate: filters.ate,
  };
  const href = (path: string, f: Filters = {}) =>
    address(path, {
      ...common,
      ...(path === mapPath
        ? { origem: location.pathname.split("/")[3] as Filters["origem"] }
        : {}),
      ...f,
    });
  const update = (patch: Filters) =>
    navigate(
      address(location.pathname.split("/").slice(3).join("/"), {
        ...filters,
        ...patch,
      }),
      { replace: true },
    );
  return {
    ...session,
    can: (...rights: string[]) =>
      rights.some((task) => session.rights.includes(task)),
    filters,
    period: period(filters),
    update,
    href,
    navigate,
  };
}
export const identity = (
  scope: Pick<Session, "user" | "org" | "id" | "project_id">,
) => ["infra", scope.user, scope.org, scope.project_id, scope.id];
export const volatile = {
  gcTime: 0,
  staleTime: 0,
  meta: { persist: false },
  retry: false,
  refetchOnWindowFocus: true,
} as const;
export function useRead<T>(view: string, params: Params = {}, enabled = true) {
  const s = useScope();
  const query = useQuery({
    ...volatile,
    queryKey: [...identity(s), view, params],
    queryFn: ({ signal }) => read<T>(s.id, view, params, signal),
    enabled,
    refetchOnWindowFocus: view !== "park",
    refetchOnReconnect: view !== "park",
    staleTime: (q) => {
      if (view === "park") return Infinity;
      // A valid edition drawing is immutable. An empty projection may predate
      // the private import, even when the underlying park revision is current.
      const data = q.state.data?.data;
      return view === "atlas" &&
        data &&
        typeof data === "object" &&
        "reference" in data &&
        typeof data.reference === "string"
        ? Infinity
        : 0;
    },
  });
  const denied =
    query.error instanceof InfraError &&
    ["42501", "P0001", "P0002"].includes(query.error.code);
  return { ...query, value: denied ? undefined : query.data?.data, denied };
}
export function useOperation() {
  const scope = useScope(),
    client = useQueryClient();
  const [pending, setPending] = useState(false),
    [error, setError] = useState<string>();
  const [waiting, setWaiting] = useState(false);
  const last = useRef<{ action: string; content: string; key: string } | null>(
    null,
  );
  const lock = useRef(false);
  const run = async (
    action: string,
    data: Params = {},
    opts: { quiet?: boolean; key?: string } = {},
  ): Promise<Receipt | undefined> => {
    if (lock.current) return;
    lock.current = true;
    setPending(true);
    setError(undefined);
    const content = JSON.stringify(data);
    if (
      !last.current ||
      last.current.action !== action ||
      last.current.content !== content
    )
      last.current = { action, content, key: opts.key ?? crypto.randomUUID() };
    try {
      if (!navigator.onLine)
        throw new InfraError(
          "Aguardando envio. Retome quando houver conexão.",
          "offline",
        );
      const result = await command(scope.id, action, data, last.current.key);
      last.current = null;
      setWaiting(false);
      const returning =
        action === "finish" && !scope.can("central", "technical", "audit");
      if (action !== "draft" && action !== "file")
        void client.invalidateQueries({
          queryKey: identity(scope),
          predicate: (q) =>
            ![
              "park",
              "atlas",
              "network_sheet",
              "base_revision",
              "lot_search",
              ...(returning ? ["request", "files"] : []),
            ].includes(String(q.queryKey[5])),
        });
      if (!opts.quiet)
        toast.success("Confirmado pelo servidor", {
          id: "infra-ok",
          position: "top-center",
          duration: 1500,
        });
      return result;
    } catch (e) {
      setWaiting(e instanceof InfraError && e.code === "offline");
      if (e instanceof InfraError && ["PT409", "42501"].includes(e.code))
        scope.refresh();
      setError(errorText(e));
      return undefined;
    } finally {
      lock.current = false;
      setPending(false);
    }
  };
  return { run, pending, error, waiting };
}
export function useNetwork() {
  const [online, set] = useState(navigator.onLine);
  useEffect(() => {
    const handler = () => set(navigator.onLine);
    window.addEventListener("online", handler);
    window.addEventListener("offline", handler);
    return () => {
      window.removeEventListener("online", handler);
      window.removeEventListener("offline", handler);
    };
  }, []);
  return online;
}
