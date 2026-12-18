import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { MemoryRouter } from '@/lib/app-router-testing';
import ExhibitorOriginsPage from './ExhibitorOriginsPage';
import { CommercialDashboardSalesSummary } from '../dashboard/CommercialDashboardSalesSummary';
import type {
  ExhibitorOriginsSummaryPayload,
  MunicipalityDetailPayload,
  OriginRoadRoutesPayload,
} from './types';

const mocks = vi.hoisted(() => ({
  rpc: vi.fn(),
  capabilities: {
    capSet: new Set<string>(['map.view', 'map.analytics.view', 'map.manage_sales', 'map.manage_contracts']),
    isLoading: false,
  },
  org: {
    orgId: '11111111-1111-4111-8111-111111111111',
    myRole: 'member',
    isLoading: false,
  },
}));

vi.mock('@/integrations/supabase/client', () => ({
  supabase: { rpc: mocks.rpc },
}));

vi.mock('@/hooks/useCapabilities', () => ({
  useCapabilities: () => ({
    capSet: mocks.capabilities.capSet,
    hasCapability: (cap: string) => mocks.capabilities.capSet.has(cap),
    isLoading: mocks.capabilities.isLoading,
  }),
}));

vi.mock('@/hooks/useCurrentOrg', () => ({
  useCurrentOrg: () => mocks.org,
}));

const PROJECT_ID = '22222222-2222-4222-8222-222222222222';

function makeSummary(overrides?: Partial<ExhibitorOriginsSummaryPayload>): ExhibitorOriginsSummaryPayload {
  return {
    projectId: PROJECT_ID,
    headquarters: {
      ibgeCode: '4317202',
      name: 'Santa Rosa',
      uf: 'RS',
      parkName: 'Parque de Exposições Alfredo Leandro Carlson',
      parkLat: -27.84502,
      parkLng: -54.47892,
    },
    capabilities: {
      canViewDetails: true,
      canOpenSaleLinks: true,
    },
    provenance: {
      salesUpdatedAt: '2026-12-18T14:30:00Z',
      cnpjBatchCompetencia: '2026-12',
      cnpjBatchProcessedAt: '2026-12-18T12:00:00Z',
      cnpjBatchSource: 'Receita Federal · Dados Abertos CNPJ',
      ibgeSource: 'IBGE Localidades & Malhas Territoriais',
    },
    reconciliation: {
      activeRecords: 264,
      pendingSignatureRecords: 20,
      confirmedSignatureRecords: 244,
      partialSignatureRecords: 0,
      legacyUnverifiedRecords: 0,
      confirmedCnpjOrders: 223,
      confirmedCpfOrders: 21,
      confirmedInvalidDocOrders: 0,
      confirmedDistinctCnpjs: 216,
      locatedDistinctCnpjs: 216,
      unconfirmedMunicipalityCnpjs: 0,
      divergentExhibitorDocOrders: 1,
      confirmedCnpjLots: 942,
      excludedCessionLots: 2,
    },
    roadRouteCoverage: {
      totalExternalMunicipalities: 6,
      coveredExternalMunicipalities: 5,
      provider: 'osrm-self-hosted',
      datasetVersion: 'br-2026-12',
      attribution: 'OSRM / OpenStreetMap',
    },
    municipalities: [
      {
        ibgeCode: '4317202',
        name: 'Santa Rosa',
        uf: 'RS',
        lat: -27.8706,
        lng: -54.4814,
        isHeadquarters: true,
        cnpjCount: 73,
        orderCount: 76,
        lotCount: 310,
        geodesicDistanceKm: 2.8,
        roadDistanceKm: null,
        roadDurationSeconds: null,
        hasRoadRoute: false,
      },
      {
        ibgeCode: '4317905',
        name: 'Santo Cristo',
        uf: 'RS',
        lat: -27.8236,
        lng: -54.6631,
        isHeadquarters: false,
        cnpjCount: 13,
        orderCount: 14,
        lotCount: 44,
        geodesicDistanceKm: 18.3,
        roadDistanceKm: 23.4,
        roadDurationSeconds: 1440,
        hasRoadRoute: true,
      },
      {
        ibgeCode: '4321808',
        name: 'Três de Maio',
        uf: 'RS',
        lat: -27.7731,
        lng: -54.2397,
        isHeadquarters: false,
        cnpjCount: 10,
        orderCount: 11,
        lotCount: 38,
        geodesicDistanceKm: 24.9,
        roadDistanceKm: 29.1,
        roadDurationSeconds: 1680,
        hasRoadRoute: true,
      },
      {
        ibgeCode: '4317509',
        name: 'Santo Ângelo',
        uf: 'RS',
        lat: -28.2989,
        lng: -54.2628,
        isHeadquarters: false,
        cnpjCount: 5,
        orderCount: 5,
        lotCount: 18,
        geodesicDistanceKm: 54.7,
        roadDistanceKm: 67.8,
        roadDurationSeconds: 3840,
        hasRoadRoute: true,
      },
      {
        ibgeCode: '4204202',
        name: 'Chapecó',
        uf: 'SC',
        lat: -27.1004,
        lng: -52.6152,
        isHeadquarters: false,
        cnpjCount: 7,
        orderCount: 7,
        lotCount: 24,
        geodesicDistanceKm: 201.9,
        roadDistanceKm: null,
        roadDurationSeconds: null,
        hasRoadRoute: false,
      },
      {
        ibgeCode: '4106902',
        name: 'Curitiba',
        uf: 'PR',
        lat: -25.429,
        lng: -49.2671,
        isHeadquarters: false,
        cnpjCount: 7,
        orderCount: 8,
        lotCount: 27,
        geodesicDistanceKm: 583.1,
        roadDistanceKm: 742.5,
        roadDurationSeconds: 35400,
        hasRoadRoute: true,
      },
      {
        ibgeCode: '3550308',
        name: 'São Paulo',
        uf: 'SP',
        lat: -23.5505,
        lng: -46.6333,
        isHeadquarters: false,
        cnpjCount: 1,
        orderCount: 1,
        lotCount: 4,
        geodesicDistanceKm: 912.6,
        roadDistanceKm: 1148.0,
        roadDurationSeconds: 51600,
        hasRoadRoute: true,
      },
    ],
    ...overrides,
  };
}

function makeSantoCristoDetail(canOpenSaleLinks = true): MunicipalityDetailPayload {
  return {
    municipality: {
      ibgeCode: '4317905',
      name: 'Santo Cristo',
      uf: 'RS',
    },
    total: 13,
    limit: 25,
    offset: 0,
    canOpenSaleLinks,
    rows: [
      {
        cnpj: '00394460000141',
        tradeName: 'Cooperativa Fronteira Noroeste',
        legalName: 'COOPERATIVA AGROINDUSTRIAL FRONTEIRA NOROESTE LTDA',
        displayName: 'Cooperativa Fronteira Noroeste',
        lotCount: 6,
        orderCount: 2,
        exhibitorDocumentDivergence: true,
        orders: canOpenSaleLinks
          ? [
              { orderId: 'ord-sc-1', reference: 'PED-2028-0101', lotCount: 4 },
              { orderId: 'ord-sc-2', reference: 'PED-2028-0144', lotCount: 2 },
            ]
          : [],
      },
    ],
  };
}

const ROAD_ROUTES_PAYLOAD: OriginRoadRoutesPayload = {
  projectId: PROJECT_ID,
  destination: {
    key: 'PARQUE_FENASOJA_SANTA_ROSA',
    label: 'Parque de Exposições Alfredo Leandro Carlson',
    lat: -27.84502,
    lng: -54.47892,
  },
  totalExternalMunicipalities: 6,
  coveredMunicipalities: 5,
  missingMunicipalities: [{ ibgeCode: '4204202', name: 'Chapecó', uf: 'SC' }],
  routes: [
    {
      ibgeCode: '4317905',
      provider: 'osrm-self-hosted',
      attribution: 'OSRM / OpenStreetMap',
      datasetVersion: 'br-2026-12',
      distanceKm: 23.4,
      durationSeconds: 1440,
      coordinates: [
        [-54.6631, -27.8236],
        [-54.57, -27.84],
        [-54.47892, -27.84502],
      ],
    },
    {
      ibgeCode: '3550308',
      provider: 'osrm-self-hosted',
      attribution: 'OSRM / OpenStreetMap',
      datasetVersion: 'br-2026-12',
      distanceKm: 1148.0,
      durationSeconds: 51600,
      coordinates: [
        [-46.6333, -23.5505],
        [-50.5, -26.0],
        [-54.47892, -27.84502],
      ],
    },
  ],
};

function renderOrigins(initialEntry = `/mapa-comercial/origem-expositores?projectId=${PROJECT_ID}`) {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  return render(
    <QueryClientProvider client={client}>
      <MemoryRouter initialEntries={[initialEntry]}>
        <ExhibitorOriginsPage />
      </MemoryRouter>
    </QueryClientProvider>,
  );
}

afterEach(() => {
  cleanup();
  vi.resetAllMocks();
  mocks.capabilities.capSet = new Set(['map.view', 'map.analytics.view', 'map.manage_sales', 'map.manage_contracts']);
  mocks.capabilities.isLoading = false;
  mocks.org.isLoading = false;
});

describe('ExhibitorOriginsPage · leitura editorial, interações e segurança', () => {
  it('renders Santa Rosa, Santo Cristo, Três de Maio, Santo Ângelo and SC/PR/SP origins, and opens identical detail via map, keyboard and list', async () => {
    mocks.rpc.mockImplementation((fn: string, params: Record<string, unknown>) => {
      if (fn === 'get_commercial_exhibitor_origins_summary') {
        return Promise.resolve({ data: makeSummary(), error: null });
      }
      if (fn === 'get_commercial_exhibitor_origins_municipality_detail') {
        expect(params.p_ibge_code).toBe('4317905');
        return Promise.resolve({ data: makeSantoCristoDetail(true), error: null });
      }
      return Promise.resolve({ data: null, error: null });
    });

    renderOrigins();

    // Verify all key cities from RS, SC, PR and SP render in the ranked list
    await screen.findByRole('heading', { name: 'Origem dos expositores' });
    expect(screen.getAllByText('Santa Rosa').length).toBeGreaterThanOrEqual(1);
    expect(screen.getAllByText('Santo Cristo').length).toBeGreaterThanOrEqual(1);
    expect(screen.getAllByText('Três de Maio').length).toBeGreaterThanOrEqual(1);
    expect(screen.getAllByText('Santo Ângelo').length).toBeGreaterThanOrEqual(1);
    expect(screen.getAllByText('Chapecó').length).toBeGreaterThanOrEqual(1);
    expect(screen.getAllByText('Curitiba').length).toBeGreaterThanOrEqual(1);
    expect(screen.getAllByText('São Paulo').length).toBeGreaterThanOrEqual(1);

    // Summary payload must not trigger road routes until explicitly requested
    expect(mocks.rpc).not.toHaveBeenCalledWith('get_commercial_exhibitor_origins_road_routes', expect.anything());

    // 1) Click via map marker -> instant optimistic selection + Nome fantasia + Razão social + CNPJ + sale link
    const santoCristoMarker = screen.getByRole('button', { name: /Santo Cristo\/RS — 13 CNPJs/i });
    fireEvent.click(santoCristoMarker);

    // Header appears synchronously before detail settles
    expect(screen.getByRole('heading', { name: 'Santo Cristo/RS' })).toBeInTheDocument();

    await screen.findByText('Cooperativa Fronteira Noroeste');
    expect(screen.getByText('Nome fantasia')).toBeInTheDocument();
    expect(screen.getByText('COOPERATIVA AGROINDUSTRIAL FRONTEIRA NOROESTE LTDA')).toBeInTheDocument();
    expect(screen.getByText('00.394.460/0001-41')).toBeInTheDocument();
    expect(screen.getByText(/CNPJ da contratação preservado · conferir divergência/i)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /PED-2028-0101/i })).toBeInTheDocument();

    // Back to list and open via keyboard Enter on map marker
    fireEvent.click(screen.getByRole('button', { name: /Todos os municípios/i }));
    fireEvent.keyDown(santoCristoMarker, { key: 'Enter' });
    await screen.findByText('Cooperativa Fronteira Noroeste');

    // Back to list and open via list row
    fireEvent.click(screen.getByRole('button', { name: /Todos os municípios/i }));
    const listRow = screen
      .getAllByText('Santo Cristo')
      .map((el) => el.closest('button'))
      .find((btn): btn is HTMLButtonElement => Boolean(btn))!;
    fireEvent.click(listRow);
    await screen.findByText('Cooperativa Fronteira Noroeste');
  });

  it('switches between Municípios and Conexões a Santa Rosa (Geográficas vs Rodoviárias) with honest coverage', async () => {
    mocks.rpc.mockImplementation((fn: string) => {
      if (fn === 'get_commercial_exhibitor_origins_summary') {
        return Promise.resolve({ data: makeSummary(), error: null });
      }
      if (fn === 'get_commercial_exhibitor_origins_road_routes') {
        return Promise.resolve({ data: ROAD_ROUTES_PAYLOAD, error: null });
      }
      return Promise.resolve({ data: null, error: null });
    });

    const { container } = renderOrigins();
    await screen.findByRole('heading', { name: 'Origem dos expositores' });

    // Default Municípios mode: zero connection lines
    expect(container.querySelectorAll('.origins-connection-path').length).toBe(0);

    // Switch to Conexões a Santa Rosa -> renders 6 external geodesic arcs (excluding Santa Rosa HQ self-route)
    fireEvent.click(screen.getByRole('button', { name: /Conexões a Santa Rosa/i }));
    expect(screen.getByRole('button', { name: /Conexões geográficas/i })).toHaveAttribute('aria-pressed', 'true');
    expect(container.querySelectorAll('.origins-connection-path').length).toBe(6);

    // Switch to Rotas rodoviárias -> loads batch road routes lazily and shows real coverage & missing city
    fireEvent.click(screen.getByRole('button', { name: /Rotas rodoviárias/i }));
    await waitFor(() =>
      expect(mocks.rpc).toHaveBeenCalledWith('get_commercial_exhibitor_origins_road_routes', {
        p_project_id: PROJECT_ID,
      }),
    );
    await screen.findByText(/Cobertura rodoviária:/i);
    expect(screen.getByText(/Chapecó\/SC/i)).toBeInTheDocument();
    // Max distance KPI switches to road method label
    expect(screen.getByText('Rota rodoviária')).toBeInTheDocument();
  });

  it('filters by UF and search while keeping overall total as separate context and handles empty states', async () => {
    mocks.rpc.mockResolvedValue({ data: makeSummary(), error: null });
    renderOrigins();
    await screen.findByRole('heading', { name: 'Origem dos expositores' });

    const ufSelect = screen.getByLabelText('Filtrar por UF');
    fireEvent.change(ufSelect, { target: { value: 'PR' } });

    expect(screen.getAllByText('Curitiba').length).toBeGreaterThanOrEqual(1);
    expect(screen.queryByText('Santo Cristo')).not.toBeInTheDocument();
    expect(screen.getByText(/de 116 no total/i)).toBeInTheDocument();

    // Search producing empty state
    const searchInput = screen.getByLabelText('Buscar município');
    fireEvent.change(searchInput, { target: { value: 'CidadeInexistente' } });
    expect(screen.getByText(/Nenhum município corresponde aos filtros atuais/i)).toBeInTheDocument();

    fireEvent.click(screen.getAllByRole('button', { name: 'Limpar filtros' })[0]);
    expect(screen.getAllByText('Santa Rosa').length).toBeGreaterThanOrEqual(1);
  });

  it('denies access to map.view-only users without calling summary or detail RPCs', async () => {
    mocks.capabilities.capSet = new Set(['map.view']);
    renderOrigins();

    await screen.findByRole('heading', { name: /Acesso restrito à equipe comercial/i });
    expect(mocks.rpc).not.toHaveBeenCalled();
  });

  it('allows map.analytics.view summary while hiding CNPJ details and sale links', async () => {
    mocks.capabilities.capSet = new Set(['map.view', 'map.analytics.view']);
    mocks.rpc.mockResolvedValue({
      data: makeSummary({
        capabilities: { canViewDetails: false, canOpenSaleLinks: false },
      }),
      error: null,
    });

    renderOrigins();
    const matches = await screen.findAllByText('Santo Cristo');
    const rowBtn = matches.map((el) => el.closest('button')).find((b): b is HTMLButtonElement => Boolean(b))!;
    fireEvent.click(rowBtn);
    expect(screen.getByText('Detalhe de CNPJs restrito')).toBeInTheDocument();
    expect(mocks.rpc).not.toHaveBeenCalledWith(
      'get_commercial_exhibitor_origins_municipality_detail',
      expect.anything(),
    );
  });

  it('shows CNPJs for map.manage_contracts without exposing sale navigation links', async () => {
    mocks.capabilities.capSet = new Set(['map.view', 'map.analytics.view', 'map.manage_contracts']);
    mocks.rpc.mockImplementation((fn: string) => {
      if (fn === 'get_commercial_exhibitor_origins_summary') {
        return Promise.resolve({
          data: makeSummary({
            capabilities: { canViewDetails: true, canOpenSaleLinks: false },
          }),
          error: null,
        });
      }
      if (fn === 'get_commercial_exhibitor_origins_municipality_detail') {
        return Promise.resolve({ data: makeSantoCristoDetail(false), error: null });
      }
      return Promise.resolve({ data: null, error: null });
    });

    renderOrigins();
    const matches = await screen.findAllByText('Santo Cristo');
    const rowBtn = matches.map((el) => el.closest('button')).find((b): b is HTMLButtonElement => Boolean(b))!;
    fireEvent.click(rowBtn);
    await screen.findByText('Cooperativa Fronteira Noroeste');
    expect(screen.queryByRole('button', { name: /PED-2028-0101/i })).not.toBeInTheDocument();
  });
});

describe('CommercialDashboardSalesSummary · botão Origem dos expositores', () => {
  it('renders secondary Origem dos expositores button in the card footer without altering Acessar or turning card into a link', async () => {
    mocks.rpc.mockResolvedValue({
      data: { total: 264, pending: 20, signed: 244 },
      error: null,
    });
    const onAccess = vi.fn();
    const onOpenOrigins = vi.fn();
    const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });

    render(
      <QueryClientProvider client={client}>
        <CommercialDashboardSalesSummary
          projectId={PROJECT_ID}
          canManageSales={true}
          canManageContracts={true}
          onAccess={onAccess}
          onOpenOrigins={onOpenOrigins}
        />
      </QueryClientProvider>,
    );

    const accessBtn = screen.getByRole('button', { name: 'Acessar vendas e contratos' });
    const originsBtn = screen.getByRole('button', { name: /Origem dos expositores/i });
    expect(accessBtn).toBeInTheDocument();
    expect(originsBtn).toBeInTheDocument();
    expect(screen.queryByRole('link')).not.toBeInTheDocument();

    fireEvent.click(originsBtn);
    expect(onOpenOrigins).toHaveBeenCalledTimes(1);
    expect(onAccess).not.toHaveBeenCalled();
  });
});
