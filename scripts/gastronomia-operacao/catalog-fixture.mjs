import { randomUUID } from 'node:crypto';

export async function catalogFixture(db) {
const project='0538d132-34dd-4347-a33c-526edac7339c', org='985888b8-155f-4bbe-b6b9-6bef2893d99b';
const [actor, outsider,otherOrg,unit,person,segment,anchor,entity,lot,buyer,order,sale]=Array.from({length:12},randomUUID);
await db.exec(`
 CREATE ROLE authenticated; CREATE ROLE anon; CREATE SCHEMA auth;
 CREATE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql STABLE AS $$SELECT nullif(current_setting('request.jwt.claim.sub',true),'')::uuid$$;
 CREATE TABLE organizations(id uuid PRIMARY KEY);
 CREATE TABLE map_projects(id uuid PRIMARY KEY, org_id uuid, is_archived boolean);
 CREATE TABLE map_segments(id uuid PRIMARY KEY, project_id uuid, slug text, is_active boolean,required_capability text);
 CREATE TABLE org_members(org_id uuid,user_id uuid,role text,is_active boolean,nome_exibicao text);
 CREATE TABLE user_capabilities(org_id uuid,user_id uuid,capability text);
 CREATE TABLE commission_people(id uuid PRIMARY KEY,org_id uuid,user_id uuid);
 CREATE TABLE commissions(id uuid PRIMARY KEY,org_id uuid,slug text,is_active boolean,is_official boolean,is_legacy boolean);
 CREATE TABLE commission_responsibles(person_id uuid,commission_id uuid,org_id uuid,active boolean);
 CREATE TABLE profiles(user_id uuid PRIMARY KEY,full_name text);
 CREATE TABLE commercial_exhibitors(id uuid PRIMARY KEY DEFAULT gen_random_uuid(),org_id uuid,name text,trade_name text,document_number text,document_normalized text,
   phone text,email text,created_by uuid,updated_by uuid,UNIQUE(org_id,document_normalized));
 CREATE TABLE commercial_lots(id uuid PRIMARY KEY, project_id uuid,entity_id uuid, public_identifier text,display_name text,food_type text,display_order int,status text,
   updated_at timestamptz, commercial_package_role text,commercial_package_principal_lot_id uuid,price_source jsonb,cession_id uuid,archived_at timestamptz,commercial_unit text);
 CREATE TABLE map_entities(id uuid PRIMARY KEY,project_id uuid,parent_entity_id uuid,segment_id uuid,public_identifier text,name text,classification text,description text,metadata jsonb,is_archived boolean);
 CREATE TABLE commercial_space_cessions(id uuid PRIMARY KEY,project_id uuid,beneficiary text,exhibitor_id uuid,created_at timestamptz);
 CREATE TABLE lot_prices(id uuid PRIMARY KEY DEFAULT gen_random_uuid(),lot_id uuid,base_price numeric,is_active boolean,pricing_mode text,created_at timestamptz);
 CREATE TABLE lot_sale_orders(id uuid PRIMARY KEY,project_id uuid,exhibitor_id uuid,reverted_at timestamptz,status text);
 CREATE TABLE lot_sale_order_items(id uuid PRIMARY KEY DEFAULT gen_random_uuid(),order_id uuid,lot_id uuid,contract_state text,pricing_stage text,item_total numeric,sale_id uuid,cancelled_at timestamptz,created_at timestamptz);
 CREATE TABLE lot_sales(id uuid PRIMARY KEY,lot_id uuid,sale_date date,status text,reverted_at timestamptz);
 CREATE FUNCTION is_org_member(a uuid,o uuid) RETURNS bool LANGUAGE sql STABLE AS $$SELECT EXISTS(SELECT FROM org_members WHERE user_id=a AND org_id=o AND is_active)$$;
 CREATE FUNCTION get_user_org_role(a uuid,o uuid) RETURNS text LANGUAGE sql STABLE AS $$SELECT role FROM org_members WHERE user_id=a AND org_id=o AND is_active$$;
 INSERT INTO organizations VALUES('${org}'),('${otherOrg}');
 INSERT INTO map_projects VALUES('${project}','${org}',false);
 INSERT INTO map_segments VALUES('${segment}','${project}','gastronomia',true,'gastronomia_access');
 INSERT INTO org_members VALUES('${org}','${actor}','membro',true,'Integrante QA'),('${otherOrg}','${outsider}','admin',true,'Administrador externo QA');
 INSERT INTO commission_people VALUES('${person}','${org}','${actor}');
 INSERT INTO commissions VALUES('${unit}','${org}','gastronomia',true,true,false);
 INSERT INTO commission_responsibles VALUES('${person}','${unit}','${org}',true);
 INSERT INTO map_entities VALUES('${anchor}','${project}',null,null,'QA1','Estrutura QA','FOOD_AREA','Avenida QA','{}',false),
 ('${entity}','${project}','${anchor}','${segment}','QA-P','Ponto QA','FOOD_POINT',null,'{}',false);
 INSERT INTO commercial_lots(id,project_id,entity_id,public_identifier,display_name,status,commercial_unit,price_source)
 VALUES('${lot}','${project}','${entity}','QA-P','Ponto QA','SOLD','FOOD_POINT','{"originalLabel":"Homônimo de uma venda antiga QA"}');
 INSERT INTO commercial_exhibitors(id,org_id,name,document_number,document_normalized) VALUES('${buyer}','${org}','Comprador QA','00000000000','00000000000');
 INSERT INTO lot_sale_orders VALUES('${order}','${project}','${buyer}',null,'CONFIRMED');
 INSERT INTO lot_sale_order_items(order_id,lot_id,contract_state,pricing_stage,item_total,sale_id)
 VALUES('${order}','${lot}','SIGNED','RENOVACAO',789.51,'${sale}');
 INSERT INTO lot_sales VALUES('${sale}','${lot}','2026-11-01','CONFIRMED',null);
 GRANT USAGE ON SCHEMA auth TO authenticated;
 `);
return {project,org,actor,outsider,otherOrg,unit,person,segment,anchor,entity,lot,buyer,order,sale};
}
