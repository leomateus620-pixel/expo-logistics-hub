import { PersonalAgendaHelp } from '@/components/commissions/PersonalAgendaHelp';
import { memo } from 'react';
import { ChevronDown, BellRing, Loader2, Smartphone } from 'lucide-react';
import { toast } from 'sonner';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { usePushRegistration } from '@/hooks/usePushRegistration';

const STATUS_MESSAGES: Record<string, string> = {
  registered: 'Avisos ativados neste aparelho.',
  'not-configured': 'O serviço de avisos ainda não está configurado. Fale com o administrador.',
  unsupported: 'Este navegador não suporta avisos no celular.',
  'open-in-new-tab': 'Abra o sistema em uma aba própria (ou pelo app instalado) para ativar os avisos.',
  denied: 'Os avisos foram bloqueados. Libere as notificações nas configurações do navegador.',
  error: 'Não foi possível confirmar os avisos. Tente novamente.',
};

/** Compact push notification control living inside the Agenda Fenasoja command bar. */
export const CronogramaPushStatusButton = memo(function CronogramaPushStatusButton({ personal = false }: { personal?: boolean }) {
  const { status, busy, hasDevice, enable, disable, configured } = usePushRegistration();

  const signal = busy ? 'busy' : hasDevice ? 'connected' : configured ? 'offline' : 'attention';

  const handleEnable = async () => {
    const result = await enable();
    if (result === 'registered') {
      toast.success(STATUS_MESSAGES.registered);
    } else {
      toast.error(STATUS_MESSAGES[result] ?? STATUS_MESSAGES.error);
    }
  };

  const handleDisable = async () => {
    if (await disable()) toast.success('Avisos desativados neste aparelho.');
    else toast.error('Não foi possível desativar os avisos. Tente novamente.');
  };

  const stateLabel = busy ? 'Verificando avisos…' : status === 'error' ? 'Não foi possível confirmar os avisos' : hasDevice
    ? 'Avisos ativos neste aparelho'
    : configured
      ? 'Avisos desativados neste aparelho'
      : 'Serviço de avisos indisponível';

  return (
    <Popover>
      <PopoverTrigger asChild>
        <button
          type="button"
          className="cronograma-command-chip cronograma-command-chip--push focus-ring"
          data-signal={signal}
          aria-label={`Notificações no celular: ${stateLabel}`}
        >
          <span className="cronograma-command-chip__glyph" aria-hidden="true">
            <BellRing className="h-[18px] w-[18px]" />
          </span>
          <span className={personal ? 'personal-agenda__label' : 'lg:hidden'}>Notificações</span>
          <span className="cronograma-command-signal" aria-hidden="true" />
          {personal && <ChevronDown className="personal-agenda__chevron" aria-hidden="true" />}
        </button>
      </PopoverTrigger>

      <PopoverContent align={personal ? 'start' : 'end'} sideOffset={8} collisionPadding={12}
          className={personal ? 'cronograma-command-popover personal-agenda__panel' : 'cronograma-command-popover'}>
        <header className="cronograma-command-popover__head">
          <BellRing className="h-[22px] w-[22px]" aria-hidden="true" />
          <div className="min-w-0">
            <p className="cronograma-command-popover__eyebrow">Notificações</p>
            <h3 className="cronograma-command-popover__title">Avisos no celular</h3>
          </div>
        </header>

        <p className="cronograma-command-popover__state" data-signal={signal} aria-live="polite">
          <span className="cronograma-command-signal" aria-hidden="true" />
          {stateLabel}
        </p>

        <p className="cronograma-command-popover__text">
          Ative os avisos e permita as notificações no navegador. Neste aparelho, você recebe os lembretes da sua conta e os avisos de novos vínculos com eventos.
        </p>

        {!configured && (
          <p className="cronograma-command-popover__text">{STATUS_MESSAGES['not-configured']}</p>
        )}

        {status !== 'idle' && status !== 'registered' && configured && (
          <p className="cronograma-command-popover__text">{STATUS_MESSAGES[status]}</p>
        )}

        {personal && <PersonalAgendaHelp service="push" />}

        <div className="cronograma-command-popover__actions">
          <button
            type="button"
            className="cronograma-command-popover__cta"
            onClick={handleEnable}
            disabled={busy || !configured}
          >
            {busy ? <Loader2 className="animate-spin" aria-hidden="true" /> : <Smartphone aria-hidden="true" />}
            <span>{hasDevice ? 'Reativar neste aparelho' : 'Ativar avisos'}</span>
          </button>

          {hasDevice && (
            <button
              type="button"
              className="cronograma-command-popover__ghost"
              onClick={handleDisable}
              disabled={busy}
            >
              <span>Desativar</span>
            </button>
          )}
        </div>
      </PopoverContent>
    </Popover>
  );
});
