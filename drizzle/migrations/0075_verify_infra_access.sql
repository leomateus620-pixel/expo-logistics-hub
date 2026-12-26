-- Verificação somente de leitura após 0072–0074. Sem DDL e sem DML.
do $$
declare obj text; fn regprocedure; principal text;
begin
  foreach obj in array array[
    'infra.commission_roster(uuid)','infra.crew_person(uuid,uuid)','infra.crew_read(uuid,text,jsonb,text[])',
    'infra.a3_reviews(uuid)','infra.source_catalog(uuid,jsonb)','infra.network_sheet(uuid,jsonb)',
    'infra.rights(uuid,uuid)','infra.reviewer_list(uuid)','infra.plan_2026_4_ready()'
  ] loop
    fn := to_regprocedure(obj);
    if fn is null then raise exception 'Função ausente: %.', obj; end if;
    foreach principal in array array['anon','authenticated','service_role'] loop
      if has_function_privilege(principal, fn, 'EXECUTE') then
        raise exception 'Execução direta de % por %.', obj, principal;
      end if;
    end loop;
  end loop;
  if to_regprocedure('public.infra_read(uuid,text,jsonb)') is null
     or has_function_privilege('anon','public.infra_read(uuid,text,jsonb)'::regprocedure,'EXECUTE')
     or not has_function_privilege('authenticated','public.infra_read(uuid,text,jsonb)'::regprocedure,'EXECUTE') then
    raise exception 'Autorização divergente em public.infra_read.';
  end if;
end $$;