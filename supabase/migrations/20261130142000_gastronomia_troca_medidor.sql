BEGIN;
-- Two independently monotonic meter registers, including a replacement within the same day.
CREATE TABLE public.gastro_fin_meter_exchanges (
 project_id uuid NOT NULL,event_id uuid PRIMARY KEY,exchanged_on date NOT NULL,
 outgoing_meter text NOT NULL CHECK(length(trim(outgoing_meter)) BETWEEN 1 AND 120),
 incoming_meter text NOT NULL CHECK(length(trim(incoming_meter)) BETWEEN 1 AND 120 AND incoming_meter<>outgoing_meter),
 outgoing_initial numeric(15,4) NOT NULL CHECK(outgoing_initial>=0),
 outgoing_final numeric(15,4) NOT NULL CHECK(outgoing_final>=outgoing_initial),
 incoming_initial numeric(15,4) NOT NULL CHECK(incoming_initial>=0),
 incoming_final numeric(15,4) NOT NULL CHECK(incoming_final>=incoming_initial),
 exchanged_by text NOT NULL CHECK(length(trim(exchanged_by)) BETWEEN 1 AND 160),
 FOREIGN KEY(project_id,event_id) REFERENCES public.gastro_fin_events(project_id,id)
);
ALTER TABLE public.gastro_fin_meter_exchanges ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.gastro_fin_meter_exchanges FROM PUBLIC,anon,authenticated;
GRANT SELECT ON public.gastro_fin_meter_exchanges TO authenticated;
CREATE POLICY gastro_read ON public.gastro_fin_meter_exchanges FOR SELECT TO authenticated
 USING(project_id IN (SELECT public.gastro_accessible_projects()));

CREATE FUNCTION public.gastro_fin_exchange_meter(p_project uuid,p_request uuid,p_body jsonb)
RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE
 k jsonb:=p_body->'energy'; x jsonb:=k->'exchange'; v_id uuid; v_existing uuid;
 exchange_day date:=(x->>'exchanged_on')::date;
 old_start numeric(15,4):=(x->>'outgoing_initial')::numeric; old_end numeric(15,4):=(x->>'outgoing_final')::numeric;
 new_start numeric(15,4):=(x->>'incoming_initial')::numeric; new_end numeric(15,4):=(x->>'incoming_final')::numeric;
BEGIN
 PERFORM public.gastro_assert_project(p_project);
 IF p_body->>'kind' IS DISTINCT FROM 'energy' OR k->>'mode' IS DISTINCT FROM 'exchange'
 OR exchange_day NOT BETWEEN (k->>'starts_on')::date AND (k->>'ends_on')::date
 OR nullif(btrim(k->>'initial_reader'),'') IS NULL OR nullif(btrim(k->>'final_reader'),'') IS NULL
 THEN RAISE EXCEPTION 'Confira o intervalo e os responsáveis pelas leituras dos medidores.'; END IF;
 PERFORM pg_advisory_xact_lock(hashtextextended('gastro-fin:'||p_project::text,0));
 SELECT id INTO v_existing FROM public.gastro_fin_events WHERE project_id=p_project AND actor_id=auth.uid() AND request_id=p_request;
 IF v_existing IS NOT NULL AND NOT EXISTS(SELECT FROM public.gastro_fin_meter_exchanges WHERE event_id=v_existing)
 THEN RAISE EXCEPTION 'A chave já foi usada em outro lançamento.'; END IF;
 -- The billing RPC receives the measured deltas and never subtracts the first meter
 -- register from the second. Its transaction owns the bill, request replay and audit.
 v_id:=public.gastro_fin_save(p_project,p_request,jsonb_set(p_body,'{energy}',k||jsonb_build_object(
  'mode','informed','initial_kwh',NULL,'final_kwh',NULL,'meter',x->>'incoming_meter',
  'kwh',old_end-old_start+new_end-new_start)));
 INSERT INTO public.gastro_fin_meter_exchanges VALUES(p_project,v_id,exchange_day,x->>'outgoing_meter',x->>'incoming_meter',
  old_start,old_end,new_start,new_end,x->>'exchanged_by') ON CONFLICT(event_id) DO NOTHING;
 RETURN v_id;
END $$;
REVOKE ALL ON FUNCTION public.gastro_fin_exchange_meter(uuid,uuid,jsonb) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.gastro_fin_exchange_meter(uuid,uuid,jsonb) TO authenticated;

CREATE OR REPLACE VIEW public.gastro_fin_journal WITH (security_invoker=true) AS
SELECT e.id,e.project_id,e.kind,e.day,e.consumption_day,e.recorded_at,e.actor_id,e.actor_name,e.commission_id,e.person_id,
 e.lot_id,e.operator_id,e.point_name,e.structure_name,e.operator_name,e.responsible,e.note,e.shift,e.source_id,
 EXISTS(SELECT 1 FROM public.gastro_fin_events r WHERE r.project_id=e.project_id AND r.source_id=e.id AND r.kind IN ('energy','reverse')) AS superseded,
 coalesce((SELECT jsonb_agg((to_jsonb(i)-'project_id'-'event_id') ORDER BY i.category)
    FROM public.gastro_fin_items i WHERE i.event_id=e.id),'[]'::jsonb) AS items,
 (to_jsonb(k)-'project_id'-'event_id') || CASE WHEN x.event_id IS NULL THEN '{}'::jsonb ELSE jsonb_build_object(
  'mode','exchange','initial_kwh',x.outgoing_initial,'final_kwh',x.incoming_final,'exchange',to_jsonb(x)-'project_id'-'event_id') END AS energy
FROM public.gastro_fin_events e LEFT JOIN public.gastro_fin_energy k ON k.event_id=e.id
LEFT JOIN public.gastro_fin_meter_exchanges x ON x.event_id=e.id;
COMMIT;
