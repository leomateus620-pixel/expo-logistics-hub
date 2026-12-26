# Infraestrutura e Segurança do Trabalho · Fenasoja

A entrada interna é `/comissoes/infraestrutura`. O painel abre na edição de operação e mantém a escolha explícita na URL. A comissão conserva os dois identificadores institucionais. O menu lateral concentra a edição, a última sincronização e os dois atalhos pessoais. A rota de Equipe continua no cadastro institucional.

[Relatório de entrega](ENTREGA.md) · [Guia de turno](GUIA.md) · [Evidências](EVIDENCIAS.md) · [Matriz de aceite](MATRIZ.md) · [Reprodução](ENSAIOS.md) · [Implantação e retorno](MIGRACOES.md) · [Linha de base](BASE.md)

## Dois percursos para conferir a entrega

1. **Ligação de energia.** Abra o pedido no formulário, repita por telefone para a mesma entrada e valide as origens na ficha. Faça um despacho, registre a visita impedida com foto e orientação, confirme o acesso livre pelo link privado e conclua na nova visita. O painel conta o protocolo uma vez. O extrato separa as duas visitas e a espera. O ponto no parque dá acesso às entradas, ao histórico e à declaração autorizada.
2. **Pintura.** Na ficha da frente, compare trechos, execução, saldo e fotos. Confira as compras, os itens recolhidos e as propostas. Prepare a cotação com os trechos necessários. Crie a próxima ocorrência pelo saldo revisado, sem transferir o desembolso da edição anterior. Os saldos e o realizado continuam rastreáveis ao lançamento de origem.

## Rotas, fontes e acesso

Os caminhos abaixo são relativos à [rota da comissão](../../src/features/infraestrutura/InfrastructurePage.tsx). A [API](../../src/features/infraestrutura/api.ts) usa `infra_context` para resolver a operação autorizada, `infra_read` para ler as projeções indicadas e `infra_command` para efetivar alterações no PostgreSQL. As [funções expostas](../../drizzle/migrations/0069_infra_gateway.sql) têm caminho de busca fixo e precisam dos direitos do proprietário para trabalhar nas relações privadas e obter somente os campos permitidos das origens. O cliente não escolhe uma tabela ou uma instrução SQL.

| Caminho | Consulta principal | Origem e limite |
| --- | --- | --- |
| [dashboard](../../src/features/infraestrutura/Dashboard.tsx) | summary, teams, requests, settings | Fila, equipes, obras, pendências e saldos da edição. Valores dependem de custos. A configuração depende da responsabilidade. |
| [dashboard/tv](../../src/features/infraestrutura/TV.tsx) | tv | Fila e panorama autenticados. A projeção específica omite contatos, custos, anexos e observações. |
| [mapa-da-infraestrutura](../../src/features/infraestrutura/map/Park.tsx) | park, base_revision, layers, atlas, lot_search, reference | Leitura física do projeto. Geometrias versionadas, traçado A0 e intervenções pertencem à comissão. Não consulta o carrinho nem exige acesso comercial. |
| [demandas](../../src/features/infraestrutura/Dispatch.tsx) e `demandas/:id` | requests, request, message | Protocolo, passagens de fila, tentativas, contato separado e retorno. A equipe atua conforme a atribuição e o turno. |
| [equipes](../../src/features/infraestrutura/Teams.tsx) | people, teams | Referências autorizadas de integrantes, escalas e situação. A gestão de voluntários continua em `equipe`. |
| [obras](../../src/features/infraestrutura/works/Works.tsx) e `obras/:id` | works, work, work_origin, costs, briefs | Frente, marcos, trechos, fotos e orçamento versionado. Uma conversão referencia a demanda de origem. |
| [avanco-fisico](../../src/features/infraestrutura/works/Progress.tsx) | works, work | Mesmas medições e etapas da carteira de obras. |
| [materiais](../../src/features/infraestrutura/stock/Materials.tsx) e `materiais/emprestimos/:id` | stock, depots, assets, movements, loan, collection, forecast | Movimentos, reservas e custódia. Contagens e baixas excepcionais exigem autorização própria. |
| [fornecedores](../../src/features/infraestrutura/works/Suppliers.tsx) | suppliers, quotes, orders | Empresas da comissão e comparações por frente. Escolher uma proposta não efetiva uma contratação. |
| [energia](../../src/features/infraestrutura/network/Energy.tsx) e `energia/declaracoes/:id` | food, point, energy, declaration, meters, networks | Identificação física do parque e do operador autorizado. Cargas, entradas e vínculos de patrimônio próprios. A apuração gastronômica permanece na origem. |
| [hidraulica](../../src/features/infraestrutura/network/Water.tsx) | water, networks, notices | Fonte A0, cadastros técnicos, ensaios, licenças e análise por referência de lote. |
| [seguranca-do-trabalho](../../src/features/infraestrutura/documents/Safety.tsx) | safety, providers, templates | Critérios por escopo e data. Somente revisores habilitados acessam documentos pessoais. |
| [oficios](../../src/features/infraestrutura/documents/Letters.tsx) e `oficios/:id` | letters, letter, templates | Minutas, numeração manual, cópia assinada, emissão e envio em eventos distintos. |
| [anexos](../../src/features/infraestrutura/Gallery.tsx) | files, file | Evidências privadas conferidas no servidor por origem, versão e permissão a cada leitura. |
| [relatorios](../../src/features/infraestrutura/reports/Reports.tsx) | report, report_lines, metrics, history | Período, coorte, data de corte e unidades identificadas. Exportações revalidam o acesso. |

As rotas externas `/infra/solicitar`, `/infra/acompanhar`, `/infra/declarar-carga` e `/infra/documento` chamam somente o canal público `infra_public` para dados do módulo. O formulário geral fica fechado na instalação. Um endereço particular usa segredo aleatório no fragmento, que é removido da barra e conferido em troca de sessão restrita. O servidor mantém representações de verificação. O protocolo sozinho não autoriza consulta.

## Concessões e operação

A conta precisa de vínculo ativo na organização e acesso efetivo ao módulo. A [regra de acesso](../../drizzle/migrations/0074_infra_admin_rights.sql) reconhece os dois identificadores da comissão. O administrador da organização tem todas as permissões da Infraestrutura enquanto o cargo estiver ativo. Isso inclui estoque, custos desta comissão, edição técnica, Segurança do Trabalho, ofícios, modelos, auditoria e gestão de permissões. O acesso não altera o Financeiro Gerencial ou a composição de Equipes de campo. Pareceres continuam vinculados ao revisor indicado na matriz e a emissão de ofícios exige assinatura válida.

As permissões da edição são para as demais contas elegíveis. Gestores e lideranças da comissão têm coordenação e central. Acesso ao Portal ou ao Comercial por si só não concede os direitos de administrador da Infraestrutura. Os direitos derivados do cargo cessam quando a pessoa perde o cargo. Concessões específicas anteriores continuam com o seu próprio histórico.

O identificador da operação é reutilizado em tentativas seguras. A resposta anterior só volta se o comando e o conteúdo coincidirem e a autorização continuar válida. O conteúdo de consultas internas fica fora da persistência local do portal. Os arquivos são guardados em área privada no próprio PostgreSQL, com limite de 4 MiB por original. A interface cria endereços temporários locais para os bytes autorizados. Um novo envio limpa temporários não confirmados com mais de 24 horas naquele contexto. Arquivos confirmados ficam preservados para a auditoria.

## Dependências de liberação

| Insumo | Onde preparar | O que conferir antes do uso oficial |
| --- | --- | --- |
| Gerencial e registros de 2026 | Relatórios → Importar histórico | Conferir origem, unidade, granularidade, total e conciliação por cobertura antes de confirmar o lote. |
| Planta original da Infraestrutura | [Importação privada no banco](MIGRACOES.md#importação-privada-da-planta) | Conferir a revisão e as assinaturas de origem. O repositório contém o código de registro e de validação. Os vetores da A0 ficam no banco autorizado. |
| Levantamento e identificação de equipamentos | Água e hidrantes → Interferências, Energia → Rede elétrica | Revisar escala, precisão, ocupação, suportes e recorte por lote. O posicionamento gráfico não comprova localização de campo. |
| Nomes e contagem de depósitos | Materiais → Estoque | Cadastrar endereços, conferir contagem, aprovar diferenças e verificar saldos por unidade. |
| Texto do termo, declaração, aviso e ofício | Modelos na área correspondente | Conferir a versão, a assinatura recebida quando exigida e o escopo de numeração. Manter a indicação de minuta até homologar. |
| Matriz de Segurança do Trabalho | Segurança do Trabalho → Matrizes | A equipe responsável valida exigências, efeito e vigência, testa um caso pendente e publica. Sem critérios definidos não há aptidão automática. |
| Canal de emergência e WhatsApp | Painel → Configurar edição e acesso, Demandas → Contatos e retornos | Conferir orientação, liberar o formulário quando autorizado e testar com destinatário controlado. O envio atual é manual. Integração automática exige provedor autorizado e comprovação de retorno. |

## Referência por área

- [Experiência e interações](EXPERIENCIA.md) e [desempenho](DESEMPENHO.md)
- [Planta A0, cadastro técnico, posição e paridade](MAPA.md)
- [Estoque e custódia](ESTOQUE.md) e [fornecedores e cotação](FORNECEDORES.md)
- [Segurança do Trabalho](SEGURANCA.md), [ofícios](OFICIOS.md) e [contratos documentais](CONTRATO-DOCUMENTAL.md)
- [Histórico](IMPORTACAO.md) e [extratos de conferência](EXTRATOS.md)
