import { useState, useId, type FormEvent } from 'react';
import {
  ArrowRight,
  Check,
  CalendarCheck2,
  History,
  Keyboard,
  LockKeyhole,
  Mic,
  Plus,
  SlidersHorizontal,
  Sunrise,
  UserRound,
  UsersRound,
  X,
} from 'lucide-react';
import { CRONOGRAMA_LOCATION_OPTIONS } from '@/lib/cronograma-location-options';
import type { Conversation } from './useConversation';
import { ActionButton, Tool } from './controls';
import type { Draft } from './transport';

export function PreferencesPanel({ c }: { c: Conversation }) {
  const { options: o, modify } = c;
  const rows: [string, string, boolean, (next: boolean) => void, boolean?][] = [
    ['Entrar em silêncio', 'Receber a saudação só na tela.', o.silent, (silent) => modify({ silent })],
    ['Somente texto', 'Desliga a leitura e o microfone.', o.textOnly, (textOnly) => modify({ textOnly })],
    [
      'Saudação falada',
      'Ouvir a assistente ao chegar no Portal.',
      o.greeting,
      (greeting) => modify({ greeting }),
      o.silent || o.textOnly,
    ],
    [
      'Conversa automática',
      'Ao tocar em “Conversar por voz”, inicia a escuta sem repetir a confirmação. O áudio vai para a ElevenLabs.',
      o.handsFree,
      (handsFree) => modify({ handsFree }),
      o.silent || o.textOnly,
    ],
    [
      'Leitura de dados privados',
      'Os valores e nomes são lidos no dispositivo só nesta sessão.',
      c.privateRead,
      c.privateToggle,
      o.textOnly,
    ],
    [
      'Tom neutro',
      'Receber uma saudação cordial, sem brincadeiras.',
      o.neutral,
      (neutral) => modify({ neutral }),
    ],
    [
      'Tom regional',
      'Um pouco mais de sotaque e expressões gaúchas na saudação.',
      o.regional,
      (regional) => modify({ regional }),
      o.neutral,
    ],
  ];
  return (
    <div className="fa-options">
      <h2>
        <SlidersHorizontal aria-hidden size={20} />
        Preferências
      </h2>
      {rows.map(([title, help, checked, change, disabled]) => (
        <label className="fa-toggle" key={title}>
          <span>
            <strong>{title}</strong>
            <small>{help}</small>
          </span>
          <input
            type="checkbox"
            role="switch"
            aria-label={title}
            checked={checked}
            disabled={disabled}
            onChange={(e) => change(e.currentTarget.checked)}
          />
        </label>
      ))}
      <label className="fa-speed">
        <span>
          Velocidade da fala <output>{o.speed.toLocaleString('pt-BR')}×</output>
        </span>
        <input
          type="range"
          min={0.75}
          max={1.35}
          step={0.05}
          value={o.speed}
          disabled={o.textOnly}
          onChange={(e) => modify({ speed: e.currentTarget.valueAsNumber })}
        />
      </label>
      <small>
        Estas preferências ficam neste navegador. A conversa e o áudio não são salvos no histórico do Portal.
      </small>
    </div>
  );
}
export function ConsentPanel({ c }: { c: Conversation }) {
  return (
    <div className="fa-consent">
      <h2>
        <Mic size={21} aria-hidden />
        Conversar por voz
      </h2>
      <p>
        Enquanto o microfone estiver ligado, a ElevenLabs recebe tua fala para transcrição. Evita dizer senhas
        ou informações confidenciais.
      </p>
      <p>
        A Fenasoja AI envia a frase final quando tu termina de falar. Para corrigir, toca na transcrição
        enquanto ela aparece.
      </p>
      <p>Minimizar a assistente pausa a escuta. Tu também pode desligar o microfone a qualquer momento.</p>
      <div className="fa-actions">
        <ActionButton icon={Mic} className="fa-primary" disabled={c.meeting} onClick={() => c.consent()}>
          Ativar microfone
        </ActionButton>
        <ActionButton icon={Keyboard} onClick={c.type}>
          Digitar
        </ActionButton>
      </div>
      <ActionButton className="fa-plain" icon={Mic} disabled={c.meeting} onClick={() => c.consent(true)}>
        Segurar para falar
      </ActionButton>
    </div>
  );
}
export function HistoryPanel({ c }: { c: Conversation }) {
  return (
    <div className="fa-history">
      <h2>
        <History aria-hidden size={21} />
        Nesta conversa
      </h2>
      <p>
        <LockKeyhole size={16} aria-hidden />
        As consultas ficam na memória desta sessão. Ao escolher uma, vou conferir o acesso de novo.
      </p>
      <ActionButton icon={Sunrise} onClick={() => c.daily('summary')}>
        Resumo de hoje
      </ActionButton>
      {c.history.length ? (
        <ul>
          {c.history.map((x, i) => (
            <li key={i}>
              <button type="button" onClick={() => c.readAgain(x)}>
                <time dateTime={x.asOf}>
                  {new Date(x.asOf).toLocaleTimeString('pt-BR', {
                    timeZone: 'America/Sao_Paulo',
                    hour: '2-digit',
                    minute: '2-digit',
                  })}
                </time>
                <span>
                  {x.label}
                  <small>Consultar novamente</small>
                </span>
                <ArrowRight size={17} aria-hidden />
              </button>
            </li>
          ))}
        </ul>
      ) : (
        <p>As consultas que tu fizer vão aparecer aqui.</p>
      )}
    </div>
  );
}
function Tags({ kind, initial }: { kind: 'people' | 'units'; initial: string[] }) {
  const [entries, setEntries] = useState(initial);
  const [text, setText] = useState('');
  const title = kind === 'people' ? 'Responsáveis' : 'Comissões';
  const Icon = kind === 'people' ? UserRound : UsersRound;
  const placeholder = kind === 'people' ? 'Nome completo' : 'Nome da comissão';
  function add() {
    const value = text.trim();
    if (!value || entries.includes(value)) return;
    setEntries((old) => [...old, value]);
    setText('');
  }
  return (
    <fieldset className="fa-tags">
      <legend>
        <Icon size={15} aria-hidden />
        {title}
      </legend>
      {entries.map((name, i) => (
        <span key={i}>
          {name}
          <input type="hidden" name={kind} value={name} />
          <Tool
            label={'Remover ' + name}
            icon={X}
            onClick={() => setEntries(entries.filter((_, k) => i !== k))}
          />
        </span>
      ))}
      <div>
        <input
          aria-label={placeholder}
          maxLength={150}
          name={kind}
          placeholder={placeholder}
          value={text}
          onKeyDown={(e) => {
            if (e.key === 'Enter' && !e.nativeEvent.isComposing) {
              e.preventDefault();
              add();
            }
          }}
          onChange={(e) => setText(e.currentTarget.value)}
        />
        <Tool
          label={kind === 'people' ? 'Adicionar responsável' : 'Adicionar comissão'}
          icon={Plus}
          disabled={!text.trim()}
          onClick={add}
        />
      </div>
    </fieldset>
  );
}
export function EditPanel({ c, draft }: { c: Conversation; draft: Draft }) {
  const locations = useId();
  const [error, setError] = useState('');
  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    const get = (key: string) => String(data.get(key) ?? '').trim();
    const list = (key: string) =>
      Array.from(
        new Set(
          data
            .getAll(key)
            .map((name) => String(name).trim())
            .filter(Boolean),
        ),
      );
    const people = list('people'),
      units = list('units');
    if (people.length > 12 || units.length > 8) {
      setError('Para um evento simples, escolhe até 12 pessoas e oito unidades.');
      return;
    }
    const fields = Object.fromEntries(
      ['title', 'date', 'start', 'end', 'place']
        .map((key) => [key, get(key)])
        .filter(([, value]) => value.length),
    );
    c.send({
      kind: 'edit',
      fields: {
        ...fields,
        ...(JSON.stringify(people) !== JSON.stringify(draft.people) ? { people } : {}),
        ...(JSON.stringify(units) !== JSON.stringify(draft.units) ? { units } : {}),
      },
    });
  }
  return (
    <form className="fa-edit" onSubmit={submit} autoComplete="off">
      <h2>
        <CalendarCheck2 aria-hidden size={20} />
        Ajustar reunião
      </h2>
      <label>
        Título
        <input name="title" type="text" minLength={3} maxLength={160} required defaultValue={draft.title} />
      </label>
      <label>
        Data
        <input name="date" type="date" defaultValue={draft.date} required />
      </label>
      <div className="fa-row">
        <label>
          Início
          <input name="start" type="time" defaultValue={draft.start} required />
        </label>
        <label>
          Fim
          <input name="end" type="time" defaultValue={draft.end} required />
        </label>
      </div>
      <label>
        Local
        <input
          name="place"
          type="text"
          list={locations}
          maxLength={150}
          defaultValue={draft.place}
          required
        />
      </label>
      <datalist id={locations}>
        {CRONOGRAMA_LOCATION_OPTIONS.map((x) => (
          <option key={x.code} value={x.label} />
        ))}
      </datalist>
      <Tags kind="people" initial={draft.people} />
      <Tags kind="units" initial={draft.units} />
      {error && <p role="alert">{error}</p>}
      <small>Vou validar os nomes e conferir os horários antes da confirmação.</small>
      <div className="fa-actions">
        <ActionButton type="submit" icon={Check} className="fa-primary">
          Revisar alterações
        </ActionButton>
        <ActionButton icon={X} onClick={() => c.open()}>
          Voltar
        </ActionButton>
      </div>
    </form>
  );
}
