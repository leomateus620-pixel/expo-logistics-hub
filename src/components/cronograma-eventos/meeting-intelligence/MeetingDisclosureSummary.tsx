import { ChevronDown, type LucideIcon } from 'lucide-react';

interface MeetingDisclosureSummaryProps {
  icon: LucideIcon;
  label: string;
  count?: number;
}

export function MeetingDisclosureSummary({ icon: Icon, label, count }: MeetingDisclosureSummaryProps) {
  return (
    <summary className="meeting-disclosure-heading">
      <span className="meeting-disclosure-heading__icon"><Icon size={18} aria-hidden="true" /></span>
      <span>{label}</span>
      {count !== undefined && <span className="meeting-disclosure-heading__count">{count}</span>}
      <ChevronDown size={17} className="meeting-disclosure-heading__chevron" aria-hidden="true" />
    </summary>
  );
}
