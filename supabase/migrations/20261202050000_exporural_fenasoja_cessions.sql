BEGIN;

-- The ongoing 2028 edition uses the project's official 2026 cadastral base.
-- Fixed operation IDs make retries verify the same assignment and audit trail.
DO $assign$
DECLARE
  project constant uuid := '0538d132-34dd-4347-a33c-526edac7339c';
  harvest constant uuid := '4cab6780-0a6b-521d-a376-f648940c6034';
  headquarters constant uuid := 'be8a9d4d-4511-56d1-9920-e6b923c1951e';
  harvest_lots uuid[];
  headquarters_lots uuid[];
BEGIN
  WITH expected(num, lot_id, entity_id) AS (VALUES
    ('18', '31f964aa-6ad1-4a83-9664-2bc073824c4b'::uuid, '34b709a9-a6a6-4deb-b26b-fb3142fed4e7'::uuid),
    ('19', 'f43ba9f1-2fcb-431b-a15f-2efed32e37c7'::uuid, '8b3cedf5-53d0-4250-988d-bf2ef8021eca'::uuid),
    ('20', '723c4ead-8ebf-4306-919a-dc7faf1c7af3'::uuid, '903bcf60-670a-47b9-84a5-c3db100aaf7c'::uuid),
    ('24', 'a5cb70d7-953e-47e8-b11c-e4903bd4aa1c'::uuid, '856e21f2-e7b7-4118-85b3-5d47be47a6db'::uuid)
  )
  SELECT array_agg(l.id ORDER BY l.id) FILTER (WHERE num <> '24'),
         array_agg(l.id ORDER BY l.id) FILTER (WHERE num = '24')
  INTO harvest_lots, headquarters_lots
  FROM expected x
  JOIN public.commercial_lots l ON l.id=x.lot_id AND l.entity_id=x.entity_id AND l.project_id=project
    AND l.block='S' AND l.lot_number=x.num AND l.public_identifier='Q-S-'||x.num
    AND l.archived_at IS NULL AND l.commercial_package_role IS NULL
  JOIN public.map_entities e ON e.id=x.entity_id AND e.project_id=project AND e.public_identifier=l.public_identifier AND NOT e.is_archived
  JOIN public.map_entities q ON q.id=e.parent_entity_id AND q.project_id=project AND q.public_identifier='QUADRA-S'
  JOIN public.map_segments s ON s.id=e.segment_id AND s.project_id=project AND s.slug='exporural' AND s.is_active
  WHERE EXISTS (SELECT FROM public.map_entity_geometries g WHERE g.entity_id=e.id AND g.is_current);

  IF cardinality(harvest_lots) IS DISTINCT FROM 3 OR cardinality(headquarters_lots) IS DISTINCT FROM 1 THEN
    RAISE EXCEPTION 'Inventário divergente da quadra S da Exporural 2028.';
  END IF;
  -- This is the same routine used for Uso Fenasoja. It locks the lots, checks
  -- every active commercial link, snapshots pricing and audits each assignment.
  PERFORM app_private.create_space_cession(harvest,project,'Fenasoja',NULL,
    'Encerramento da Colheita Nacional da Soja',harvest_lots,'FENASOJA');
  PERFORM app_private.create_space_cession(headquarters,project,'Fenasoja',NULL,
    'QG da Exporural',headquarters_lots,'FENASOJA');
END $assign$;

COMMIT;
