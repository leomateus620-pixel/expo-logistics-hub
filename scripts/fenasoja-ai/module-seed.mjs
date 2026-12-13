import { id, org, logistics, other } from './seed.mjs';
export const project = id(401),
  expo = id(203),
  store = id(204),
  gastro = id(205);
export async function seedModules(db) {
  for (const [n, name] of [
    [10, 'Joana'],
    [11, 'Sandra'],
    [12, 'Eduardo'],
    [13, 'Ana'],
    [14, 'Arthur'],
    [15, 'Laura'],
    [16, 'Elisa'],
  ])
    await db`insert into org_members(org_id,user_id,role,nome_exibicao) values(${org},${id(n)},'leitura',${name})`;
  await db`insert into commissions(id,org_id,nome,slug) values
  (${expo},${org},'Exporural','exporural'),(${store},${org},'Soja Store','soja-store'),(${gastro},${org},'Gastronomia','gastronomia')`;
  await db`insert into user_capabilities values (${org},${id(8)},'logistica_access'),
  (${org},${id(11)},'financial_access'),(${org},${id(12)},'map.view'),
  (${org},${id(15)},'map.segment.exporural'),(${org},${id(16)},'map.view'),
  (${org},${id(16)},'map.analytics.view')`;
  await db`insert into auth.users (id,email_confirmed_at) values(${id(9)},now())`;
  for (const [user, name, unit] of [
    [9, 'Marina Borges', expo],
    [10, 'Joana Dias', store],
    [13, 'Ana Alves', gastro],
    [14, 'Arthur Costa', logistics],
    [14, 'Arthur Costa', store],
  ]) {
    const person = id(320 + user);
    await db`insert into commission_people(id,org_id,display_name,user_id) values(${person},${org},${name},${id(user)}) on conflict do nothing`;
    await db`insert into commission_responsibles(id,org_id,commission_id,person_id,user_id,is_primary)
    values (${id(unit === store ? 360 + user : 340 + user)},${org},${unit},${person},${id(user)},${user === 9})`;
  }
  await db`insert into map_projects(id,org_id,name) values (${project},${org},'Edição de teste'),(${id(402)},${other},'Outro projeto')`;
  await db`insert into map_segments(id,project_id,slug,required_capability) values
   (${id(501)},${project},'exporural','map.segment.exporural'),
   (${id(502)},${project},'industria-comercio-servicos','map.segment.ics'),
   (${id(503)},${project},'gastronomia','map.segment.gast')`;
  await db`select app_private.president_map_assign(${project},'exporural',${id(349)})`;
  await db`insert into map_entities(id,project_id,segment_id,public_identifier,classification,name) values
 (${id(590)},${project},${id(501)},'QA','QUADRA','Quadra R'),
 (${id(591)},${project},${id(502)},'B4','PAVILION','Pavilhão 8'),
 (${id(592)},${project},${id(503)},'FOOD','STRUCTURE','Praça de Alimentação')`;
  for (let n = 1; n <= 16; n++) {
    const rural = n <= 11,
      food = n === 16;
    const segment = rural ? 501 : food ? 503 : 502;
    const lot = id(700 + n),
      entity = id(600 + n),
      code = 'E-' + n,
      num = String(rural ? 71 + n : n - 11);
    const label = food ? 'Ponto Sanduíche' : 'Espaço ' + num;
    const status = n <= 4 ? 'SOLD' : n === 5 ? 'SALE_OPEN' : n === 6 ? 'BLOCKED' : 'AVAILABLE';
    await db`insert into map_entities(id,project_id,segment_id,public_identifier,classification,name,parent_entity_id) values
    (${entity},${project},${id(segment)},${code},${rural || food ? 'SELLABLE_LOT' : 'INTERNAL_STAND'},${label},${id(segment + 89)})`;
    await db`insert into commercial_lots (id,project_id,entity_id,public_identifier,block,lot_number,display_name,status,official_area_sqm,commercial_unit,cession_id,cession_original_pricing)
    values(${lot},${project},${entity},${code},${rural ? 'R' : null},${food ? null : num},${label},${status},${food ? null : n === 1 ? 200 : 100},
      ${food ? 'FOOD_POINT' : 'SQUARE_METER'},${n === 11 ? id(801) : null},'{"renewal":950,"second":1050}')`;
    await db`insert into commercial_lot_pricing_2028 values(${project},${entity},${lot},'OK',950,1050)`;
  }
  // A signed two-item order, an order with a single signature pending and a legacy sale.
  for (const [n, lots] of [
    [1, [1, 2]],
    [2, [3, 5]],
    [3, [4]],
  ]) {
    const order = id(900 + n),
      amount = lots.length * 950;
    await db`insert into lot_sale_orders (id,project_id,buyer_name,stage,negotiated_total,payment_type,payment_method,salesperson_user_id,idempotency_key,spaces_subtotal,created_at)
    values(${order},${project},'DADO-PROIBIDO','RENOVACAO',${amount},'CASH','PIX',${id(4)},${order},${amount},statement_timestamp())`;
    for (const i of lots) {
      const sale = id(1000 + i);
      await db`insert into lot_sales(id,lot_id,buyer_name,negotiated_value,sale_date,salesperson_user_id,salesperson_name,status)
    values(${sale},${id(700 + i)},'DADO-PROIBIDO',950,current_date,${id(4)},'DADO-PROIBIDO',${i === 5 ? 'OPEN' : 'CONFIRMED'})`;
      await db`insert into lot_sale_order_items(id,order_id,lot_id,public_identifier,official_area_snapshot,price_per_sqm_snapshot,pricing_stage,item_total,original_status,sale_id,contract_state,signed_at)
    values(${id(1100 + i)},${order},${id(700 + i)},${'E-' + i},100,9.50,'RENOVACAO',950,'AVAILABLE',${sale},
      ${i === 5 ? 'PENDING_SIGNATURE' : i === 4 ? 'LEGACY_UNVERIFIED' : 'SIGNED'},case when ${i < 4} then now() end)`;
    }
    await db`insert into lot_sale_installments(order_id,installment_number,due_date,amount,payment_status,paid_at)
   values(${order},1,current_date,${amount},${n === 1 ? 'PAID' : 'PENDING'},case when ${n === 1} then now() end)`;
  }
  await db`insert into commercial_signature_completions(order_id,project_id,registered_at,completed_at,evidence,item_ids)
   select id,project_id,created_at,now(),'CONFIRMATION',array[${id(1101)}::uuid,${id(1102)}::uuid] from lot_sale_orders where id=${id(901)}`;
  await db`insert into financial_restricted_orgs values (${org}),(${other})`;
  await db`insert into financial_access_roster values(${id(11)},${org},true)`;
  await db`insert into financial_editions values(${id(1201)},${org},2028,'Feira 2028','operacional','2026-01-01','2028-12-31'),
  (${id(1202)},${org},2026,'Feira 2026','historico','2024-01-01','2026-12-31')`;
  await db`insert into financial_movements values(${org},${id(1201)},71525,'entrada',(now() at time zone 'America/Sao_Paulo')::date),
  (${org},${id(1201)},32000,'saida',current_date)`;
  await db`insert into financial_revenues values(${id(1201)},190001,150001,'confirmada')`;
  await db`insert into soja_store_private.scopes values(${org},${store},true,true)`;
  await db`insert into soja_store_private.variants values (${id(1301)},'SKU','M',${id(1302)})`;
  await db`insert into soja_store_private.products values (${id(1302)},'Camiseta','un')`;
  await db`insert into soja_store_private.locations values (${id(1303)},'Quiosque')`;
  await db`insert into soja_store_private.suppliers values (${id(1304)},'DADO-PROIBIDO')`;
  await db`insert into soja_store_private.stock_positions values(${org},${store},${id(1301)},${id(1303)},'OWN',${id(1304)},'STORE',20,3,now())`;
  for (const [owner, year, state] of [
    [org, 2028, 'disponivel'],
    [org, 2026, 'em_uso'],
    [other, 2028, 'manutencao'],
  ]) {
    await db`insert into vehicles values(gen_random_uuid(),${owner},${year},${state},'DADO-PROIBIDO')`;
    await db`insert into electric_carts values(gen_random_uuid(),${owner},${year},${state},'DADO-PROIBIDO')`;
    await db`insert into tasks values(gen_random_uuid(),${owner},${year},now()+interval '4 hours','pendente','DADO-PROIBIDO'),
    (gen_random_uuid(),${owner},${year},now(),'concluida','DADO-PROIBIDO')`;
    await db`insert into events values(gen_random_uuid(),${owner},${year},now()+interval '15 minutes',now()+interval '1 hour','DADO-PROIBIDO')`;
  }
  await db`insert into transports values(${id(1401)},${org},2028,now()+interval '1 hour',null,'pendente','DADO-PROIBIDO')`;
  await db`insert into guests_safe values(${id(1402)},${org},2028,now()+interval '2 hours')`;
  await db`insert into qa_gastro values(${org},${id(13)},${project})`;
}

// More than the 65 results in a map lookup. Use only in the disposable QA database.
export async function seedInventoryVolume(db) {
  await db`with entities as (
    insert into map_entities(id,project_id,segment_id,public_identifier,classification,name,parent_entity_id)
    select gen_random_uuid(),${project},${id(502)},'EXTRA-'||n,'INTERNAL_STAND','Módulo '||n,${id(591)}
    from generate_series(100,179) n returning id,public_identifier,name
  ) insert into commercial_lots(id,project_id,entity_id,public_identifier,lot_number,display_name,
      status,official_area_sqm,commercial_unit,cession_original_pricing)
    select gen_random_uuid(),${project},id,public_identifier,split_part(public_identifier,'-',2),name,
       'SOLD',100,'SQUARE_METER','{}' from entities`;
}
