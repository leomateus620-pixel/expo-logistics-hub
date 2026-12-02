import { useQuery } from '@tanstack/react-query';
import { financeReport } from './finance';
import type { MenuProps } from './shared';

type Scope = Pick<MenuProps, 'projectId' | 'userId' | 'from' | 'to'>;

export function useFinanceReport({ projectId, userId, from, to }: Scope, enabled = true) {
  return useQuery({
    queryKey: ['gastronomia', userId, projectId, 'finance', from, to],
    queryFn: () => financeReport(projectId, from, to),
    enabled,
    retry: 1,
    meta: { persist: false },
    placeholderData: undefined,
  });
}
