import { readFileSync, writeFileSync } from 'node:fs';
import { officialUnitResolutions, RETIRED_MODULE_SLUGS } from '../../src/modules/commissions/officialCommissionCatalog';
import { commissionModules, getModuleRoute } from '../../src/modules/commissions/commissionRegistry';
import { COMMISSION_MAP_PORTALS } from '../../src/modules/commissions/commissionMapPortalRegistry';

const units = officialUnitResolutions.map(({ entry, module }) => ({
  id: entry.id, name: entry.name, kind: entry.type, slug: module.slug,
  capability: module.capability, agenda: module.basePath + '/agenda',
  home: getModuleRoute(module), map: entry.mapPortalSlug ?? COMMISSION_MAP_PORTALS.find(p => p.slug === module.slug)?.slug ?? (module.slug === 'gastronomia' ? 'gastronomia' : null),
  aliases: [...new Set([entry.id, entry.name, entry.shortName, module.slug, module.shortName,
    ...entry.aliases].filter(Boolean))],
}));
const modules = commissionModules.filter(m => !RETIRED_MODULE_SLUGS.includes(m.slug)).map(m => ({
  slug: m.slug, capability: m.capability, route: getModuleRoute(m), menus: m.menus.map(i => i.path),
  name: m.name, status: m.status
}));
const maps = COMMISSION_MAP_PORTALS.map(p => ({slug:p.slug, path:p.mapPath, capability:p.capability, segment:p.segmentId}));
const coverage = units.map(u => '| ' + [u.name, u.kind, u.aliases.join(', '), u.agenda,
  u.capability, u.map ? 'U + M (' + u.map + ')' + (u.slug==='gastronomia' ? ' + G' : '') :
    u.slug === 'soja-store' ? 'U + S' : u.slug === 'logistica' ? 'U + L' : 'U'].join(' | ') + ' |');
const table = [
  '# Inventário de comissões e assessorias', '',
  'Gerado por `scripts/fenasoja-ai/catalog.ts`. As letras remetem à [matriz de autorização](MATRIZ.md). Cada frente usa o cadastro ativo da organização e o UUID da unidade. A lista de menus descreve as telas existentes. A matriz distingue as leituras disponíveis da navegação.', '',
  '| Unidade | Tipo | Nomes de busca | Agenda | Capacidade de módulo | Leituras previstas |',
  '|---|---|---|---|---|---|', ...coverage, '',
  '## Módulos e telas', '',
  '| Módulo | Situação | Entrada | Menus do registro |', '|---|---|---|---|',
  ...modules.map(m => '| '+[m.name,m.status,m.route,m.menus.join(', ')].join(' | ')+' |'), '',
  'Limpeza está aposentada. O CCPF é um conselho do seletor institucional, sem cartão próprio no Portal. A Agenda da unidade tem rota própria inclusive nos módulos de mapa.', ''
].join('\n');
function sync(file:string, body:string) {
  if (process.argv.includes('--check')) {
    if (readFileSync(file,'utf8') !== body) throw Error('Catálogo desatualizado em '+file);
  } else writeFileSync(file,body);
}
sync('docs/fenasoja-ai/UNIDADES.md',table);
sync('supabase/functions/_shared/fenasoja-ai/catalog.json', JSON.stringify({units, modules, maps},null,2)+'\n');
