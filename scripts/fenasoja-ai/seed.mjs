import { readSql } from './local-db.mjs';
export const id = (n) => '20000000-0000-4000-8000-' + String(n).padStart(12, '0');
export const org = id(101),
  other = id(102),
  central = id(201),
  logistics = id(202);
export const who = (db, actor, work, sid = id(900)) =>
  db.begin(async (tx) => {
    await tx`SET LOCAL ROLE authenticated`;
    await tx`select set_config('request.jwt.claim.sub',${actor},true),set_config('qa.sid',${sid},true)`;
    return work(tx);
  });
export async function seed(db) {
  const bridge = readSql('supabase/tests/cronograma_restaurant_bridge.test.sql');
  await db
    .unsafe(
      bridge
        .slice(
          bridge.indexOf('INSERT INTO public.organizations'),
          bridge.indexOf('SELECT pg_temp.assert_true('),
        )
        .replaceAll('10000000-0000-0000-0000-000000000001', org)
        .replaceAll('10000000-0000-0000-0000-000000000002', other)
        .replaceAll('20000000-0000-0000-0000-', '20000000-0000-4000-8000-'),
    )
    .simple();
  await db`update org_members set nome_exibicao='Leonardo Matheus Stroschein' where user_id=${id(1)}`;
  await db`insert into public.org_members (org_id,user_id,role,nome_exibicao) values
    (${org},${id(7)},'leitura','Clara'),(${org},${id(8)},'leitura','André'),(${org},${id(9)},'leitura','Marina')`;
  await db`insert into public.user_capabilities values (${org},${id(1)},'cronograma_eventos_access'),
    (${org},${id(7)},'cronograma_eventos_access'),(${org},${id(7)},'cronograma_scoped_access')`;
  await db`insert into public.commissions(id,org_id,nome,slug) values
    (${central},${org},'Comissão Central','central'),(${logistics},${org},'Logística, Hotelaria e Turismo','logistica-hotelaria-e-turismo')`;
  await db`insert into public.commission_people values
    (${id(301)},${org},'Fabiano Soltes',${id(2)}),(${id(302)},${org},'Jason Drey',${id(3)}),
    (${id(303)},${org},'André Silva',${id(8)})`;
  await db`insert into public.commission_responsibles(org_id,commission_id,person_id,user_id)
    select org_id,case when user_id=${id(8)} then ${logistics}::uuid else ${central}::uuid end,id,user_id from public.commission_people`;
  await db`insert into agenda_private.cronograma_restaurant_config(org_id,responsible_user_id,enabled,configured_by)
    values(${org},${id(3)},true,${id(4)})`;
}
