import { WORKSPACE_SECTION_PATHS } from '../../src/features/commission-agenda/lib/workspace-navigation';
import { SOJA_STORE_WORKSPACE_PATHS } from '../../src/features/soja-store/navigation';
import { COMMERCIAL_PAVILION_DEFINITIONS } from '../../src/features/commercial-map/utils/commercialPavilions';
import { readFileSync, writeFileSync } from 'node:fs';
import {
  officialUnitResolutions,
  RETIRED_MODULE_SLUGS,
} from '../../src/modules/commissions/officialCommissionCatalog';
import { commissionModules, getModuleRoute } from '../../src/modules/commissions/commissionRegistry';
import { COMMISSION_MAP_PORTALS } from '../../src/modules/commissions/commissionMapPortalRegistry';

const units = officialUnitResolutions.map(({ entry, module, reusesExistingModule }) => ({
  id: entry.id,
  name: entry.name,
  kind: entry.type,
  workspace: !reusesExistingModule,
  slug: module.slug,
  capability: module.capability,
  agenda: module.basePath + '/agenda',
  home: getModuleRoute(module),
  map:
    entry.mapPortalSlug ??
    COMMISSION_MAP_PORTALS.find((p) => p.slug === module.slug)?.slug ??
    (module.slug === 'gastronomia' ? 'gastronomia' : null),
  aliases: [
    ...new Set(
      [entry.id, entry.name, entry.shortName, module.slug, module.shortName, ...entry.aliases].filter(
        Boolean,
      ),
    ),
  ],
}));
const modules = commissionModules
  .filter((m) => !RETIRED_MODULE_SLUGS.includes(m.slug))
  .map((m) => ({
    slug: m.slug,
    capability: m.capability,
    route: getModuleRoute(m),
    menus: m.menus.map((i) => i.path),
    name: m.name,
    status: m.status,
  }));
const pavilions = Object.values(COMMERCIAL_PAVILION_DEFINITIONS).map(
  ({ publicIdentifier, pavilionNumber }) => ({ identifier: publicIdentifier, number: pavilionNumber }),
);
const maps = COMMISSION_MAP_PORTALS.map((p) => ({
  slug: p.slug,
  path: p.mapPath,
  capability: p.capability,
  segment: p.segmentId,
}));
const operational: Record<string, string> = {
  logistica: 'Quais os deslocamentos, check-ins e tarefas pendentes? Como está a frota?',
  'soja-store': 'Qual a posição de estoque? Não há limite de reposição na fonte.',
  gastronomia:
    'Quais os pontos de alimentação? E as bebidas? As finanças de cada ponto exigem autorização adicional.',
  infraestrutura: 'Obras e materiais dependem de fonte operacional.',
  servicos: 'Chamados e ocorrências dependem de fonte operacional.',
  'arte-cultura': 'Palcos e atrações dependem de fonte operacional.',
  'novas-geracoes': 'Escolas e lanches dependem de fonte operacional.',
  seguranca: 'Escalas e ocorrências dependem de fonte operacional.',
  'soy-summit': 'Abre a visita do Soy Summit (navegação).',
};
const examples = (u: (typeof units)[number]) =>
  operational[u.slug] ??
  (u.map
    ? 'Qual a ocupação do setor? A visão setorial exige escopo próprio.'
    : 'Quais os próximos compromissos de ' + u.name + '?');
const coverage = units.map(
  (u) =>
    '| ' +
    [
      u.name,
      u.kind,
      u.aliases.join(', '),
      u.agenda,
      u.workspace ? 'Área da unidade' : u.home,
      u.capability,
      u.map
        ? 'U + M (' + u.map + ')' + (u.slug === 'gastronomia' ? ' + G' : '')
        : u.slug === 'soja-store'
          ? 'U + S'
          : u.slug === 'logistica'
            ? 'U + L'
            : 'U',
      examples(u),
    ].join(' | ') +
    ' |',
);
const table = [
  '# Inventário de comissões e assessorias',
  '',
  'Gerado por `scripts/fenasoja-ai/catalog.ts`. As letras remetem à [matriz de autorização](MATRIZ.md). Cada frente usa o cadastro ativo da organização e o UUID da unidade. A lista de menus descreve as telas existentes. A matriz distingue as leituras disponíveis da navegação.',
  '',
  '| Unidade | Tipo | Nomes de busca | Agenda | Entrada | Capacidade de módulo | Leituras | Exemplo ou limite |',
  '|---|---|---|---|---|---|---|---|',
  ...coverage,
  '',
  '## Cobertura por fonte',
  '',
  '- U usa cronograma_unit_agenda, cronograma_unit_metrics, commission_people e commission_responsibles. As ' +
    units.length +
    ' unidades oferecem agenda, próximos eventos, vínculos da equipe, indicadores, contagem de documentos e pendências da agenda. O teste discovery-test.mts usa uma conta por unidade e outra para tentar acessar o mesmo recurso.',
  '- As áreas da unidade ficam em /comissoes/{slug}/ com as telas ' +
    Object.values(WORKSPACE_SECTION_PATHS).join(', ') +
    '. O plano de tarefas dessas áreas está em preparação. As unidades em estruturação mantêm telas sem fonte operacional.',
  '- L usa transports, guests_safe, events, tasks, vehicles e electric_carts por organização e edição. Mostra horários e estados, sem contatos, placas ou comprovantes. A Agenda institucional e a programação operacional têm destinos diferentes.',
  '- S usa soja_store_access e posições de estoque com stock.view. As telas específicas são ' +
    Object.values(SOJA_STORE_WORKSPACE_PATHS).join(', ') +
    '. Compras, caixa, clientes e administração não entram na consulta.',
  '- M usa o Mapa Comercial, o painel de presidência ou a Dashboard com regras próprias. G usa gastro_context e projeções de catálogo, energia, consumo, fornecedores, gastos e bebidas. Uma permissão de mapa não autoriza a operação.',
  '- O Financeiro Gerencial tem registro de módulo próprio. A edição, as permissões e as fontes ficam na [matriz](MATRIZ.md).',
  '',
  '## Módulos e telas',
  '',
  '| Módulo | Situação | Entrada | Menus do registro |',
  '|---|---|---|---|',
  ...modules.map((m) => '| ' + [m.name, m.status, m.route, m.menus.join(', ')].join(' | ') + ' |'),
  '',
  'Limpeza está aposentada. O CCPF é um conselho do seletor institucional, sem cartão próprio no Portal. A Agenda da unidade tem rota própria inclusive nos módulos de mapa.',
  '',
].join('\n');
function sync(file: string, body: string) {
  if (process.argv.includes('--check')) {
    if (readFileSync(file, 'utf8') !== body) throw Error('Catálogo desatualizado em ' + file);
  } else writeFileSync(file, body);
}
sync('docs/fenasoja-ai/UNIDADES.md', table);
sync(
  'supabase/functions/_shared/fenasoja-ai/catalog.json',
  JSON.stringify({ units, modules, maps, pavilions }, null, 2) + '\n',
);

for (const file of ['memberIdentity', 'cronograma-location-options']) {
  const path = 'src/lib/' + file + '.ts';
  const body = readFileSync(path, 'utf8').trimEnd();
  if (/^import /m.test(body)) throw Error('Novo import na dependência do servidor ' + path);
  sync(
    'supabase/functions/_shared/fenasoja-ai/' + file + '.ts',
    '// Generated by scripts/fenasoja-ai/catalog.ts from ' + path + '. Do not edit.\n' + body + '\n',
  );
}

const migration = readFileSync('supabase/migrations/20261213063000_fenasoja_ai.sql', 'utf8');
const expected = units.map((u) => "   WHEN '" + u.id + "' THEN '" + u.capability + "'").join('\n');
const actual = migration
  .split('-- BEGIN GENERATED COMMISSION CAPABILITIES\n')[1]
  ?.split('\n-- END GENERATED COMMISSION CAPABILITIES')[0];
if (expected !== actual)
  throw Error('Catálogo mudou. Versione a atualização de unit_ok com uma nova migração.');
