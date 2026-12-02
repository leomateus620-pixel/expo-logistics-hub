import { render, screen, fireEvent } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { afterEach, expect, it, vi } from 'vitest';
import { getCommissionModule } from '@/modules/commissions/commissionRegistry';
import GastroAccessGuard from './AccessGuard';

const {access} = vi.hoisted(() => ({
  access: {data:null as object|null,isSuccess:false,isPending:false,isFetching:false,isFetchedAfterMount:false,isError:false,refetch:vi.fn()},
}));
vi.mock('./context',()=>({useGastroContext:()=>access}));
vi.mock('@/components/commissions/ModuleNotAuthorizedPage',()=>({default:()=> <p>Sem acesso ao módulo</p>}));
afterEach(()=>{Object.assign(access,{data:null,isSuccess:false,isPending:false,isFetching:false,isFetchedAfterMount:false,isError:false});vi.clearAllMocks();});

it('aguarda o servidor com acesso antigo em cache e descarta os dados do módulo quando o vínculo é revogado',()=>{
  const client = new QueryClient();
  const financeKey=['gastronomia','pessoa','projeto','finance'];
  const contextKey=['gastronomia','pessoa','context','organizacao'];
  client.setQueryData(financeKey,{balance:125});
  client.setQueryData(contextKey,{project_id:'projeto'});
  client.setQueryData(['outro-modulo'],{keep:true});
  const element=()=> <QueryClientProvider client={client}><MemoryRouter><GastroAccessGuard module={getCommissionModule('gastronomia')!}>
    <p>Diário autorizado</p></GastroAccessGuard></MemoryRouter></QueryClientProvider>;
  Object.assign(access,{data:{project_id:'projeto'},isSuccess:true,isFetching:true});
  const view=render(element());
  expect(screen.getByText('Consultando acesso à Gastronomia…')).toBeInTheDocument();
  expect(screen.queryByText('Diário autorizado')).not.toBeInTheDocument();
  Object.assign(access,{isFetching:false,isFetchedAfterMount:true});
  view.rerender(element());
  expect(screen.getByText('Diário autorizado')).toBeInTheDocument();
  access.data=null;
  view.rerender(element());
  expect(screen.getByText('Sem acesso ao módulo')).toBeInTheDocument();
  expect(client.getQueryData(financeKey)).toBeUndefined();
  expect(client.getQueryData(contextKey)).toBeDefined();
  expect(client.getQueryData(['outro-modulo'])).toEqual({keep:true});
  Object.assign(access,{isSuccess:false,isError:true});
  view.rerender(element());
  fireEvent.click(screen.getByRole('button',{name:'Tentar novamente'}));
  expect(access.refetch).toHaveBeenCalledOnce();expect(screen.queryByText('Diário autorizado')).not.toBeInTheDocument();
  client.clear();
});
