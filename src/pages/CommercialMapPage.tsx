import CommercialMapWorkspace from '@/features/commercial-map/CommercialMapPage';
import { CommercialMapShell } from '@/features/commercial-map/components/shell/CommercialMapShell';

import type { PresidentOwner } from '@/features/commercial-map/presidency/usePresidentInventory';

export default function CommercialMapPage({
  president,
  suspended,
}: {
  president?: PresidentOwner;
  suspended?: boolean;
}) {
  return (
    <CommercialMapShell suspended={suspended}>
      <CommercialMapWorkspace president={president} suspended={suspended} />
    </CommercialMapShell>
  );
}
