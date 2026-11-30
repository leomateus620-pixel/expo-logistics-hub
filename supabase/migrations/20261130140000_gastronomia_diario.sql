BEGIN;

-- gastro_fin_save serializes writes per project before inserting the event.
-- The sequence therefore gives each fair a stable committed high-water mark,
-- including a transaction started before the browser requested its first page.
ALTER TABLE public.gastro_fin_events ADD COLUMN revision bigint GENERATED ALWAYS AS IDENTITY;
CREATE UNIQUE INDEX gastro_fin_project_revision ON public.gastro_fin_events(project_id,revision);
CREATE INDEX gastro_fin_replacement ON public.gastro_fin_events(project_id,source_id,revision) WHERE kind IN ('energy','reverse');

-- Calculate amounts from the immutable journal at a single snapshot. One approved
-- fair-wide bill covers each date of consumption but is booked only on its day.
CREATE FUNCTION public.gastro_fin_positions(p_project uuid,p_from date,p_to date,p_lot uuid DEFAULT NULL,p_operator uuid DEFAULT NULL)
RETURNS TABLE(point_total jsonb) LANGUAGE sql STABLE SECURITY INVOKER SET search_path='' AS $$
 WITH events AS MATERIALIZED (
   SELECT * FROM public.gastro_fin_events e WHERE project_id=p_project AND day BETWEEN p_from AND p_to AND lot_id IS NOT NULL
    AND (p_lot IS NULL OR lot_id=p_lot) AND (p_operator IS NULL OR operator_id=p_operator)
 ), parties AS (
   SELECT DISTINCT ON (lot_id,operator_id) e.lot_id,e.operator_id,e.point_name,e.structure_name,e.operator_name
   FROM events e ORDER BY lot_id,operator_id,recorded_at DESC,revision DESC
 ), active AS MATERIALIZED (
   SELECT e.* FROM events e WHERE e.kind IN ('receipt','energy') AND NOT EXISTS(
     SELECT FROM public.gastro_fin_events r WHERE r.project_id=e.project_id AND r.source_id=e.id AND r.kind IN ('energy','reverse'))
 ), bills AS MATERIALIZED (
   SELECT a.lot_id,a.operator_id,k.* FROM active a JOIN public.gastro_fin_energy k ON k.event_id=a.id
 ), gross_by_day AS (
   SELECT a.lot_id,a.operator_id,coalesce(a.consumption_day,a.day) AS consumed_on,sum(i.quantity::bigint*i.fair_cents) credit
   FROM active a JOIN public.gastro_fin_items i ON i.event_id=a.id GROUP BY 1,2,3
 ), covered AS (
   SELECT d.*,EXISTS(SELECT FROM bills b WHERE b.lot_id=d.lot_id AND b.operator_id=d.operator_id
     AND b.verification='approved' AND d.consumed_on BETWEEN b.starts_on AND b.ends_on) AS has_bill FROM gross_by_day d
 ), credits AS (
   SELECT lot_id,operator_id,sum(credit) gross, coalesce(sum(credit) FILTER(WHERE has_bill),0) approved_credit,
     array_agg(consumed_on ORDER BY consumed_on) FILTER(WHERE NOT has_bill) pending
   FROM covered GROUP BY lot_id,operator_id
 ), amounts AS (
   SELECT lot_id,operator_id,coalesce(sum(charged_cents) FILTER(WHERE verification='approved'),0) charged,
     bool_or(verification='approved') has_approved,bool_or(verification='pending') has_pending
   FROM bills GROUP BY lot_id,operator_id
 )
 SELECT to_jsonb(p)||jsonb_build_object('credit',coalesce(c.gross,0),'charged',coalesce(b.charged,0),
   'balance',coalesce(c.gross,0)-coalesce(b.charged,0),
   'approved_balance',coalesce(c.approved_credit,0)-coalesce(b.charged,0),
   'pending_days',coalesce(c.pending,'{}'::date[]),
   'energy_partial',coalesce(b.has_approved,false) AND (coalesce(b.has_pending,false) OR c.pending IS NOT NULL),
   'energy_ready',coalesce(b.has_approved,false) AND NOT b.has_pending AND c.pending IS NULL)
 FROM parties p LEFT JOIN credits c USING(lot_id,operator_id) LEFT JOIN amounts b USING(lot_id,operator_id);
$$;
REVOKE ALL ON FUNCTION public.gastro_fin_positions(uuid,date,date,uuid,uuid) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.gastro_fin_positions(uuid,date,date,uuid,uuid) TO authenticated;

CREATE OR REPLACE FUNCTION public.gastro_fin_detail(p_project uuid,p_lot uuid,p_operator uuid,p_from date,p_to date)
RETURNS jsonb LANGUAGE sql STABLE SECURITY INVOKER SET search_path='' AS $$
 SELECT coalesce((SELECT point_total FROM public.gastro_fin_positions(p_project,p_from,p_to,p_lot,p_operator)),
   jsonb_build_object('credit',0,'charged',0,'balance',0,'approved_balance',0,'energy_ready',false,'energy_partial',false,'pending_days','[]'::jsonb))
 ||jsonb_build_object('events',coalesce((SELECT jsonb_agg(to_jsonb(j)-'project_id' ORDER BY recorded_at,id)
   FROM public.gastro_fin_journal j WHERE j.project_id=p_project AND j.lot_id=p_lot AND j.operator_id=p_operator
   AND j.day BETWEEN p_from AND p_to AND j.kind IN ('energy','receipt','allocate','reverse')),'[]'::jsonb));
$$;

CREATE FUNCTION public.gastro_finance_page(p_project uuid,p_from date,p_to date,p_after bigint DEFAULT 0,p_cut bigint DEFAULT NULL,p_limit int DEFAULT 120)
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path='' AS $$
DECLARE org uuid; cutoff bigint; header jsonb; output jsonb;
BEGIN
 org:=public.gastro_assert_project(p_project);
 IF p_from IS NULL OR p_to IS NULL OR p_to<p_from OR p_to-p_from>366 OR p_limit IS NULL OR p_limit NOT BETWEEN 1 AND 250
   OR p_after IS NULL OR p_after<0 OR (p_cut IS NOT NULL AND p_after>p_cut) OR (p_cut IS NULL AND p_after<>0)
 THEN RAISE EXCEPTION 'Período ou cursor de consulta inválido.'; END IF;
 IF p_cut IS NULL THEN
   SELECT coalesce(max(revision),0) INTO cutoff FROM public.gastro_fin_events WHERE project_id=p_project;
   WITH positions AS MATERIALIZED (SELECT point_total FROM public.gastro_fin_positions(p_project,p_from,p_to))
   SELECT jsonb_build_object(
    'totals',jsonb_build_object(
      'payable',coalesce((SELECT sum(greatest(0,(point_total->>'approved_balance')::bigint)) FROM positions),0),
      'receivable',coalesce((SELECT sum(greatest(0,-(point_total->>'approved_balance')::bigint)) FROM positions),0)),
    'commissions',coalesce((SELECT jsonb_agg(jsonb_build_object('id',c.id,'name',c.nome,'type',c.unit_type,'people',coalesce((
      SELECT jsonb_agg(jsonb_build_object('id',p.id,'name',p.display_name,'role',r.relationship_role) ORDER BY r.is_primary DESC,p.display_name)
      FROM public.commission_responsibles r JOIN public.commission_people p ON p.id=r.person_id AND p.org_id=org
      WHERE r.org_id=org AND r.commission_id=c.id AND r.active),'[]'::jsonb)) ORDER BY c.display_order,c.nome)
      FROM public.commissions c WHERE c.org_id=org AND c.is_active AND c.is_official),'[]'::jsonb),
    'points',coalesce((SELECT jsonb_agg(point_total ORDER BY point_total->>'structure_name',point_total->>'point_name')
      FROM positions),'[]'::jsonb),
    'tariffs',coalesce((SELECT jsonb_agg(to_jsonb(t)-'project_id' ORDER BY valid_from DESC)
      FROM public.gastro_fin_tariffs t WHERE project_id=p_project),'[]'::jsonb),
    'versions',coalesce((SELECT jsonb_agg((to_jsonb(s)-'project_id'-'statement')||jsonb_build_object('actor',e.actor_name,
      'note',e.note,'recorded_at',e.recorded_at) ORDER BY e.recorded_at DESC,s.version DESC)
      FROM public.gastro_fin_statements s JOIN public.gastro_fin_events e ON e.id=s.event_id
      WHERE s.project_id=p_project AND s.day BETWEEN p_from AND p_to),'[]'::jsonb)
   ) INTO header;
 ELSE cutoff:=p_cut; END IF;

 WITH ids AS MATERIALIZED (
  SELECT e.id,e.revision FROM public.gastro_fin_events e
  WHERE e.project_id=p_project AND e.revision>p_after AND e.revision<=cutoff AND
   (e.day BETWEEN p_from AND p_to OR EXISTS(
      SELECT FROM public.gastro_fin_items i JOIN public.gastro_fin_events issue ON issue.project_id=i.project_id AND issue.id=i.issue_id
      WHERE i.event_id=e.id AND issue.day BETWEEN p_from AND p_to))
  ORDER BY e.revision LIMIT p_limit+1
 ), page_ids AS (SELECT * FROM ids ORDER BY revision LIMIT p_limit)
 SELECT jsonb_build_object('header',header,'cut',cutoff,'more',(SELECT count(*) FROM ids)>p_limit,
   'next',coalesce(max(p.revision),p_after),
   'events',coalesce(jsonb_agg((to_jsonb(j)-'project_id')||jsonb_build_object('superseded',EXISTS(
     SELECT FROM public.gastro_fin_events r WHERE r.project_id=p_project AND r.source_id=j.id AND r.revision<=cutoff
      AND r.kind IN ('energy','reverse'))) ORDER BY p.revision),'[]'::jsonb))
 INTO output FROM page_ids p JOIN public.gastro_fin_journal j ON j.id=p.id AND j.project_id=p_project;
 RETURN output;
END $$;
REVOKE ALL ON FUNCTION public.gastro_finance_page(uuid,date,date,bigint,bigint,integer) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.gastro_finance_page(uuid,date,date,bigint,bigint,integer) TO authenticated;
COMMIT;
