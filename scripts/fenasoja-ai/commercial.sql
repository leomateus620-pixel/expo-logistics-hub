-- Supply schema dependencies only. All prices, people and links are synthetic.
ALTER TABLE public.commissions ADD COLUMN is_official boolean DEFAULT true;
ALTER TABLE public.commission_responsibles ADD COLUMN id uuid PRIMARY KEY DEFAULT gen_random_uuid(), ADD COLUMN is_primary boolean DEFAULT false;
CREATE TABLE IF NOT EXISTS auth.users(id uuid PRIMARY KEY,deleted_at timestamptz,banned_until timestamptz,email_confirmed_at timestamptz);
ALTER TABLE public.commercial_lots ADD COLUMN commercial_package_role text, ADD COLUMN commercial_package_principal_lot_id uuid,
 ADD COLUMN commercial_unit text DEFAULT 'SQUARE_METER', ADD COLUMN cession_id uuid, ADD COLUMN cession_original_pricing jsonb;
ALTER TABLE public.lot_sales ADD COLUMN pix_net_amount numeric, ADD COLUMN pix_net_fee numeric;
ALTER TABLE public.lot_sale_orders ADD COLUMN pix_discount_rate numeric DEFAULT 0, ADD COLUMN pix_discount_amount numeric DEFAULT 0;
CREATE TABLE public.map_entities(id uuid PRIMARY KEY,project_id uuid,segment_id uuid,parent_entity_id uuid,
 public_identifier text,classification text DEFAULT 'SELLABLE_LOT',name text,metadata jsonb DEFAULT '{}',is_archived boolean DEFAULT false,updated_at timestamptz DEFAULT now());
CREATE TABLE public.map_entity_geometries(id uuid,project_id uuid,entity_id uuid,geometry jsonb,version int,updated_at timestamptz,is_current boolean,native_geometry text);
CREATE TABLE public.map_calibrations(id uuid,project_id uuid,map_units_per_meter numeric,created_at timestamptz,version int,status text);
-- No structural polygon in this fixture. A non-null geometry must never be evaluated as real PostGIS.
CREATE FUNCTION extensions.GeometryType(text) RETURNS text LANGUAGE plpgsql STRICT AS $$ BEGIN RAISE EXCEPTION 'Outside fixture'; END $$;
CREATE FUNCTION extensions.ST_IsValid(text) RETURNS boolean LANGUAGE plpgsql STRICT AS $$ BEGIN RAISE EXCEPTION 'Outside fixture'; END $$;
CREATE FUNCTION extensions.ST_Area(text) RETURNS numeric LANGUAGE plpgsql STRICT AS $$ BEGIN RAISE EXCEPTION 'Outside fixture'; END $$;
CREATE TABLE public.commercial_lot_pricing_2028(project_id uuid,entity_id uuid,lot_id uuid,resolution_status text,renovacao_total numeric,segunda_total numeric);
CREATE FUNCTION public.commercial_map_revision(p_project_id uuid) RETURNS text LANGUAGE sql STABLE AS $$ SELECT md5(p_project_id::text) $$;
GRANT SELECT ON public.commercial_lots,public.map_entities,public.commercial_lot_pricing_2028,public.lot_sales,
 public.lot_sale_orders,public.lot_sale_order_items,public.lot_sale_installments TO authenticated;
ALTER TABLE public.commercial_lots ENABLE ROW LEVEL SECURITY;
CREATE POLICY map_view ON public.commercial_lots FOR SELECT TO authenticated USING (
 project_id IN (SELECT id FROM public.map_projects WHERE public.can_view_commercial_map(org_id)) OR
 entity_id IN (SELECT id FROM public.map_entities WHERE segment_id IN (SELECT public.map_accessible_segment_ids())));
ALTER TABLE public.lot_sale_orders ENABLE ROW LEVEL SECURITY;
CREATE POLICY order_view ON public.lot_sale_orders FOR SELECT TO authenticated USING (
 project_id IN(SELECT id FROM public.map_projects WHERE public.map_has_explicit_capability(org_id,'map.manage_sales')));

