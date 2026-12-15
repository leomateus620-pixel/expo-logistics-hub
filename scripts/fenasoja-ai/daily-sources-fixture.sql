-- Disposable QA schema only. See local-db.mjs. No production records or DDL.
ALTER TABLE public.tasks ADD COLUMN titulo text DEFAULT 'Preparar o transporte';
CREATE TABLE public.lot_negotiations (
 id uuid DEFAULT gen_random_uuid() PRIMARY KEY, lot_id uuid, status text, created_at timestamptz DEFAULT now()
);
CREATE TABLE public.lot_contracts (
 id uuid DEFAULT gen_random_uuid() PRIMARY KEY, lot_id uuid, order_id uuid, sale_id uuid, scope text, is_active boolean DEFAULT true
);
CREATE TABLE public.lot_contract_lots (contract_id uuid, lot_id uuid, removed_at timestamptz);
REVOKE ALL ON public.lot_contracts,public.lot_contract_lots,public.lot_negotiations FROM PUBLIC,anon,authenticated;
