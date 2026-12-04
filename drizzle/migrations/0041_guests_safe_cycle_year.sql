CREATE OR REPLACE VIEW public.guests_safe
WITH (security_invoker = on) AS
SELECT id,
    org_id,
    nome,
    tipo,
    hotel_nome,
    observacoes,
    checkin_em,
    checkout_em,
    prioridade,
    created_at,
    updated_at,
    CASE
        WHEN public.get_user_org_role(auth.uid(), org_id) = ANY (ARRAY['admin'::public.org_role, 'gestor'::public.org_role, 'operador'::public.org_role]) THEN email
        ELSE NULL::text
    END AS email,
    CASE
        WHEN public.get_user_org_role(auth.uid(), org_id) = ANY (ARRAY['admin'::public.org_role, 'gestor'::public.org_role, 'operador'::public.org_role]) THEN telefone
        ELSE NULL::text
    END AS telefone,
    cycle_year
FROM public.guests;