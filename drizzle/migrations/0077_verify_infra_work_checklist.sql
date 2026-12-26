-- Verificação somente de leitura após 0076. Sem DDL e sem DML.
do $$
declare principal text; fn regprocedure; n bigint;
begin
  fn := to_regprocedure('infra.owns_work(uuid,uuid)');
  if fn is null then raise exception 'Função ausente: infra.owns_work(uuid,uuid).'; end if;
  foreach principal in array array['anon','authenticated','service_role'] loop
    if has_function_privilege(principal, fn, 'EXECUTE')
       or has_sequence_privilege(principal, 'infra.milestones_sequence_no_seq', 'USAGE,SELECT,UPDATE')
       or has_schema_privilege(principal, 'infra', 'USAGE') then
      raise exception 'Acesso direto às etapas para %.', principal;
    end if;
  end loop;
  if to_regprocedure('public.infra_command(uuid,text,uuid,jsonb)') is null
     or has_function_privilege('anon','public.infra_command(uuid,text,uuid,jsonb)'::regprocedure,'EXECUTE')
     or not has_function_privilege('authenticated','public.infra_command(uuid,text,uuid,jsonb)'::regprocedure,'EXECUTE') then
    raise exception 'Autorização divergente em public.infra_command.';
  end if;
  select count(*) into n from pg_class c
   where c.relnamespace='infra'::regnamespace and c.relkind in ('r','p') and not c.relrowsecurity;
  if n > 0 then raise exception 'Tabelas de infra sem RLS: %.', n; end if;
  if not infra.plan_2026_4_ready() then raise exception 'Planta 2026.4 divergente.'; end if;
  with etapas as (
    select w.context_id,w.id,w.state,w.progress,count(m.id) as total,count(m.completed_on) as concluidas,
      count(*) filter (where (m.completed_on is null) <> (m.completed_by is null)) as sem_autoria
    from infra.works w left join infra.milestones m on m.context_id=w.context_id and m.work_id=w.id
    where w.method='checklist'
    group by w.context_id,w.id
  )
  select count(*) filter (where total=0 or progress is distinct from round(100.0*concluidas/nullif(total,0),3)
    or (state='done' and concluidas<>total) or sem_autoria>0) into n from etapas;
  if n > 0 then raise exception 'Desvios nas etapas das obras: %.', n; end if;
end $$;