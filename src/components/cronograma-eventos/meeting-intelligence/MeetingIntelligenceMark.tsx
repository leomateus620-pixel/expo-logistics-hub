import { cn } from '@/lib/utils';

export type MeetingIntelligenceMarkState =
  | 'idle'
  | 'recording'
  | 'processing'
  | 'ready'
  | 'blocked';

interface MeetingIntelligenceMarkProps {
  className?: string;
  state?: MeetingIntelligenceMarkState;
}

export function MeetingIntelligenceMark({
  className,
  state = 'idle',
}: MeetingIntelligenceMarkProps) {
  return (
    <svg
      aria-hidden="true"
      className={cn('agenda-meeting-mark', className)}
      data-state={state}
      focusable="false"
      viewBox="0 0 32 32"
    >
      <path fill="#265b44" d="M3 20C.7 13.8 4.8 6.7 11.3 4.5c4.3-1.5 10.1-1 14.7-2.2-1.2 5.3-5.3 8.6-11.1 9.7C9.4 13.1 5.8 15.7 3 20Z" />
      <path fill="oklch(var(--brand-gold-500))" stroke="oklch(var(--brand-gold-700))" strokeWidth=".6" d="M29 12c2.3 6.2-1.8 13.3-8.3 15.5-4.3 1.5-10.1 1-14.7 2.2 1.2-5.3 5.3-8.6 11.1-9.7 5.5-1.1 9.1-3.7 11.9-8Z" />
      <path fill="none" stroke="#184731" strokeWidth="2.3" strokeLinecap="round" d="M10 17.5v2m4-5.4v5.4m4-7.8v6m4-6v2" />
    </svg>
  );
}
