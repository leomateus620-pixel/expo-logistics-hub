import { describe, expect, it } from 'vitest';
import { isPublicParkPath, resolveCanonicalRedirect } from '@/features/commercial-map/public/publicMapHost';
import { sectorNames } from '@/features/commercial-map/public/park/parkData';
import openings from '@/features/commercial-map/data/pavilionExteriorOpenings.json';
import { COMMERCIAL_PAVILION_MODULE_PLANS } from '@/features/commercial-map/utils/commercialPavilionModules';
import { loadPavilionPlan, readPavilionPlan } from '@/features/commercial-map/utils/loadPavilionPlan';

describe('Parque Completo', () => {
  it('abre no host canônico e mantém apenas a navegação publicável ao mudar de domínio', () => {
    const request = {
      hostname: 'fenasojagestao.com',
      pathname: '/parque-completo',
      search: '?area=pavilhao-13&token=sentinela&vista=lista&lot=privado',
      hash: '#privado',
    };
    expect(resolveCanonicalRedirect(request)).toBe(
      'https://mapafenasoja.com/parque-completo?area=pavilhao-13&vista=lista',
    );
    expect(resolveCanonicalRedirect({ ...request, search: '?area=financeiro' })).toBe(
      'https://mapafenasoja.com/parque-completo',
    );
    expect(isPublicParkPath('/parque-completo/')).toBe(true);
    expect(isPublicParkPath('/parque-completo/financeiro')).toBe(false);
  });
  it('identifica os três setores por seus nomes públicos', () => {
    expect(Object.values(sectorNames)).toEqual([
      'Exporural',
      'Indústria, Comércio e Serviços — área externa',
      'Espaço do Automóvel',
    ]);
  });
  it('usa precisamente a planta e as aberturas do modelo nativo de cada pavilhão', async () => {
    for (const plan of Object.values(COMMERCIAL_PAVILION_MODULE_PLANS)) {
      // The management page already owns this plan before a user selects its roof.
      expect(readPavilionPlan(plan.publicIdentifier)).toBe(plan);
      expect(await loadPavilionPlan(plan.publicIdentifier)).toBe(plan);
      const structural = plan.wallAccesses.filter((a) => a.structuralOpening !== false);
      expect(openings[plan.publicIdentifier]).toEqual({
        projection: plan.projection,
        wallAccesses: structural,
        corridors: plan.corridors.filter((c) => structural.some((a) => 'corridorId' in a && a.corridorId === c.id)),
      });
    }
  });
});
