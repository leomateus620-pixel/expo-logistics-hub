-- Aprovação de divulgação na raiz por vínculo revisado, nunca por slug isolado.
-- Um novo vínculo exige nova revisão. A rotação do mesmo vínculo usa o token vigente.
-- Reversão em migração posterior: DROP FUNCTION public.public_map_directory();
CREATE FUNCTION public.public_map_directory()
RETURNS TABLE(slug text, token text)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = ''
AS $directory$
  WITH approved(slug, link_id, kind, scope_key) AS (VALUES
    ('pavilhao-1',  'c10972af-0f37-4e6b-97af-89cf25b0f1f9'::uuid, 'PAVILION', 'B1'),
    ('pavilhao-3',  '3317f6c8-2403-4e6f-95cb-9b085c87506e', 'PAVILION', 'B6'),
    ('pavilhao-5',  '20712730-49fc-4afc-902b-b929da4a7ca4', 'PAVILION', 'B8'),
    ('pavilhao-8',  '409daf5e-1b5a-4585-83ae-163a2fbaaf80', 'PAVILION', 'B4'),
    ('pavilhao-12', 'f000129c-0f76-491d-b143-d05b6aec8d5a', 'PAVILION', 'B3'),
    ('pavilhao-13', 'b7d59c27-b81e-4fe6-b729-e95e843dd6b0', 'PAVILION', 'B5'),
    ('pavilhao-14', '154fa558-172a-49d8-862c-5987c7bc4830', 'PAVILION', 'B2'),
    ('exporural', '37765982-7e4b-449c-99a0-95e772b9dcf8', 'SEGMENT', 'exporural'),
    ('industria-comercio-servicos-externo', '1d68d38d-5e47-438b-8e19-8cddaa6930ff',
      'SEGMENT_EXTERNAL', 'industria-comercio-servicos'),
    ('espaco-automovel', '29fc57e3-9a74-4ad1-bc5e-edf5f0a3fc3e', 'ENTITY_SET', NULL)
  )
  SELECT l.slug, l.token
  FROM approved a
  JOIN app_private.park_scopes s ON s.link_id = a.link_id AND s.slug = a.slug AND s.active
  JOIN public.public_map_links l ON l.id = s.link_id AND l.slug = s.slug
    AND l.scope_kind = a.kind AND l.scope_key IS NOT DISTINCT FROM a.scope_key
  -- A pausa global só vale para o Parque Completo. O projeto e o escopo continuam obrigatórios.
  JOIN app_private.park_publication p ON p.project_id = l.project_id AND p.singleton
  JOIN public.map_projects m ON m.id = p.project_id AND m.org_id = l.org_id AND NOT m.is_archived
  WHERE p.project_id = '0538d132-34dd-4347-a33c-526edac7339c'
    AND l.is_active AND l.revoked_at IS NULL AND (l.expires_at IS NULL OR l.expires_at > now())
    AND l.token ~ '^[a-zA-Z0-9_+-]{24,128}$'
    AND l.token_hash = encode(extensions.digest(l.token, 'sha256'), 'hex')
    AND CASE
      WHEN a.kind = 'PAVILION' THEN EXISTS (
        SELECT FROM public.map_entities e WHERE e.id = s.pavilion_id AND e.project_id = l.project_id
          AND NOT e.is_archived AND e.classification = 'PAVILION' AND e.public_identifier = a.scope_key
      )
      WHEN s.pavilion_id IS NOT NULL THEN false
      WHEN a.kind IN ('SEGMENT','SEGMENT_EXTERNAL') THEN EXISTS (
        SELECT FROM public.map_segments g WHERE g.project_id = l.project_id AND g.slug = a.scope_key AND g.is_active
      )
      -- A lista explícita do Automóvel não pode ser trocada por outro conjunto.
      ELSE cardinality(l.scope_entity_ids) = cardinality(s.approved_lots) AND (
        SELECT count(DISTINCT c.entity_id) FROM public.commercial_lots c
        WHERE c.project_id = l.project_id AND c.id = ANY(s.approved_lots) AND c.entity_id = ANY(l.scope_entity_ids)
      ) = cardinality(s.approved_lots)
    END
  ORDER BY l.sort_order
$directory$;
--> statement-breakpoint
REVOKE ALL ON FUNCTION public.public_map_directory() FROM PUBLIC, anon, authenticated;
--> statement-breakpoint
GRANT EXECUTE ON FUNCTION public.public_map_directory() TO anon, authenticated;
--> statement-breakpoint
NOTIFY pgrst, 'reload schema';
