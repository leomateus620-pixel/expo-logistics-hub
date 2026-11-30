import { useState, type FormEvent } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { CalendarDays, ChevronDown } from 'lucide-react';
import type { GastroContext } from './context';
import { gastroRpc } from './shared';

export function CalendarForm({ context }: { context: GastroContext }) {
  const client = useQueryClient();
  const [start, setStart] = useState(context.starts_on || ''),
    [end, setEnd] = useState(context.ends_on || '');
  const [message, setMessage] = useState(''),
    [busy, setBusy] = useState(false);
  async function save(e: FormEvent) {
    e.preventDefault();
    if (busy) return;
    setBusy(true);
    setMessage('');
    try {
      await gastroRpc('gastro_set_calendar', {
        p_project: context.project_id,
        p_start: start,
        p_end: end,
        p_version: context.version,
      });
      await client.invalidateQueries({ queryKey: ['gastronomia'] });
      setMessage('Calendário salvo.');
    } catch (error) {
      setMessage(error instanceof Error ? error.message : 'Erro ao salvar calendário.');
    } finally {
      setBusy(false);
    }
  }
  return (
    <details className="gastro-calendar">
      <summary>
        <CalendarDays size={19} />
        <span>{context.starts_on ? 'Calendário da feira' : 'Definir calendário da feira'}</span>
        <ChevronDown className="gastro-chevron" size={16} />
      </summary>
      <form onSubmit={save} className="flex flex-wrap items-end gap-3 p-4 pt-1">
        <label>
          Primeiro dia
          <input
            type="date"
            required
            min="2028-01-01"
            max="2028-12-31"
            value={start}
            onChange={(e) => setStart(e.target.value)}
          />
        </label>
        <label>
          Último dia
          <input
            type="date"
            required
            min={start || '2028-01-01'}
            max="2028-12-31"
            value={end}
            onChange={(e) => setEnd(e.target.value)}
          />
        </label>
        <button disabled={busy} className="gastro-action">
          {busy ? 'Salvando…' : 'Salvar calendário'}
        </button>
        <p role="status">{message}</p>
      </form>
    </details>
  );
}
