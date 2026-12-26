# Banco e retorno seguro · Infraestrutura 2028

O ponto de partida consta em [BASE.md](BASE.md). A instalação é incremental em um portal que já possui a autenticação, o cadastro institucional, o parque e a Gastronomia. A primeira instalação do domínio começa sem esquema `infra`. Não há segunda instalação em `supabase/migrations`. As cópias de migrações históricas ali servem para conferir os contratos de leitura.

## Ordem de instalação

| Arquivo em drizzle/migrations | Responsabilidade |
| --- | --- |
| `0061_infra_context.sql` | Contexto, edição, direitos, identidade de operações, auditoria, modelos e proteção das tabelas. |
| `0062_infra_service.sql` | Ocupação vigente, turnos, solicitações, tentativas, fila, resposta, convites, arquivos e autorização de campo. |
| `0063_infra_works.sql` | Obras, medições, custos próprios, fornecedores e cotações. |
| `0064_infra_inventory.sql` | [Suprimentos, estoque, patrimônio, termos e custódia](ESTOQUE.md). |
| `0065_infra_networks.sql` | Pontos, declarações, entradas, medidores, ativos e redes técnicas. |
| `0066_infra_documents.sql` | [Arquivo, requisitos, revisões, documentos e ofícios](CONTRATO-DOCUMENTAL.md). |
| `0067_infra_park.sql` | Projeção física, vínculos e revisões das marcações do módulo, análise de interferências. |
| `0068_infra_reports.sql` | Indicadores, TV, fechamento e [referências históricas](IMPORTACAO.md). |
| `0069_infra_gateway.sql` | Únicas quatro funções expostas. Autorização, validação e repetição segura. |
| `0070_infra_verify.sql` | Verificação do catálogo em leitura. Uma divergência interrompe a etapa. Nenhum dado de negócio é criado para verificação. |
| `0071_verify_infra_2028.sql` | Conferência da instalação pelo projeto Lovable. |
| `0072_infra_field_roster.sql` | Equipes restritas à unidade e nomes externos registrados no turno. |
| `0073_infra_network_sheets.sql` | Projeções das redes e revisão de montagens independente da fila. |
| `0074_infra_admin_rights.sql` | Permissões herdadas do cargo de administrador ativo e elegibilidade como revisor na própria organização. |
| `0075_verify_infra_access.sql` | Conferência de acesso, redes e escala. |
| `0076_infra_work_checklist.sql` | [Obras e anexos no parque](MAPA.md#obras-no-parque), aceite por etapa, responsável vinculado ou nominal e validação do acesso privado. |

O instalador precisa conseguir criar e proteger o próprio esquema e ler as dependências do portal. O cliente autenticado recebe somente `infra_context(uuid)`, `infra_read(uuid,text,jsonb)` e `infra_command(uuid,text,uuid,jsonb)`. O canal público usa o papel anônimo em `infra_public(text,text,uuid,jsonb)`. Nenhum deles tem acesso direto às relações ou funções privadas. O portal não deve expor `infra` como esquema de API. Um usuário do Comercial com apenas `map.view` não tem acesso operacional.

### Implantação autorizada

O [roteiro administrativo de conferência](CONFERENCIA.sql) contém apenas consultas de leitura. Rode o primeiro bloco para comparar as entradas já aplicadas e, depois da implantação, confira também as permissões, a planta e a cobertura dos pontos. Execute os blocos separadamente. Uma entrada ausente antes da implantação indica uma versão pendente. Não insira, edite ou remova linhas do journal.

1. Confirmar projeto, organização, revisão, janela e ponto de restauração no ambiente liberado. Comparar o último hash e instante do registro de migrações com o journal antes de instalar. Se já houver qualquer versão da operação, conferir objetos e registros efetivos. Uma divergência exige conciliação antes de continuar.
2. Pelo fluxo oficial Drizzle do projeto no Lovable, aplicar uma vez as entradas pendentes do journal. Não reaplicar os mesmos arquivos no editor SQL nem alterar registros do instalador. Conferir que a verificação 0070 passou, que cada hash pendente consta uma única vez na ordem correta e que cessaram os erros do gateway.
3. A 0061 associa 2028 apenas ao parque configurado que esteja presente e ativo. Não cria organização, conta ou comissão. Confirmar a referência e o contexto com `infra_context`. Em parque ausente, interromper a ativação e validar a origem com a equipe responsável.
4. Instalar a [planta privada](#importação-privada-da-planta) e conferir o resultado. Conferir permissões com usuários autorizados de teste e um acesso negado. Abrir painel, mapa, equipe institucional e operação em sessões independentes. Registrar uma demanda de homologação no contexto de teste, reler o mesmo protocolo e conferir indicadores e arquivo. Em ambientes com dados reais, manter os testes sintéticos isolados.
5. A entrada pública nasce fechada. Abertura, emissão de modelos e canais de resposta dependem de validação pelos responsáveis. A aplicação de DDL não publica o frontend, não envia avisos e não homologa modelos.

### Importação privada da planta

O repositório é público. O PDF de origem, o registro preciso e o pacote derivado permanecem fora dele. A migração 0065 instala as tabelas, a validação e a função privada. A 0070 aceita uma instalação vazia e interrompe a atualização se encontrar dados divergentes, parciais ou ausentes após registro.

1. Gere o pacote com o [original e as ferramentas de extração](MAPA.md#reprodução). A impressão SHA-256 do arquivo de dados desta revisão é `6ae987864c36859bfa2bb6a8d5dd238ea9a03ab8f79e98dc948298817054e3ce`. A verificação é feita sobre os bytes UTF-8, sem reformatar JSON ou acrescentar quebra de linha.
2. Depois das migrações, use a conexão de administração autorizada do ambiente e vincule o texto de `park-vectors.json` como parâmetro de `select infra.install_plan_2026_4($1::text)`. A aplicação, anônimos e usuários autenticados não possuem acesso à rotina. A transação só aceita a referência 2026.4 do parque previsto, no sistema de coordenadas local. Adquire bloqueio no contexto da edição, confere a origem, recalcula as duas impressões digitais das linhas tipadas e registra a importação na auditoria. Uma repetição válida responde `preserved` sem escrever novamente.
3. Confira `select infra.plan_2026_4_ready()` na mesma conexão. O resultado esperado é verdadeiro. A versão conferida tem 1.174 elementos e 603 segmentos. Antes da carga, a aplicação informa a indisponibilidade da rede e preserva a navegação na base do parque. Em falha da carga, confira a origem e a revisão antes de repetir. Uma divergência nunca autoriza substituir o catálogo instalado.

### Interrupção e retorno

- Em falha durante a instalação, interromper a liberação e revisar o erro, o journal e os objetos presentes. No ensaio com o driver Drizzle, a falha final abortou a transação de migrações pendentes inteira. Se o instalador autorizado tiver confirmado etapas anteriores individualmente, conservar essas etapas e retomar apenas as pendentes após corrigir a causa. Nunca mascarar falhas gravando no catálogo do Drizzle à mão.
- Em falha depois de registrar trabalho, pausar a distribuição de tráfego ao módulo. A equipe proprietária do banco deve identificar o contexto exato, obter o bloqueio da linha em transação curta e preservar a configuração anterior de `enabled` e `intake`. Marcar ambos falsos, incrementar `revision`, registrar autor e hora e acrescentar evento `suspend_context` com UUID da intervenção, contexto e justificativa em `infra.audit_events`. Confirmar a transação e o bloqueio de leitura, comandos, links de retorno e novas solicitações. Outras edições continuam separadas.
- Restaurar a versão anterior da aplicação se preciso. Preservar tabelas, sequências, arquivos, trilhas de auditoria e o registro do instalador. Corrigir por nova migração quando uma versão já tiver sido aplicada. Para recuperar dados danificados, usar cópia restaurada em ambiente separado e reconciliar as diferenças aprovadas. Restaurar todo o portal sobre registros posteriores pode perder atendimentos ou afetar outras comissões.
- Para retomar, verificar novamente o catálogo, a edição, o operador, os contadores, os anexos e o gatilho da falha. Pelo procedimento autorizado, bloquear o contexto e restaurar apenas as opções aprovadas, conferindo a revisão e se outra edição já recebe pedidos. Registrar `resume_context` com o autor. Um ingresso que já estava fechado deve continuar fechado. Abrir nova sessão e conferir o protocolo, a obra e o relatório. Reenviar operações incertas somente com a chave e o conteúdo originais.

## Ensaio D06 local

Pré-requisitos usados em homologação local incluem Node 24, as dependências do projeto pelo `bun.lock` e PostgreSQL 17.6 com diretório de socket privado. O roteiro abaixo pressupõe os binários do PostgreSQL no PATH e cria um cluster descartável próprio. Nenhuma variável de banco remoto é necessária. O programa rejeita socket com permissões amplas e cria uma nova base aleatória por cenário.

```sh
umask 077
ROOT_INFRA_TEST="$(mktemp -d)"
export INFRA_TEST_SOCKET="$ROOT_INFRA_TEST/socket"
mkdir -m 700 "$INFRA_TEST_SOCKET"
initdb -D "$ROOT_INFRA_TEST/data" -U postgres -A trust --encoding=UTF8 --locale=C
pg_ctl -D "$ROOT_INFRA_TEST/data" -l "$ROOT_INFRA_TEST/postgresql.log" \
  -o "-c listen_addresses='' -p 55531 -k '$INFRA_TEST_SOCKET'" -w start
export T="$ROOT_INFRA_TEST"
# Antes de continuar, gere o pacote privado conforme MAPA.md, seção Reprodução.
node scripts/infraestrutura/upgrade.mjs
node scripts/infraestrutura/documents-permissions.mjs
node scripts/infraestrutura/access-review.mjs
pg_ctl -D "$ROOT_INFRA_TEST/data" -m fast -w stop
```

O usuário do sistema que executa `initdb` precisa ser local e sem privilégios de administrador do sistema. A autenticação trust é exclusiva do cluster descartável, sem TCP, com o socket protegido. O teste não remove as bases ao final. O nome aleatório de cada banco consta no terminal para inspeção. Não usar o cluster do portal para este ensaio.

| Ensaio | Resultado observado em PostgreSQL 17.6 |
| --- | --- |
| Instalação do domínio sem tabelas anteriores | Transação integral revertida após 0070. Nenhum esquema ou gateway da Infraestrutura ficou instalado. Nova instalação aprovada e entrada pública fechada. |
| Driver Drizzle com postgres-js | A presença deliberada de uma quinta função pública interrompeu a verificação final. A transação deixou zero entradas aplicadas. Corrigida a colisão, duas chamadas sucessivas registraram uma única vez cada um dos dez hashes esperados. |
| Catálogo em transação somente leitura | 113 tabelas protegidas com RLS e chave primária, 255 referências compostas, 182 funções privadas e quatro RPCs. Onze divergências provocadas em transações isoladas foram recusadas. O teste revalidou o catálogo após as reversões. Os números são evidência desta execução, sem cotas de elementos do parque. |
| Catálogo de redes | A instalação nova aceita o catálogo ausente antes da primeira importação. A repetição concorrente produziu um registro de origem e 1.174 elementos com 603 segmentos. O pacote incorreto e as chamadas por usuários do aplicativo foram rejeitados. |
| [Contratos anteriores](../../scripts/infraestrutura/upgrade-contracts.mjs) | 116 campos públicos lidos pela Infraestrutura e 17 campos adicionais internos da view foram comparados com 19 migrações de origem e os tipos gerados do Supabase. A cópia usa a enumeração de papéis, a escala numérica, a função de expiração de sessão e a view de Gastronomia das migrações originais. |
| Atualização com histórico em andamento | A versão parcial até 0063 recebeu um atendimento com contato, evento, fila de retorno, foto e auditoria e uma obra com trecho de pintura. Cada uma das seis etapas de 0064 até 0069 foi interrompida em transação de teste antes de ser repetida e confirmada. As 45 tabelas anteriores conservaram seus dados. |
| E01 na projeção de origem | 55 pontos sintéticos em uma estrutura foram conciliados por ID. Cessão e venda resolveram os responsáveis corretos. Divergência de operador ficou pendente. Valores, origem de preço e beneficiário permaneceram ausentes das respostas. |
| Retorno seguro após receber chamados | A suspensão impediu acesso interno e público. A retomada preservou dados de 111 tabelas, acrescentou os dois eventos esperados à auditoria e avançou a revisão do contexto. Outra conexão leu os mesmos registros e arquivo. A mesma chave de operação não criou um novo atendimento. |
| Isolamento | Antes e depois, os resumos ordenados de 22 tabelas externas da base simples e de 24 tabelas da base ampliada permaneceram iguais. O programa de permissões examinou o catálogo, a leitura direta, papéis operacionais, TV, painel, histórico e relatório, inclusive os dados retornados pela RPC. |

O [ensaio de atualização](../../scripts/infraestrutura/upgrade.mjs) roda no PostgreSQL real com dados artificiais. Ele testa a instalação do novo domínio sobre o contrato necessário do portal e uma atualização com dados. Não recria todos os serviços do Supabase, não executa migrações antigas que modificam outros módulos e não comprova por si só a regressão visual das comissões. A execução local do driver compara o journal e a ordem de aplicação quando as dez entradas estão disponíveis. Uma saída com `PREVIEW` identifica um ensaio prévio dos arquivos SQL em memória, sem validação do journal definitivo. A evidência de aplicação remota e de publicação deve ser obtida separadamente no ambiente correspondente.


## Revisão dos acessos e dos destinatários

O [teste de acesso](../../scripts/infraestrutura/access-review.mjs) foi executado em PostgreSQL 17.6 com duas organizações e sessões públicas e internas separadas. Após as correções, cinco repetições em bases novas passaram e confirmaram a igualdade dos dados de 22 tabelas externas. Os testes alteram temporariamente referências sintéticas para simular a transferência ou o arquivamento do projeto e a mudança de ocupante. Restauram essas referências antes da comparação final. Nenhum contato real recebeu mensagem.

| Caso | Controle verificado no servidor | Resultado local |
| --- | --- | --- |
| N04 e F08 | As leituras internas, o formulário, a troca de segredo e as sessões ativas respeitam a organização do parque e seu arquivamento. Fechar somente a entrada de pedidos conserva o acompanhamento. Desativar a edição suspende os dois fluxos. A projeção do parque exclui os campos comerciais inseridos no ensaio. | Aprovado |
| N04 e F09 | Na repetição da chave, o banco confere a camada gravada, a dispensa de medição, o turno da visita e a permissão de furar a fila. Uma mudança de operador impede iniciar ou concluir o serviço. A visita ainda permite registrar impedimento interno. | Aprovado |
| F01 e F02 | O formulário e a ligação para um ponto confirmado mantêm o mesmo pedido. Uma repetição anônima recebe apenas seu comprovante de triagem. O limite por contato preserva a entrada dos outros solicitantes e o trabalho da central. | Aprovado |
| F01 e F08 | O teste une um chamado mais antigo ao destino confirmado. A ficha retorna um único principal e a fila de mensagens usa esse mesmo contato. O acesso anterior da origem mostra somente seu protocolo e a orientação de conciliação. Uma verificação explícita troca o destinatário, revoga os links anteriores e preserva a data, origem e contagem dos registros. As mensagens anteriores de ambos os contatos não podem ser compartilhadas como novas respostas. | Aprovado |
| F03 a F07 e F09 | Dois despachos geram uma atribuição. O retorno duplicado resulta na ordem B, C, A. Bloqueio interno preserva prioridade. A conclusão simultânea com a mesma chave deixa duas visitas e uma execução. A chave com outro conteúdo entra em conflito. Os tempos de F06 constam no [teste dos extratos](../../scripts/infraestrutura/report-lines.mjs). | Aprovado |
| F08 | Duas verificações simultâneas deixam um principal e um convite válido. Um segredo revogado ou vencido não recupera recibos antigos. Uma sessão expirada não pode ser confirmada por uma repetição da troca. | Aprovado |
| D03 | Um anexo enviado por uma pessoa não pode ser confirmado por outra. A consulta pública não inclui a imagem. A soma de envios simultâneos respeita o limite de seis arquivos por convite. Os testes de [arquivos internos](../../scripts/infraestrutura/documents-files.mjs) verificam a leitura por atribuição e a revogação. | Aprovado |

As verificações acima cobrem as transações e os dados retornados pelos quatro gateways. O ensaio de comunicação usa retorno manual registrado apenas no ambiente isolado. A entrega por um provedor real, o carregamento no aparelho e a aplicação no banco do projeto exigem evidências independentes.


### Conferência de acesso por cargo

Execute `node scripts/infraestrutura/acceptance.mjs banco admin-rights` e `node scripts/infraestrutura/acceptance.mjs navegacao admin-browser` no ambiente de [ensaios](ENSAIOS.md). A primeira verificação atualiza uma base em 0073 com uma concessão já cadastrada. A segunda usa conta sem vínculo institucional nem concessão de tarefa. O último bloco de CONFERENCIA.sql deve indicar zero administradores com permissões faltantes e zero contas não administrativas com permissão de concessão.

Se for necessário retirar o acesso herdado, publique uma migração de compensação que restaure apenas as definições de `infra.rights` da 0061 e `infra.reviewer_list` da 0066 com `create or replace`, mantendo as permissões privadas. Confira a lista de revisores antes de uma nova aprovação. Preserve eventos, versões, matrizes, arquivos e registros do journal.

## Obras e evidências por etapa

Aplique a 0076 pelo journal do projeto antes de liberar o novo formulário. A versão preserva as obras antigas com seus responsáveis, critérios de medição, vínculos e arquivos. Somente os cadastros com o método `checklist` avançam por contagem. O último aceite e a conclusão são gravados na mesma transação. A chave composta do arquivo impede misturar edição, obra e etapa.

Confira as assinaturas e o bloco de consistência em [CONFERENCIA.sql](CONFERENCIA.sql). Em caso de divergência, preserve os arquivos, as autorias e as medições já registradas. Uma correção posterior deve considerar as obras com responsável nominal e o novo método ao restaurar a aplicação.
