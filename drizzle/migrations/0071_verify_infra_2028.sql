do $$
declare bad text;
begin
 if to_regnamespace('infra') is null then raise exception 'Esquema infra ausente.'; end if;
 select c.relname into bad from pg_class c join pg_namespace n on n.oid=c.relnamespace
  where n.nspname='infra' and c.relkind in ('r','p') and not c.relrowsecurity limit 1;
 if found then raise exception 'Tabela sem RLS em infra.%.',bad; end if;
 if to_regprocedure('public.infra_context(uuid)') is null
  or to_regprocedure('public.infra_command(uuid,text,uuid,jsonb)') is null
  or to_regprocedure('public.infra_public(text,text,uuid,jsonb)') is null
  or to_regprocedure('public.infra_read(uuid,text,jsonb)') is null
 then raise exception 'Função de acesso da Infraestrutura ausente.'; end if;
end $$;