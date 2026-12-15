import { useAuth } from "@/hooks/useAuth";
import { useCurrentOrg } from "@/hooks/useCurrentOrg";
import { CronogramaGoogleStatusButton } from "@/components/cronograma-eventos/CronogramaGoogleStatusButton";
import { CronogramaPushStatusButton } from "@/components/cronograma-eventos/CronogramaPushStatusButton";
import "@/styles/cronograma-command-layer.css";
import "@/styles/personal-agenda-tools.css";

/** A comissão é um ponto de entrada. A conexão pertence à pessoa autenticada. */
export function PersonalAgendaTools({
  collapsed = false,
}: {
  collapsed?: boolean;
}) {
  const { user } = useAuth();
  if (!user) return null;
  return <AccountAgendaTools userId={user.id} collapsed={collapsed} />;
}

function AccountAgendaTools({
  userId,
  collapsed,
}: {
  userId: string;
  collapsed: boolean;
}) {
  const { orgId } = useCurrentOrg();
  if (!orgId) return null;

  return (
    <div
      key={`${userId}:${orgId}`}
      role="group"
      aria-label="Minha agenda"
      className="personal-agenda"
      data-collapsed={collapsed || undefined}
    >
      <p aria-hidden="true">Minha agenda</p>
      <CronogramaGoogleStatusButton personal />
      <CronogramaPushStatusButton personal />
    </div>
  );
}
