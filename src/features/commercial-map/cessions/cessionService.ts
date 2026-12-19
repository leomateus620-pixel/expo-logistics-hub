import { supabase } from '@/integrations/supabase/client';

export interface CessionDetail {
  id: string;
  beneficiary: string;
  purpose: string;
  orgId: string;
  createdAt: string;
  total: number;
  lots: {
    id: string;
    entityId: string;
    code: string;
    block: string | null;
    number: string | null;
    area: number | null;
    value: number;
    original: { renewal: number | null; second: number | null };
  }[];
  transfers?: {
    at: string;
    code: string;
    from: string;
    to: string;
    previousLots: string[];
  }[];
  versions: {
    version: number;
    name: string | null;
    path: string | null;
    uploadedAt: string;
    signedAt: string | null;
  }[];
}

export async function cessionDetail(id: string) {
  const { data, error } = await supabase.rpc('space_cession_detail', {
    p_id: id,
  });
  if (error) throw new Error(error.message);
  return data as unknown as CessionDetail;
}

export function documentStatus(detail?: CessionDetail) {
  if (!detail) return 'Consultando documento…';
  if (!detail.versions.length) return 'Aguardando anexo';
  return detail.versions[0].signedAt ? 'Assinatura confirmada' : 'Aguardando assinatura';
}

export interface CessionIntent {
  id: string;
  projectId: string;
  operatorId: string;
  fair: boolean;
  beneficiary: string;
  exhibitor: string | null;
  purpose: string;
  lots: string[];
}

// An interrupted request may have committed. Retry its exact payload, even
// when a refresh now shows those lots as ceded. Never persist it in storage.
const pending = new Map<string, CessionIntent>();
const key = (project: string, operator: string) => project + ':' + operator;
export function pendingCession(project: string, operator: string) {
  return pending.get(key(project, operator));
}

export async function registerCession(intent: CessionIntent) {
  const owner = key(intent.projectId, intent.operatorId);
  const previous = pending.get(owner);
  if (previous && previous !== intent) throw new Error('Confira o registro anterior antes de continuar.');
  pending.set(owner, intent);
  const args = {
    p_id: intent.id,
    p_project: intent.projectId,
    p_purpose: intent.purpose,
    p_lots: intent.lots,
  };
  const { data, error } = intent.fair
    ? await supabase.rpc('register_fair_space_cession', args)
    : await supabase.rpc('register_space_cession', {
        ...args,
        p_beneficiary: intent.beneficiary,
        p_exhibitor: intent.exhibitor!,
      });
  if (error || data !== intent.id) {
    // Only definitive database rejections release this intent for editing.
    if (error && /^(P000[12]|23...|42501)$/.test(error.code)) pending.delete(owner);
    throw new Error(error?.message ?? 'Resposta de registro incompleta.');
  }
  pending.delete(owner);
  return data;
}

export async function signCession(id: string, version: number) {
  const { error } = await supabase.rpc('sign_cession_contract', {
    p_id: id,
    p_version: version,
  });
  if (error) throw new Error(error.message);
}
