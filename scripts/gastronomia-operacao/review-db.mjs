// Development-only PostgreSQL fixture, reachable through the loopback Vite review server.
import { readFile } from 'node:fs/promises';
import { randomUUID } from 'node:crypto';
import {catalogFixture} from './catalog-fixture.mjs';
import {mapFixture} from './map-fixture.mjs';
export async function createReviewDatabase() {
  const {PGlite}=await import(process.env.GASTRO_PGLITE || '@electric-sql/pglite');
  const db=new PGlite();
  const ids=await catalogFixture(db);
  const {actor,project,unit}=ids;
  await mapFixture(db,ids);
  await db.exec(`
    CREATE PUBLICATION supabase_realtime;
    ALTER TABLE org_members ADD COLUMN commission_id uuid;
    CREATE TABLE map_activity_logs(id uuid PRIMARY KEY DEFAULT gen_random_uuid(),project_id uuid,lot_id uuid,actor_user_id uuid,created_at timestamptz,action text,after_state jsonb);
    ALTER TABLE commission_people ADD COLUMN display_name text DEFAULT 'Responsável de validação';
    ALTER TABLE commissions ADD COLUMN nome text DEFAULT 'Gastronomia · validação', ADD COLUMN unit_type text DEFAULT 'comissao', ADD COLUMN display_order int DEFAULT 1;
    ALTER TABLE commission_responsibles ADD COLUMN is_primary boolean DEFAULT true, ADD COLUMN relationship_role text DEFAULT 'responsavel';
    INSERT INTO profiles VALUES('${actor}','Operadora de validação');
    UPDATE commercial_lots SET food_type='Sanduíche',display_name='Ponto 1 · Validação',updated_at=now();
    UPDATE map_entities SET name='Alameda de validação' WHERE id='${ids.anchor}';
    UPDATE commercial_exhibitors SET trade_name='Cozinha de validação' WHERE id='${ids.buyer}';
    INSERT INTO lot_prices(lot_id,base_price,is_active,pricing_mode,created_at) VALUES('${ids.lot}',789.51,true,'FIXED_TOTAL',now());
  `);
  // Live access grants are deliberately excluded from this disposable directory.
  for(const file of [
    '20261130100000_gastronomia_catalog', '20261130110000_gastronomia_fechamento',
    '20261130120000_gastronomia_bebidas', '20261130140000_gastronomia_diario',
    '20261130141000_gastronomia_historico', '20261130142000_gastronomia_troca_medidor',
    '20261130143000_gastronomia_cobertura', '20261130144000_gastronomia_membership',
    '20261130145000_gastronomia_catalogo_concorrencia', '20261130150000_gastronomia_mapa',
    '20261130151000_gastronomia_revisao_mapa', '20261130152000_gastronomia_maquete',
    '20261130153000_gastronomia_terreno',
  ]) {
    await db.exec(await readFile(new URL('../../supabase/migrations/'+file+'.sql',import.meta.url),'utf8'));
  }
  await db.exec(`SET ROLE authenticated; SET request.jwt.claim.sub='${actor}';`);
  await db.query("select gastro_set_calendar($1,'2028-05-01','2028-05-12',1)",[project]);
  const day='2028-05-01';
  for (const [category,rate] of [['refeicao',10.55],['energia',1.4]]) {
    await db.query('select gastro_fin_save($1,$2,$3)',[project,randomUUID(),JSON.stringify({day,kind:'tariff',category,fair_rate:rate})]);
  }
  return {ids,db};
}
