import { ChevronDown, CheckCheck, CloudOff, Layers } from "lucide-react";
import "./navigation.css";
import { useQuery } from "@tanstack/react-query";
import { useLocation, useNavigate } from "@/lib/app-router";
import { useAuth } from "@/hooks/useAuth";
import { useCurrentOrg } from "@/hooks/useCurrentOrg";
import {
  address,
  parseFilters,
  time,
  type ResponseData,
  type Scope,
} from "./domain";
import { contexts, read } from "./api";
import { identity, useNetwork, volatile } from "./scope";

function LastSync({
  scope,
  org,
  user,
}: {
  scope: Scope;
  org: string;
  user: string;
}) {
  const online = useNetwork();
  const pulse = useQuery<ResponseData<string[]>>({
    ...volatile,
    queryKey: [...identity({ ...scope, org, user }), "revision"],
    queryFn: ({ signal }) => read<string[]>(scope.id, "revision", {}, signal),
    enabled: false,
  });
  if (!pulse.data || pulse.data.data.join() !== scope.rights.join())
    return null;
  const stale = !online || !!pulse.error;
  return (
    <span className="if-sidebar-sync" data-stale={stale}>
      {stale ? (
        <CloudOff size={15} aria-hidden />
      ) : (
        <CheckCheck size={15} aria-hidden />
      )}
      {stale ? "Última leitura" : "Atualizado"} às {time(pulse.data.server_at)}
    </span>
  );
}

// Observe the same authenticated query as InfrastructurePage. Opening the
// drawer must never start another scope request or pick an unauthorized edition.
export default function EditionPicker({ close }: { close: () => void }) {
  const { orgId } = useCurrentOrg(),
    { user } = useAuth();
  const { pathname, search } = useLocation(),
    navigate = useNavigate();
  const { data, error } = useQuery<Scope[]>({
    queryKey: ["infra-scopes", user?.id, orgId],
    queryFn: ({ signal }) => contexts(orgId!, signal),
    enabled: false,
    gcTime: 0,
    meta: { persist: false },
  });
  const shared = parseFilters(search);
  if (!data?.length || error) return null;
  const chosen = shared.edicao
    ? data.find((s) => String(s.edition) === shared.edicao)
    : (data.find((s) => s.edition === 2028) ?? data[0]);
  return (
    <>
      <label className="if-sidebar-edition">
        <span className="if-edition-icon" aria-hidden>
          <Layers size={20} strokeWidth={1.75} />
        </span>
        <span className="if-edition-face" aria-hidden>
          {chosen ? "Edição " + chosen.edition : "Escolher edição"}
        </span>
        <ChevronDown aria-hidden className="if-edition-arrow" size={16} />
        <select
          aria-label="Edição da feira"
          value={chosen?.edition ?? ""}
          onChange={(e) => {
            const section = pathname.split("/")[3] || "dashboard";
            const edicao = e.currentTarget.value;
            if (!data.some((x) => String(x.edition) === edicao)) return;
            close();
            navigate(
              address(section, {
                edicao,
                foco: shared.foco,
                setor: shared.setor,
              }),
            );
          }}
        >
          {!chosen && (
            <option value="" disabled>
              Selecionar edição
            </option>
          )}
          {data.map((x) => (
            <option value={x.edition} key={x.id}>
              Edição {x.edition}
            </option>
          ))}
        </select>

        {chosen && orgId && user && (
          <LastSync scope={chosen} user={user.id} org={orgId} />
        )}
      </label>
    </>
  );
}
