import { supabase } from '@/integrations/supabase/client';

export interface ReportSection {
  title: string;
  source: string;
  columns: string[];
  rows: string[][];
}

export interface MenuProps {
  projectId: string;
  userId: string;
  day: string;
  from: string;
  to: string;
}

export interface Indicator {
  label: string;
  value: string;
  menu: string;
  params?: Record<string, string>;
}

export async function gastroRpc<T>(name: string, args: Record<string, unknown>): Promise<T> {
  const { data, error } = await supabase.rpc(name as never, args as never);
  if (error) throw new Error(error.message);
  return data as T;
}

interface ExportOptions {
  title: string;
  period: string;
  operator: string;
  projectId: string;
  userId: string;
  sections: ReportSection[];
  print?: boolean;
  viewer?: Window | null;
}

export async function exportReport(options: ExportOptions) {
  // Open the print target during the user gesture. Populate it only after authorization.
  const viewer = options.print
    ? options.viewer === undefined
      ? window.open('', '_blank')
      : options.viewer
    : null;
  try {
    if (options.print && !viewer) throw new Error('Permita abrir a janela de impressão.');
    if (viewer) viewer.opener = null;
    const { data, error } = await supabase.auth.getUser();
    if (error || !data.user || data.user.id !== options.userId)
      throw new Error('Sessão alterada. Abra o relatório novamente.');
    await gastroRpc('gastro_assert_project', { p_project: options.projectId });
    const { buildGastroPdf } = await import('./reportPdf');
    const doc = buildGastroPdf(options);
    if (viewer) {
      doc.autoPrint();
      const url = URL.createObjectURL(doc.output('blob'));
      viewer.location.replace(url);
      window.setTimeout(() => URL.revokeObjectURL(url), 120000);
    } else {
      doc.save('Gastronomia 2028 - ' + options.title.replace(/[^\p{L}\p{N} -]/gu, '') + '.pdf');
    }
  } catch (error) {
    viewer?.close();
    throw error;
  }
}
