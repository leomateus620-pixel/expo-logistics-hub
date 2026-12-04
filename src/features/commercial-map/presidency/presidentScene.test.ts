import { describe, expect, it } from 'vitest';
import { createElement, type PropsWithChildren } from 'react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { renderHook } from '@testing-library/react';
import { useCommercialMapStore } from '../state/useCommercialMapStore';
import { buildPresidentScene, presidentSceneKey, usePresidentMap } from './usePresidentMap';
import { standardPresidentMap, type ScopedInventory } from './access';

const shape = { type: 'Polygon' as const, coordinates: [[[0,0],[1,0],[1,1],[0,0]]] as [number,number][][] };
const owner = { userId: 'teste', orgId: 'org', scope: { slug: 'gastronomia' as const, commission_id: 'com', project_id: 'park' } };
const inventory: ScopedInventory = { revision:'2', contexts:[{ id:'c', identifier:'C2', kind:'structure', label:'Restaurante', geometry:shape }],
  lots:[{ id:'food', entity_id:'point', identifier:'C2-1', number:null, label:'Ponto', block:null, area:null,
    status:'SALE_OPEN', unit:'FOOD_POINT', group_id:'c', module_key:null, marker:[1,2], geometry:null }] };
const context = { id:'gate', identifier:'G', label:'Portão', classification:'GATE' as const, layer_id:'roads',
  parent_id:null, geometry:shape, height:3, elevation:0,rotation:0 };
describe('mapa padrão da presidência', () => {
  it('descarta seleção e busca quando o mapa da presidência é desmontado', () => {
    const client = new QueryClient({ defaultOptions: { queries: { enabled: false } } });
    const scene = useCommercialMapStore.getState();
    scene.activateScope(presidentSceneKey(owner), null);
    scene.setSelectedEntityId('point');
    scene.setSearch('Restaurante');
    const { unmount } = renderHook(() => usePresidentMap(owner), {
      wrapper: ({ children }: PropsWithChildren) => createElement(QueryClientProvider, { client }, children),
    });
    unmount();
    expect(useCommercialMapStore.getState()).toMatchObject({ activeScopeKey: null, selectedEntityId: null, search: '' });
    client.clear();
  });
  it('separa a planta de orientação do inventário interativo e usa a posição oficial do ponto', () => {
    const data = buildPresidentScene(owner, inventory, { revision:'3', layers:[], entities:[context] });
    expect(data.lots.map(lot => lot.id)).toEqual(['food']);
    expect(data.parkContextEntities?.[0]).toMatchObject({ id:'gate', isSellable:false, metadata:{} });
    expect(data.entities.map(entity=>entity.id)).toEqual(['c','point']);
    expect(data.entities[1].metadata.gastronomyMarkerPosition).toEqual([1,0,2]);
    expect(data.lots[0].currentBuyer).toBeNull();
  });
  it('mantém uma única geometria quando a unidade é o pacote da própria estrutura', () => {
    const data = buildPresidentScene(owner, { ...inventory, lots: [
      { ...inventory.lots[0], entity_id:'c', unit:'FIXED_PACKAGE' },
    ] }, { revision:'3', layers:[], entities:[] });
    expect(data.entities.map(row => row.id)).toEqual(['c']);
    expect(data.entities[0].parentEntityId).toBeNull();
    expect(data.lots[0]).toMatchObject({ commercialPackageRole:'PRINCIPAL', commercialPackageAnchorEntityId:'c' });
  });
  it('preserva o recorte e a ficha no link de dashboard e localiza o lote no mapa padrão', () => {
    const dashboard = new URL(standardPresidentMap('exporural','dashboard','?recorte=R&ficha=lot'), 'http://fixture.invalid');
    expect(dashboard.pathname).toBe('/mapa-comercial');
    expect(Object.fromEntries(dashboard.searchParams)).toEqual({recorte:'R',ficha:'lot',painel:'dashboard',presidencia:'exporural'});
    const map = new URL(standardPresidentMap('exporural','consulta','?localizar=lot&espaco=lot'), dashboard);
    expect(map.searchParams.get('lote')).toBe('lot');
    expect(map.searchParams.has('painel')).toBe(false);
  });
});
