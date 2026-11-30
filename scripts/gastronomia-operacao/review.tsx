import {createRoot} from 'react-dom/client';
import {BrowserRouter} from 'react-router-dom';
import '@/styles/tokens.css';
import '@/index.css';
import CommissionLayout from '@/components/commissions/CommissionLayout';
import {GastroMapPreviewScope} from '@/features/gastronomia/MapPreviewScope';
import GastronomiaPage from '@/features/gastronomia/GastronomiaPage';
import {QueryClientProvider,QueryClient} from '@tanstack/react-query';
import {Toaster} from 'sonner';
import {getCommissionModule} from '@/modules/commissions/commissionRegistry';
const module = getCommissionModule('gastronomia')!;
const root = document.getElementById('root')!;
if (window.parent !== window && window.location.pathname === '/comissoes/gastronomia/maquete-3d') {
  void import('@/features/gastronomia/mountParkFrame').then(({ mountParkFrame }) => mountParkFrame(root));
} else {
  createRoot(root).render(<QueryClientProvider client={new QueryClient()}><BrowserRouter><GastroMapPreviewScope><CommissionLayout module={module}><GastronomiaPage/><Toaster/></CommissionLayout></GastroMapPreviewScope></BrowserRouter></QueryClientProvider>);
}
