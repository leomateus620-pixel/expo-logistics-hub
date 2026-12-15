# Recepção diária no banco

## Instalação e conferência

1. Revise [o protocolo](../../scripts/fenasoja-ai/daily-db.sql) e [as consultas autorizadas](../../scripts/fenasoja-ai/daily-sources.sql). Rode `node scripts/fenasoja-ai/daily-migration.mjs --check` para conferir os arquivos gerados e obter os dois hashes. Se editar as fontes de uma migração ainda pendente, gere os arquivos com o mesmo comando sem `--check`. Preserve todas as migrações aplicadas.
2. Compare as pontas do GitHub e do projeto no Lovable, inclusive os arquivos SQL e o diário do Drizzle. Confira os históricos do banco com as consultas abaixo. A versão 0050 valida a presença e o conteúdo de 0048 e 0049 e da migração Supabase anterior da assistente. A [consulta de dependências](../../scripts/fenasoja-ai/daily-db-preflight.sql) inspeciona colunas, funções e permissões. Investigue qualquer linha retornada antes de aplicar.
3. O migrador Drizzle do Lovable aplicou [0050](../../drizzle/migrations/0050_fenasoja_ai_daily.sql) ao gerar a [verificação 0051](../../drizzle/migrations/0051_fenasoja_ai_daily_install.sql). Em outro ambiente, aplique a cadeia versionada em ordem. A 0051 confere os registros da 0050 e recarrega o esquema. A transação da 0050 já executa [o SQL Supabase](../../supabase/migrations/20261215070000_fenasoja_ai_daily.sql), grava seu histórico, recarrega o esquema do PostgREST e permite ao Drizzle registrar a operação. Executar as duas cópias separadamente causaria duplicidade. Em caso de divergência, investigue o histórico antes de prosseguir.
4. Consulte os três registros novos pelos números de versão e compare os hashes com a saída do gerador. Confira os privilégios e o esquema. Registre separadamente as validações do banco, da Edge e do cliente.

```sql
SELECT created_at, hash FROM drizzle.__drizzle_migrations
WHERE created_at IN (1797149370282,1797179134548,1797316817032,1797319687518)
ORDER BY created_at;

SELECT version, name, encode(sha256(convert_to(array_to_string(statements,E'\n'),'UTF8')),'hex') AS hash
FROM supabase_migrations.schema_migrations
WHERE version IN ('20261213063000','20261215070000') ORDER BY version;

SELECT relname, relrowsecurity,
  has_table_privilege('authenticated',oid,'SELECT,INSERT,UPDATE,DELETE') AS direct_access,
  has_table_privilege('anon',oid,'SELECT,INSERT,UPDATE,DELETE') AS anonymous_access
FROM pg_class WHERE relnamespace='fenasoja_ai_private'::regnamespace
  AND relkind='r' AND starts_with(relname,'daily_') ORDER BY relname;

SELECT proname, prosecdef, proconfig,
  has_function_privilege('anon',oid,'EXECUTE') AS anonymous_access,
  has_function_privilege('authenticated',oid,'EXECUTE') AS signed_in
FROM pg_proc WHERE (pronamespace='public'::regnamespace AND starts_with(proname,'fenasoja_ai_daily'))
  OR (pronamespace='fenasoja_ai_private'::regnamespace AND proname='daily_transition')
ORDER BY proname;
```

As três tabelas têm RLS ativa e nenhum acesso direto pelos papéis de aplicativo. Cinco funções públicas e uma auxiliar privada têm caminho de busca vazio e exigem autenticação. As duas funções de definidor são a transição privada e a agregação comercial restrita. Verifique um cliente com sessão válida, dois logins simultâneos e uma recusa. Use o laboratório isolado para gerar casos de teste.

## Vínculos e histórico

O operador autorizado confere a conta e a organização de cada pessoa no cadastro ativo. Uma correspondência de nome fornece uma pista para revisão humana. Apenas IDs estáveis e revisados podem entrar em `fenasoja_ai_private.daily_bindings`. Cada organização admite um único titular por perfil editorial e um único perfil por titular. A operação abaixo usa parâmetros vinculados no ambiente administrativo. Em caso de dúvida, mantenha a conta sem vínculo.

```sql
INSERT INTO fenasoja_ai_private.daily_bindings(actor,org,persona)
SELECT user_id,org_id,$3::text FROM public.org_members
WHERE user_id=$1::uuid AND org_id=$2::uuid AND is_active;
```

Confira uma única inserção para cada vínculo solicitado. Mantenha o campo legado `external` em `false`. A aplicação atual não o usa para emitir permissões. Mudar esse campo não concede acesso a módulos, edições, dados ou funções. A exclusão do vínculo revoga a personalização. A verificação de escopo e a impressão digital do vínculo invalidam tentativas pendentes e impedem revalidações com acesso desatualizado.

A chave de `daily_deliveries` é a combinação de usuário autenticado e data civil em São Paulo. Uma reserva vale 30 segundos, com hash da tentativa, identificador aleatório próprio, sessão, organização e impressão digital do escopo. A repetição válida mantém o prazo original. Somente um consumo pode registrar a autorização. A perda de resposta depois dessa transação preserva a exclusividade do dia. O resumo manual continua disponível após revalidação e não grava uma entrega.

A confirmação após o primeiro quadro registra a estreia global em `daily_debut`. A entrega registra autorização e apresentação separadamente. Campos históricos de reprodução e interrupção não são preenchidos pela Edge. O histórico exibido à Edge considera até sete dias de apresentação anteriores na mesma organização. Cada nova reserva vencedora remove até 64 registros fora da janela de 35 datas civis. Sem atividade, a limpeza aguarda uma nova reserva. A marca de estreia fica separada para evitar a repetição da apresentação após a limpeza. Os recibos não contêm o relatório, nomes, áudio ou texto da conversa.

## Laboratório

Use um PostgreSQL descartável na porta 55493 conforme [QA](QA.md). Rode `node scripts/fenasoja-ai/daily-db-test.mjs` e `node --import tsx scripts/fenasoja-ai/daily-sources-test.mts`. O primeiro executa o migrador, inspeciona os dois históricos e as permissões, cria 12 tentativas concorrentes e oito consumos da reserva vencedora. Exercita troca de conta, sessão e organização, homônimo, autorização sem confirmação, virada do dia em ano bissexto, retenção, revogação e reversão. A simulação do relógio acontece apenas no banco descartável. O ensaio opcional `real-http.mts` verifica duas sessões Supabase Auth e duas tentativas simultâneas pelo PostgREST local.

No teste da Edge com dois logins da mesma conta sintética, uma sessão obteve a autorização de consumo. O identificador retornado por “Ver compromisso” coincidiu com o do evento consultado no banco. A outra sessão abriu o resumo manual sem repetir a brincadeira. A remoção do vínculo invalidou a verificação do cartão com HTTP 409.

O comando `node --import tsx scripts/fenasoja-ai/real-http.mts --measure-daily` acrescenta 20 contas sintéticas independentes com um próximo compromisso. Em 15/12/2026, no Apple M5 com Node 22.22.0, Deno 2.9.6, Supabase Auth 2.199.0, PostgREST 16.8 e PostgreSQL 16.16, o ensaio em loopback, já aquecido, registrou os percentis pelo método do posto mais próximo.

| Intervalo | P50 (ms) | P95 (ms) |
|---|---:|---:|
| Reserva e preparo | 53,2 | 91,9 |
| Revalidação e consumo | 60,5 | 101,9 |
| Início do preparo até a resposta do cartão validada | 112,9 | 193,8 |
| Confirmação da apresentação | 28,2 | 45,8 |
| Nova entrada silenciosa | 39,7 | 63,1 |

Até receber o cartão, o cliente fez dois pedidos à Edge, que chamou 13 RPCs no PostgREST. A confirmação fez um pedido e duas RPCs. A reentrada fez um pedido e cinco RPCs. Cada pedido à Edge também verifica a identidade no Auth. A medição exclui login, montagem da interface e latência externa. As amostras e os dados artificiais limitam a extrapolação para produção.

## Reversão

Para conter a funcionalidade, desative a recepção na Edge. Se também for necessário bloquear as novas funções, versione o [roteiro de reversão](daily-rollback.sql) no mesmo processo de migração. O roteiro preserva a conversa manual, os recibos e os históricos. Após conferir os hashes, versione a [restauração](daily-restore.sql) e repita os testes de permissão.
