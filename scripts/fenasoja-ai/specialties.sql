-- Columns consumed by the original finance and store functions. Synthetic assignments only.
CREATE TABLE public.financial_restricted_orgs(org_id uuid);
CREATE TABLE public.financial_editions(id uuid,org_id uuid,code integer,label text,status text,period_start date,period_end date);
CREATE TABLE public.financial_budgets(edition_id uuid,budget_cap_cents bigint);
CREATE TABLE public.financial_budget_lines(edition_id uuid,planned_cents bigint,active boolean);
CREATE TABLE public.financial_revenues(edition_id uuid,projected_cents bigint,confirmed_cents bigint,status text);
CREATE TABLE public.financial_sponsorships(edition_id uuid,projected_free_cents bigint,projected_rouanet_cents bigint,confirmed_free_cents bigint,
 confirmed_rouanet_cents bigint,negotiation_status text,declared_cents bigint,in_kind_value_cents bigint);
CREATE TABLE public.expenses(org_id uuid,financial_edition_id uuid,planned_cents bigint,committed_cents bigint,financial_status text);
CREATE TABLE public.financial_movement_allocations(obligation_id uuid,amount_cents bigint);
CREATE TABLE public.financial_obligations(id uuid,edition_id uuid,amount_cents bigint,direction text,status text,due_date date,settlement_inconsistent boolean);
CREATE TABLE public.financial_movements(org_id uuid,edition_id uuid,amount_cents bigint,direction text,occurred_on date);
GRANT SELECT ON public.financial_editions,public.financial_movements TO authenticated;
CREATE SCHEMA soja_store_private;
CREATE TABLE soja_store_private.scopes(org_id uuid,commission_id uuid,enabled boolean,institutional_access boolean);
CREATE TABLE soja_store_private.stock_positions(org_id uuid,commission_id uuid,variant_id uuid,location_id uuid,ownership text,owner_supplier_id uuid,
 destination text,quantity numeric,reserved_quantity numeric,last_movement_at timestamptz);
CREATE TABLE soja_store_private.variants(id uuid,sku text,label text,product_id uuid);
CREATE TABLE soja_store_private.products(id uuid,name text,unit text);
CREATE TABLE soja_store_private.locations(id uuid,name text);
CREATE TABLE soja_store_private.suppliers(id uuid,name text);
CREATE TABLE public.vehicles(id uuid,org_id uuid,cycle_year int,status text,private_text text);
CREATE TABLE public.electric_carts(LIKE public.vehicles);
CREATE TABLE public.tasks(id uuid,org_id uuid,cycle_year int,due_em timestamptz,status text,private_text text);
CREATE TABLE public.events(id uuid,org_id uuid,cycle_year int,inicio_em timestamptz,fim_em timestamptz,private_text text);
GRANT SELECT ON public.vehicles,public.electric_carts,public.tasks,public.events TO authenticated;
DO $$ DECLARE t text; BEGIN
  FOREACH t IN ARRAY ARRAY['vehicles','electric_carts','tasks','events'] LOOP
    EXECUTE format('ALTER TABLE public.%I ENABLE ROW LEVEL SECURITY',t);
    EXECUTE format('CREATE POLICY qa_ops ON public.%I FOR SELECT TO authenticated USING (public.is_org_member(auth.uid(), org_id))',t);
  END LOOP;
END $$;
CREATE TABLE public.transports(id uuid,org_id uuid,cycle_year int,inicio_em timestamptz,fim_em timestamptz,status text,private_text text);
CREATE TABLE public.guests_safe(id uuid,org_id uuid,cycle_year int,checkin_em timestamptz);
GRANT SELECT ON public.transports,public.guests_safe TO authenticated;
ALTER TABLE public.transports ENABLE ROW LEVEL SECURITY;
CREATE POLICY transport_read ON public.transports FOR SELECT TO authenticated USING(
 org_id IN(SELECT org_id FROM public.user_capabilities WHERE user_id=(SELECT auth.uid()) AND capability='logistica_access'));
-- Test double for the payload boundaries of the gastro RPCs. Includes fields that must be dropped.
CREATE FUNCTION public.gastro_accessible_projects() RETURNS SETOF uuid LANGUAGE sql STABLE AS $$
 SELECT project_id FROM public.qa_gastro WHERE user_id=auth.uid() $$;
CREATE FUNCTION public.gastro_catalog(uuid,date,int,int) RETURNS jsonb LANGUAGE sql STABLE AS $$
 SELECT '{"points":[{"name":"Ponto da Praça","structure_name":"Quiosque","contact":"DADO-PROIBIDO"}],
 "suppliers":[{"name":"Quitutes","supply_type":"Alimentos","document":"DADO-PROIBIDO"}]}'::jsonb $$;
CREATE FUNCTION public.gastro_fin_positions(uuid,date,date,uuid,uuid) RETURNS TABLE (point_total jsonb) LANGUAGE sql STABLE AS $$
 SELECT '{"point_name":"Ponto da Praça","credit":560,"approved_balance":9912,"energy_ready":true,"charged":1000,"private":"DADO-PROIBIDO"}'::jsonb $$;
CREATE FUNCTION public.gastro_beverage_rollup(uuid,date,date,int,int,timestamptz) RETURNS jsonb LANGUAGE sql STABLE AS $$
 SELECT '{"rows":[{"product":"Água","destination":"Pavilhão","out_packs":3,"returned_packs":1,"private":"DADO-PROIBIDO"}]}'::jsonb $$;
CREATE TABLE soja_store_private.operational_capability_registry(capability text PRIMARY KEY);
INSERT INTO soja_store_private.operational_capability_registry VALUES ('stock.view');
