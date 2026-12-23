# Contrato de documentos e segurança

Os parâmetros abaixo usam os mesmos comandos e consultas das demais áreas de Infraestrutura. `id` é UUID, `version` é inteiro e `confirmed` exige revisão humana. Páginas possuem `{rows,total}` com busca, limite e deslocamento. Todos os vínculos precisam pertencer à edição da obra. O servidor valida papel, autoria, escopo, estado e versão. A edição não fornece nenhum modelo, regra ou número como oficial automaticamente.

## Modelos

- `templates` com filtro opcional `kind` devolve a lista de versões com id, kind, title, body, version, approved_at, created_at e approved_by. A concessão templates permite criar e confirmar. Os demais responsáveis recebem somente versões homologadas dos tipos que utilizam. Os tipos são load, loan, letter, risk e preventive.
- Comando `template` recebe kind, title, body e cria a próxima versão imutável em infra.templates. `approve_template` recebe id, version, confirmed e o motivo em reason. A homologação tem autor e horário do banco.
- O modelo de ofício suporta variáveis delimitadas por duas chaves, como {{orgao}}, {{assunto}}, {{local}}, {{prazo}}, {{solicitacao}}, {{cidade}}, {{data}}, {{numero}}, {{destinatario}}, {{texto}}, {{signatario}}. Conferir na prévia e guardar a versão efetiva. A assinatura é um arquivo recebido pelo canal autorizado.

## Segurança do Trabalho

| Entrada | Dados | Verificação |
| --- | --- | --- |
| matrix | title, discipline_id, valid_from, valid_until?, lines[] com label, mandatory, effect (block ou inform), lead_days, reviewer, supplier_id?, work_id?, sector?, person_ref? | Revisor deve ser da organização e habilitado. Nova versão por disciplina, preservando a anterior. O cadastro de disciplinas passa por discipline com label. |
| publish_matrix | id, version, confirmed, reason | Apenas safety, sem substituir o histórico. Não desativar antes da vigência da nova versão. |
| provider | supplier_id, source, external_id?, source_version?, verified | Vínculo de prestador por office ou safety, sem criar conta. Identificação e contatos de empresa ficam em suppliers. |
| invite_submission | work_id, supplier_id, requirement_id, fingerprint, confirmed | Gera convite restrito para /infra/documento. Nova solicitação invalida a anterior ainda aberta. Retorna id e expires_at. |
| submission | work_id, supplier_id, requirement_id, submitted_by, valid_from, valid_until, file_id | Inclusão interna de PDF ou foto com kind=safety por file ainda provisório ou já confirmado para esse vínculo. Versões novas conservam o anterior. |
| review | id da submissão, version, state (approved, correction, rejected), opinion, confirmed | Parecer por versão atual, com autorização e justificativa. Revisão não é liberação técnica. |
| inspection | work_id, request_id?, file_id?, finding, action, owner_id, due | Arquivo kind=safety. A pessoa responsável vem da Equipe. |
| close_inspection | id, result, confirmed | Registrar a conferência da providência. |

A consulta `safety` aceita work_id?, supplier_id?, state?, date? e paginação. Devolve `{total,rows,sets,reviewers,inspections}`. Cada linha tem work_id, work, sector, due, supplier_id, supplier, status, blocking, warning e requirements[]. Cada requisito inclui id, label, mandatory, effect, lead_days, status, warning, blocking, reviewer, person_ref?, submissions[] com id, version, file_id, valid_from, valid_until, submitted_by, at, state?, opinion?, reviewer_name?. Estados de conferência incluem undefined, no_provider, missing, review, expired, future, correction, rejected, approved. Em nível de frente usar os estados de mobilização já definidos (undefined, blocked, pending, expiring, reviewed), sem transformar revisão em autorização. Sets contém os campos de requirement_sets e lines[] com os campos de requirements. Reviewers é uma lista de {id,label} autorizados. Inspections devolve os campos de infra.inspections com work e owner. A consulta `providers` paginada devolve os campos de infra.provider_refs e supplier.

O fluxo externo usa infra_public com exchange, submission_form, public_file e submit_document, na mesma sessão restrita. submission_form devolve somente edition, supplier, work, requirement e submitted (boolean). submit_document recebe file_id, submitted_by, valid_from, valid_until, confirmed e retorna id, version e receipt. O arquivo enviado pelo convite é confirmado com a submissão. A abertura da página é leitura. Convite incorreto ou revogado nunca revela outras empresas.

## Ofícios

- `letter` cria minuta ou revisão. Campos agency, department?, recipient, city, date, subject, request, place, deadline?, body, signatory, template_id?, work_id?, request_id?, location_id?, attachments? (lista de UUIDs de arquivos kind letter). Edição da minuta ou retificação recebe também id, version e reason. Manter as revisões, o número já utilizado, anexos e o arquivo original. Prévia sem modelo tem a marca MINUTA.
- `letter_number` recebe id, version, number como texto, confirmed. Confere numbering_scope no cadastro ativo e unicidade no escopo confirmado, preserva zeros e série e impede alteração concorrente.
- `letter_state` recebe id, version, state, reason?, file_id?, protocol?, manual?, confirmed. Percurso draft, review, numbering, signature (ao numerar), signed (file_id obrigatório de arquivo PDF retornado), issued (por comando próprio), sent (protocolo ou referência manual explícita), answered, closed ou cancelled. Não obter assinatura pelo botão. A versão emitida não deve ser editada in loco.
- `issue_letter` recebe id, version, confirmed. Exige issue, número, modelo vigente homologado e cópia assinada, preserva versão e registra emissão. A entrega ocorre em evento próprio.
- `letters` recebe state?, q?, sector?, from?, to?, offset?, limit? e retorna {total,rows,counts,numbering_scope}. A linha tem os campos da minuta, id, version, number, state, overdue e updated_at. `letter` por id acrescenta template, signed_file_id, issued_at, attachments[], history[] com at, state, author, reason, protocol, manual e file_id e versions[] com os campos de cada revisão. Arquivos privados por leitura autorizada file. A edição é independente da Agenda.

O servidor realiza os comandos em transação única. A área de ofícios e a de Segurança permanecem com concessões distintas, inclusive no download e na exportação.

## Regras efetivas da migração 0066

### Escopo e vigência

- `safety` é a única concessão de acesso às matrizes, aos documentos restritos, às inspeções e aos pareceres. O parecer exige também ser a pessoa habilitada indicada na linha publicada. `office` e `safety` podem manter a referência local de prestador. A atualização de `provider` exige id, version e o mesmo supplier_id, com histórico em `infra.provider_history`.
- `safety` aceita também discipline_id, sector, sets_offset e inspections_offset. O limite por página de empresas é 100. O servidor retorna até 100 matrizes e 100 inspeções a partir dos respectivos deslocamentos. requirements inclui invite_id e expires_at enquanto houver convite pendente. A consulta de requisito é por data. A última versão publicada com início de vigência até essa data prevalece. Uma versão futura preserva o efeito atual. Uma versão vencida não reativa uma matriz já substituída.
- O estado `undefined` significa critérios a definir. Sem matriz ativa, não há parecer ou autorização técnica automática. `blocked` decorre apenas de exigência publicada com efeito impeditivo. A transação de início da obra reavalia a situação. O prazo de aviso usa o término da obra e a antecedência da linha. A validade do documento inclui o último dia informado.
- Para analisar uma vigência futura, envie `date` em `invite_submission`, `submission` ou `review`. Sem essa data, o banco considera o dia da operação ou, em uma exigência que começa depois, a data planejada de início da obra. Substituir um documento cria nova versão, mesmo se a anterior tiver parecer aprovado. É possível conferir a diferença e acessar ambas por ID. A nova versão aguarda parecer próprio.

### Convite e arquivo

`fingerprint` é o SHA-256 hexadecimal do segredo aleatório gerado pelo cliente. A troca pela sessão curta segue o mesmo fluxo público dos demais convites. O formulário contém apenas edição, empresa, obra, nome da exigência e indicação de envio. Nenhum dado de pessoa ou registro anterior acompanha o link. Nova solicitação revoga o convite pendente. Para revogar sem substituir, use `invite_submission` com id do convite, revoke, confirmed e reason. O envio público recebe `file_id` de `public_file`, valida o vínculo do convite e confirma o arquivo junto com a submissão. O comprovante identifica o recebimento pelo sistema. A chave de operação continua válida em outra sessão do mesmo convite enquanto a autorização permanecer vigente.

O caminho interno aceita `file` provisório de autoria do usuário com kind safety ou arquivo confirmado via `file_commit` para o mesmo work_id e supplier_id. A foto de inspeção deve ser imagem do mesmo work_id e, quando houver, do mesmo request_id. O formulário de ofício aceita em `attachments` IDs provisórios de arquivos kind letter e IDs já confirmados no próprio letter_id. Os detalhes devolvem cada anexo com id, caption e mime. O PDF retornado para assinatura deve ter sido confirmado por `file_commit` com letter_id da revisão em uso, após sua criação. É necessária uma nova via assinada para retificar. A revisão arquivada mantém número, modelo, arquivos, momento de emissão e checksum.

Os temporários vencem após 24 horas. O envio seguinte no mesmo contexto remove bytes e vínculos temporários vencidos. Os registros confirmados não têm exclusão automática. `file` como consulta interna entrega os bytes privados mediante autorização atual, sem URL pública. A listagem exige a mesma autorização para metadados, histórico, comentários e miniaturas. `file_commit` com previous_id herda os vínculos de origem, sem desvincular a versão anterior. A área de Segurança e os ofícios usam revisão própria. Rascunhos privados exigem o mesmo autor e a manutenção das concessões vigentes no salvamento.

### Ofícios e modelos

`version` muda a cada comando e controla a concorrência. `revision` muda somente ao gravar o conteúdo da minuta. A revisão exige motivo. O escopo informado em configurações é por organização e série. O número digitado mantém zeros, sufixos e grafia. A conferência de duplicidade ignora espaços e maiúsculas no número e alcança as edições da mesma organização com série comum. Omissão de attachments preserva os anexos da minuta anterior. Uma lista vazia remove os anexos apenas da nova revisão. A anterior permanece disponível.

Em uma retificação já numerada, após a revisão é possível ir a signature sem trocar o número. O registro de envio exige prova, protocolo ou identificação manual com motivo. Uma resposta requer arquivo, protocolo ou relato. O comando de emissão exige `issue`. `office` conduz revisão, vínculo de PDF recebido, protocolo e demais estados. `templates` cria e homologa modelos. As versões de minuta, modelo e assinatura são distintas. Não há assinatura eletrônica gerada automaticamente nem envio a canal externo nesses comandos.

## Evidências reproduzíveis

Os testes usam PostgreSQL 17.6 local e descartável com duas organizações e papéis separados. Executar `node scripts/infraestrutura/<programa>.mjs` com o socket privado definido em `INFRA_TEST_SOCKET`. As RPCs rodam com os papéis authenticated e anon e sessão de ensaio. Não há documento oficial ou destinatário real. Cada programa compara o estado de 22 relações externas antes e depois da operação.

| Caso | Programa | Resultado conferido em banco |
| --- | --- | --- |
| D01 | documents-safety | Critérios indefinidos, matriz em rascunho, bloqueio de início, vencimento, correção, cinco versões, parecer concorrente único, substituição futura, término de vigência e inspeção com foto restrita. |
| D01 | documents-safety | Convite individual, revogação, nova sessão, resposta idempotente, rejeição de arquivo alheio e acesso negado sem concessão. |
| D02 | documents-letters | Número com zeros e sufixo, corrida na mesma série, repetição em outra edição, emissão sem assinatura recusada, evento manual separado da emissão, resposta, encerramento e retificação com histórico inalterado. |
| N04 e D05 | documents-permissions | Negativas de leitura direta, sessão expirada e segunda organização. Painel e relatório restringiram custos, dados pessoais e indicadores por perfil. A projeção da TV foi confrontada com uma lista explícita de campos permitidos. |
| D03 | documents-files | O responsável por custos viu a foto de obra sem vínculos adicionais de demanda ou fornecedor. Envio e comentários ficaram bloqueados nesse perfil. A retirada da concessão bloqueou o acesso ao arquivo. |
| D03 e F09 | documents-files | Tentativa fora da escala após reatribuição, foto única de visita, dados privados ausentes do acompanhamento, versões concorrentes, recusa por origem trocada, revogação antes do reenvio, controle do rascunho e limpeza do temporário. |

Esses exercícios conferem as transações do servidor. O registro de PDF de teste exercita a validação do arquivo e da revisão sem atestar autenticidade de assinatura externa.
