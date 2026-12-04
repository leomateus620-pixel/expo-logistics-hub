import CommercialMapWorkspace from '@/features/commercial-map/CommercialMapPage';
import { CommercialMapShell } from '@/features/commercial-map/components/shell/CommercialMapShell';

import type { PresidentOwner } from '@/features/commercial-map/presidency/usePresidentInventory';

export default function CommercialMapPage({ president }: { president?: PresidentOwner }) {
  return (
    <CommercialMapShell>
      <CommercialMapWorkspace president={president} />
    </CommercialMapShell>
  );
}
