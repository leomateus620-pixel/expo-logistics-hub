import { WorkersLauncherSlot } from '@/components/WorkersLauncherSlot';
import { GastroEmblem } from './GastroEmblem';
import { useState, type FormEvent } from 'react';
import { CalendarDays, CalendarRange, CalendarFold, Check, ChevronDown, Columns2 } from 'lucide-react';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { displayDay, isEditionDay, localDay, periodLabel, type readPeriod } from './period';
import type { GastroContext } from './context';

export function comparisonPeriod(params: URLSearchParams) {
  const from = params.get('compararDe'),
    to = params.get('compararAte');
  return isEditionDay(from, 2028) && isEditionDay(to, 2028) && from <= to ? { from, to } : null;
}
type Period = ReturnType<typeof readPeriod>;
export function DashboardHeader({
  context,
  period,
  params,
  apply,
}: {
  context: GastroContext;
  period: Period;
  params: URLSearchParams;
  apply: (p: URLSearchParams) => void;
}) {
  const compare = comparisonPeriod(params);
  const [open, setOpen] = useState(false);
  const [mode, setMode] = useState(period.mode),
    [from, setFrom] = useState(period.from),
    [to, setTo] = useState(period.to);
  const [enabled, setEnabled] = useState(!!compare),
    [baseFrom, setBaseFrom] = useState(''),
    [baseTo, setBaseTo] = useState('');
  const [error, setError] = useState('');
  const bounds = { min: context.edition + '-01-01', max: context.edition + '-12-31' };
  function toggle(value: boolean) {
    if (value) {
      setMode(period.mode);
      setFrom(period.from);
      setTo(period.to);
      setEnabled(!!compare);
      setBaseFrom(compare?.from || '');
      setBaseTo(compare?.to || '');
      setError('');
    }
    setOpen(value);
  }
  function save(event: FormEvent) {
    event.preventDefault();
    if ((mode === 'intervalo' && from > to) || (enabled && baseFrom > baseTo)) {
      setError('A data final deve ser igual ou posterior à inicial.');
      return;
    }
    const next = new URLSearchParams(params);
    for (const key of ['de', 'ate', 'dia', 'compararDe', 'compararAte']) next.delete(key);
    next.set('periodo', mode);
    if (mode === 'dia') next.set('dia', from);
    if (mode === 'intervalo') {
      next.set('de', from);
      next.set('ate', to);
      next.set('dia', from);
    }
    if (enabled) {
      next.set('compararDe', baseFrom);
      next.set('compararAte', baseTo);
    }
    apply(next);
    setOpen(false);
  }
  const label = period.mode === 'edicao' ? 'Edição inteira' : periodLabel(period.from, period.to);
  return (
    <header className="gastro-dashboard-header">
      <div className="gastro-heading-lockup">
        <GastroEmblem />
        <div><h1>Painel da Gastronomia</h1>
          <p className="gastro-period-caption">{period.from === period.to && localDay() === period.from ? 'Hoje · ' : ''}{periodLabel(period.from, period.to)}</p>
        </div>
        <WorkersLauncherSlot />
      </div>
      <Popover open={open} onOpenChange={toggle}>
        <PopoverTrigger asChild>
          <button
            className="gastro-period-trigger"
            aria-label={'Selecionar período · ' + label + (compare ? ' · comparação ligada' : '')}
          >
            <CalendarRange aria-hidden size={19} />
            <span>{period.mode === 'dia' ? 'Dia' : period.mode === 'intervalo' ? 'Intervalo' : 'Edição'}</span>
            {compare && <Columns2 aria-label="Comparação ligada" size={15} />}
            <ChevronDown aria-hidden size={14} />
          </button>
        </PopoverTrigger>
        <PopoverContent align="end" className="gastro-sheet gastro-period-picker">
          <form onSubmit={save}>
            <h2>Período do painel</h2>
            <div className="gastro-period-modes">
              {[
                { id: 'dia' as const, label: 'Dia', Icon: CalendarDays },
                { id: 'intervalo' as const, label: 'Intervalo', Icon: CalendarRange },
                { id: 'edicao' as const, label: 'Edição', Icon: CalendarFold },
              ].map(({ id, label, Icon }) => (
                <button type="button" key={id} aria-pressed={mode === id} onClick={() => setMode(id)}>
                  <Icon size={17} />
                  {label}
                </button>
              ))}
            </div>
            {mode !== 'edicao' && (
              <div className="gastro-date-pair">
                <label>
                  {mode === 'dia' ? 'Dia da feira' : 'De'}
                  <input
                    type="date"
                    required
                    {...bounds}
                    value={from}
                    onChange={(e) => setFrom(e.target.value)}
                  />
                </label>
                {mode === 'intervalo' && (
                  <label>
                    Até
                    <input
                      type="date"
                      required
                      {...bounds}
                      min={from || bounds.min}
                      value={to}
                      onChange={(e) => setTo(e.target.value)}
                    />
                  </label>
                )}
              </div>
            )}
            {mode === 'edicao' && <p>Fenasoja {context.edition}</p>}
            <label className="gastro-compare-toggle">
              <Columns2 size={17} />
              Comparar com outro período
              <input type="checkbox" checked={enabled} onChange={(e) => setEnabled(e.target.checked)} />
            </label>
            {enabled && (
              <div className="gastro-date-pair">
                <label>
                  Comparar de
                  <input
                    type="date"
                    required
                    {...bounds}
                    value={baseFrom}
                    onChange={(e) => setBaseFrom(e.target.value)}
                  />
                </label>
                <label>
                  Comparar até
                  <input
                    type="date"
                    required
                    {...bounds}
                    min={baseFrom || bounds.min}
                    value={baseTo}
                    onChange={(e) => setBaseTo(e.target.value)}
                  />
                </label>
              </div>
            )}
            {error && <p role="alert">{error}</p>}
            <button className="gastro-action" type="submit">
              <Check size={16} />
              Aplicar período
            </button>
          </form>
        </PopoverContent>
      </Popover>
      {compare && (
        <p className="gastro-active-comparison">
          Comparação · {displayDay(compare.from)} a {displayDay(compare.to)}
        </p>
      )}
    </header>
  );
}
