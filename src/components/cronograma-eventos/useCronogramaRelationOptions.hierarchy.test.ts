import { describe, expect, it } from 'vitest';
import type { OrgUnit, OrgUnitResponsible, OrgUnitType } from '@/lib/org-units';
import { buildInstitutionalPersonOptions, presidencyRank } from './useCronogramaRelationOptions';

const person = (name: string, options: Partial<OrgUnitResponsible> = {}): OrgUnitResponsible => ({
  id: `m-${name}-${options.relationshipRole ?? 'co'}`,
  personId: name,
  displayName: name,
  responsibleType: 'pessoa',
  relationshipRole: 'corresponsavel',
  isPrimary: false,
  userId: null,
  ...options,
});
const unit = (slug: string, name: string, type: OrgUnitType, responsibles: OrgUnitResponsible[]): OrgUnit => ({
  id: slug, slug, name, type, displayOrder: 1, isOfficial: true, isLegacy: false, responsibles,
});

const units: OrgUnit[] = [
  unit('shows', 'Shows', 'comissao', [person('Zeca'), person('Bia', { relationshipRole: 'principal', isPrimary: true })]),
  unit('assessoria-juridica', 'Assessoria Jurídica', 'assessoria', [person('Ana')]),
  unit('central', 'Comissão Central', 'comissao', [
    person('Roque', { relationshipRole: 'principal', isPrimary: true }),
    person('Fabiano', { userId: 'u-fabiano' }),
    person('Djeison', { userId: 'u-djeison' }),
    person('Marcos'),
  ]),
  unit('arte-e-cultura', 'Arte e Cultura', 'comissao', [person('Carla')]),
  unit('ccpf', 'CCPF — Conselho', 'conselho', [person('Marcos'), person('Elemar', { userId: 'u-elemar' })]),
];
const members = [
  { user_id: 'u-djeison', nome_exibicao: 'Djeison', cargo: 'Vice-presidente FENASOJA 2028' },
  { user_id: 'u-fabiano', nome_exibicao: 'Fabiano', cargo: 'Presidente FENASOJA 2028' },
  { user_id: 'u-elemar', nome_exibicao: 'Elemar', cargo: 'PRESIDENTE DE HONRA' },
  { user_id: 'u-zuleica', nome_exibicao: 'Zuleica', cargo: 'Voluntária' },
  { user_id: 'u-alvaro', nome_exibicao: 'Álvaro' },
];

describe('ordem hierárquica dos responsáveis da Agenda', () => {
  const options = buildInstitutionalPersonOptions(units, members);

  it('lista presidência, CCPF, Comissão Central, comissões A–Z, assessorias e membros do sistema', () => {
    expect(options.map((o) => o.label)).toEqual([
      'Fabiano', 'Djeison', 'Marcos', 'Elemar', 'Roque', 'Carla', 'Bia', 'Zeca', 'Ana', 'Álvaro', 'Zuleica',
    ]);
    expect([...new Set(options.map((o) => o.group))]).toEqual([
      'Presidência', 'CCPF', 'Comissão Central', 'Arte e Cultura', 'Shows', 'Assessoria Jurídica', 'Membros do sistema',
    ]);
  });
  it('mostra uma vez, no bloco mais alto, quem pertence a duas áreas', () => {
    const marcos = options.filter((o) => o.label === 'Marcos');
    expect(marcos).toHaveLength(1);
    expect(marcos[0]).toMatchObject({ group: 'CCPF', hint: 'Comissão Central · CCPF — Conselho' });
  });
  it('agrupa os atalhos por bloco amplo', () => {
    expect([...new Set(options.map((o) => o.bulkGroup))]).toEqual([
      'Presidência', 'CCPF', 'Comissão Central', 'Comissões', 'Assessorias', 'Membros do sistema',
    ]);
  });
  it('só o cargo de presidência da Fenasoja sobe ao primeiro bloco', () => {
    expect(presidencyRank('Presidente FENASOJA 2028')).toBe(0);
    expect(presidencyRank('Vice-presidente FENASOJA 2028')).toBe(1);
    expect(presidencyRank('PRESIDENTE DE HONRA')).toBeNull();
    expect(presidencyRank('PRESIDENTE DA FEIRA')).toBeNull();
    expect(presidencyRank(null)).toBeNull();
  });
});
