import { describe, expect, it } from 'vitest';
import {
  buildGeodesicArcPath,
  clusterProjectedMunicipalities,
  computeMarkerRadiusPx,
  computePresetViewBox,
  FENASOJA_PARK_COORDS,
  haversineDistanceKm,
  projectLngLat,
  selectEditorialLabels,
} from './projection';
import type { MunicipalityOriginSummary } from './types';

function makeMunicipality(
  overrides: Partial<MunicipalityOriginSummary> & Pick<MunicipalityOriginSummary, 'ibgeCode' | 'name' | 'uf' | 'lat' | 'lng' | 'cnpjCount'>,
): MunicipalityOriginSummary {
  return {
    isHeadquarters: overrides.ibgeCode === '4317202',
    orderCount: overrides.cnpjCount,
    lotCount: overrides.cnpjCount * 3,
    geodesicDistanceKm: haversineDistanceKm(
      overrides.lat,
      overrides.lng,
      FENASOJA_PARK_COORDS.lat,
      FENASOJA_PARK_COORDS.lng,
    ),
    roadDistanceKm: null,
    roadDurationSeconds: null,
    hasRoadRoute: false,
    ...overrides,
  };
}

const KEY_ORIGINS: MunicipalityOriginSummary[] = [
  makeMunicipality({ ibgeCode: '4317202', name: 'Santa Rosa', uf: 'RS', lat: -27.8706, lng: -54.4814, cnpjCount: 73 }),
  makeMunicipality({ ibgeCode: '4317905', name: 'Santo Cristo', uf: 'RS', lat: -27.8236, lng: -54.6631, cnpjCount: 13 }),
  makeMunicipality({ ibgeCode: '4321808', name: 'Três de Maio', uf: 'RS', lat: -27.7731, lng: -54.2397, cnpjCount: 10 }),
  makeMunicipality({ ibgeCode: '4317509', name: 'Santo Ângelo', uf: 'RS', lat: -28.2989, lng: -54.2628, cnpjCount: 5 }),
  makeMunicipality({ ibgeCode: '4204202', name: 'Chapecó', uf: 'SC', lat: -27.1004, lng: -52.6152, cnpjCount: 4 }),
  makeMunicipality({ ibgeCode: '4106902', name: 'Curitiba', uf: 'PR', lat: -25.429, lng: -49.2671, cnpjCount: 7 }),
  makeMunicipality({ ibgeCode: '3550308', name: 'São Paulo', uf: 'SP', lat: -23.5505, lng: -46.6333, cnpjCount: 1 }),
];

describe('projection & geodesic distances', () => {
  it('computes accurate geodesic distances to the official Parque Fenasoja entrance', () => {
    const santoCristo = KEY_ORIGINS.find((m) => m.name === 'Santo Cristo')!;
    const tresDeMaio = KEY_ORIGINS.find((m) => m.name === 'Três de Maio')!;
    const santoAngelo = KEY_ORIGINS.find((m) => m.name === 'Santo Ângelo')!;
    const chapeco = KEY_ORIGINS.find((m) => m.name === 'Chapecó')!;
    const curitiba = KEY_ORIGINS.find((m) => m.name === 'Curitiba')!;
    const saoPaulo = KEY_ORIGINS.find((m) => m.name === 'São Paulo')!;

    expect(santoCristo.geodesicDistanceKm).toBeGreaterThan(14);
    expect(santoCristo.geodesicDistanceKm).toBeLessThan(24);
    expect(tresDeMaio.geodesicDistanceKm).toBeGreaterThan(20);
    expect(tresDeMaio.geodesicDistanceKm).toBeLessThan(30);
    expect(santoAngelo.geodesicDistanceKm).toBeGreaterThan(45);
    expect(santoAngelo.geodesicDistanceKm).toBeLessThan(65);
    expect(chapeco.geodesicDistanceKm).toBeGreaterThan(180);
    expect(chapeco.geodesicDistanceKm).toBeLessThan(230);
    expect(curitiba.geodesicDistanceKm).toBeGreaterThan(550);
    expect(curitiba.geodesicDistanceKm).toBeLessThan(620);
    expect(saoPaulo.geodesicDistanceKm).toBeGreaterThan(880);
    expect(saoPaulo.geodesicDistanceKm).toBeLessThan(960);
  });

  it('frames Sul + SP covering RS, SC, PR and SP without clipping points', () => {
    const vb = computePresetViewBox('sul-sp', KEY_ORIGINS, 16 / 10);
    for (const origin of KEY_ORIGINS) {
      const pt = projectLngLat(origin.lng, origin.lat);
      expect(pt.x).toBeGreaterThanOrEqual(vb.x);
      expect(pt.x).toBeLessThanOrEqual(vb.x + vb.width);
      expect(pt.y).toBeGreaterThanOrEqual(vb.y);
      expect(pt.y).toBeLessThanOrEqual(vb.y + vb.height);
    }
  });

  it('produces valid quadratic SVG arc paths for external cities', () => {
    const origin = projectLngLat(-46.6333, -23.5505);
    const park = projectLngLat(FENASOJA_PARK_COORDS.lng, FENASOJA_PARK_COORDS.lat);
    const arc = buildGeodesicArcPath(origin, park);
    expect(arc.d).toMatch(/^M[\d.-]+,[\d.-]+ Q[\d.-]+,[\d.-]+ [\d.-]+,[\d.-]+$/);
    expect(arc.approxLength).toBeGreaterThan(100);
  });

  it('scales marker radius moderately with a readable floor', () => {
    const rMin = computeMarkerRadiusPx(1, false);
    const rMid = computeMarkerRadiusPx(13, false);
    const rHigh = computeMarkerRadiusPx(30, false);
    const rHq = computeMarkerRadiusPx(73, true);
    expect(rMin).toBeGreaterThanOrEqual(4.4);
    expect(rMid).toBeGreaterThan(rMin);
    expect(rHigh).toBeGreaterThan(rMid);
    expect(rHq).toBe(7.6);
  });
});

describe('far-zoom clustering & editorial label selection', () => {
  it('clusters tight external neighbors at far zoom as municipalities while preserving HQ and selected', () => {
    const brasilViewBox = computePresetViewBox('brasil', KEY_ORIGINS, 16 / 10);
    const projected = KEY_ORIGINS.map((municipality) => {
      const pt = projectLngLat(municipality.lng, municipality.lat);
      const screenX = ((pt.x - brasilViewBox.x) / brasilViewBox.width) * 900;
      const screenY = ((pt.y - brasilViewBox.y) / brasilViewBox.height) * 560;
      return {
        municipality,
        x: pt.x,
        y: pt.y,
        screenX,
        screenY,
        radiusPx: computeMarkerRadiusPx(municipality.cnpjCount, municipality.isHeadquarters),
      };
    });

    const { singles, clusters } = clusterProjectedMunicipalities(
      projected,
      brasilViewBox.width,
      '4317905', // Santo Cristo selected -> must NEVER be absorbed into a cluster
    );

    expect(singles.some((s) => s.municipality.isHeadquarters)).toBe(true);
    expect(singles.some((s) => s.municipality.ibgeCode === '4317905')).toBe(true);
    expect(clusters.length).toBeGreaterThanOrEqual(1);
    expect(clusters[0].municipalityCount).toBeGreaterThanOrEqual(2);
  });

  it('always labels headquarters and selected municipality without collisions', () => {
    const vb = computePresetViewBox('sul-sp', KEY_ORIGINS, 16 / 10);
    const projected = KEY_ORIGINS.map((municipality) => {
      const pt = projectLngLat(municipality.lng, municipality.lat);
      const screenX = ((pt.x - vb.x) / vb.width) * 1000;
      const screenY = ((pt.y - vb.y) / vb.height) * 620;
      return {
        municipality,
        x: pt.x,
        y: pt.y,
        screenX,
        screenY,
        radiusPx: computeMarkerRadiusPx(municipality.cnpjCount, municipality.isHeadquarters),
      };
    });

    const labels = selectEditorialLabels(projected, '4317905', 1000, 620);
    expect(labels.some((l) => l.isHeadquarters)).toBe(true);
    expect(labels.some((l) => l.isSelected && l.ibgeCode === '4317905')).toBe(true);
    expect(labels.length).toBeLessThanOrEqual(12);
  });
});
