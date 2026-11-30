BEGIN;

-- A bill may be presented on the last day and substantiate receipts consumed on
-- earlier days. Preserve evidence of that coverage independently of the booking.
CREATE OR REPLACE FUNCTION public.gastro_fin_positions(p_project uuid,p_from date,p_to date,p_lot uuid DEFAULT NULL,p_operator uuid DEFAULT NULL)
RETURNS TABLE(point_total jsonb) LANGUAGE sql STABLE SECURITY INVOKER SET search_path='' AS $$
 WITH events AS MATERIALIZED (
   SELECT * FROM public.gastro_fin_events e WHERE e.project_id=p_project AND e.day BETWEEN p_from AND p_to AND e.lot_id IS NOT NULL
     AND (p_lot IS NULL OR e.lot_id=p_lot) AND (p_operator IS NULL OR e.operator_id=p_operator)
 ), parties AS (
   SELECT DISTINCT ON (lot_id,operator_id) lot_id,operator_id,point_name,structure_name,operator_name
   FROM events ORDER BY lot_id,operator_id,recorded_at DESC,revision DESC
 ), gross_by_day AS MATERIALIZED (
   SELECT e.lot_id,e.operator_id,coalesce(e.consumption_day,e.day) consumed_on,sum(i.quantity::bigint*i.fair_cents) credit
   FROM events e JOIN public.gastro_fin_items i ON i.project_id=e.project_id AND i.event_id=e.id
   WHERE e.kind='receipt' AND NOT EXISTS (
     SELECT FROM public.gastro_fin_events r WHERE r.project_id=e.project_id AND r.source_id=e.id AND r.kind='reverse')
   GROUP BY 1,2,3
 ), bills AS MATERIALIZED (
   SELECT e.id,e.lot_id,e.operator_id,e.day AS accounted_on,e.day BETWEEN p_from AND p_to AS booked_here,
     e.actor_id,e.actor_name,e.recorded_at,k.starts_on,k.ends_on,k.mode,k.verification,k.kwh,k.charged_cents
   FROM public.gastro_fin_events e JOIN public.gastro_fin_energy k ON k.project_id=e.project_id AND k.event_id=e.id
   JOIN parties p USING(lot_id,operator_id)
   WHERE e.project_id=p_project AND e.kind='energy' AND NOT EXISTS(
     SELECT FROM public.gastro_fin_events r WHERE r.project_id=e.project_id AND r.source_id=e.id AND r.kind IN ('energy','reverse'))
     AND (e.day BETWEEN p_from AND p_to OR EXISTS (
       SELECT FROM gross_by_day d WHERE d.lot_id=e.lot_id AND d.operator_id=e.operator_id AND d.consumed_on BETWEEN k.starts_on AND k.ends_on))
 ), covered AS (
   SELECT d.*,EXISTS(SELECT FROM bills b WHERE b.lot_id=d.lot_id AND b.operator_id=d.operator_id
     AND b.verification='approved' AND d.consumed_on BETWEEN b.starts_on AND b.ends_on) AS has_bill FROM gross_by_day d
 ), credits AS (
   SELECT lot_id,operator_id,sum(credit) gross,coalesce(sum(credit) FILTER(WHERE has_bill),0) approved_credit,
     array_agg(consumed_on ORDER BY consumed_on) FILTER(WHERE NOT has_bill) pending
   FROM covered GROUP BY 1,2
 ), amounts AS (
   SELECT lot_id,operator_id,coalesce(sum(charged_cents) FILTER(WHERE booked_here AND verification='approved'),0) charged,
     bool_or(verification='approved') has_approved,bool_or(verification='pending') has_pending,
     jsonb_agg(jsonb_build_object('id',id,'starts_on',starts_on,'ends_on',ends_on,'accounted_on',accounted_on,
       'actor_id',actor_id,'actor_name',actor_name,'recorded_at',recorded_at,'kwh',kwh,'mode',mode,
       'charged_cents',charged_cents) ORDER BY accounted_on,id) FILTER(WHERE NOT booked_here AND verification='approved') other_bookings
   FROM bills GROUP BY 1,2
 )
 SELECT to_jsonb(p)||jsonb_build_object('credit',coalesce(c.gross,0),'charged',coalesce(b.charged,0),
   'balance',coalesce(c.gross,0)-coalesce(b.charged,0),'approved_balance',coalesce(c.approved_credit,0)-coalesce(b.charged,0),
   'pending_days',coalesce(c.pending,'{}'::date[]),'coverage',coalesce(b.other_bookings,'[]'::jsonb),
   'energy_partial',coalesce(b.has_approved,false) AND (coalesce(b.has_pending,false) OR c.pending IS NOT NULL),
   'energy_ready',coalesce(b.has_approved,false) AND NOT b.has_pending AND c.pending IS NULL)
 FROM parties p LEFT JOIN credits c USING(lot_id,operator_id) LEFT JOIN amounts b USING(lot_id,operator_id);
$$;
COMMIT;
