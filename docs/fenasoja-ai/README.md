# Fenasoja AI

A Fenasoja AI funciona exclusivamente por texto, inclusive na recepção diária. A assistente abre no Portal depois da Alvorada e das boas-vindas da presidência. A cápsula acompanha as áreas autenticadas. Quem só tem sessão pode pedir orientação e história da feira. A consulta fica na tela atual. Uma solicitação explícita de abertura passa novamente pelo servidor.

- [Recepção diária e testes](DAILY.md) · [Fontes e permissões](DAILY-SOURCES.md) · [Banco e reversão](DAILY-DB.md) · [Movimento](MOVIMENTO.md)
- [Matriz de operações e recusas](MATRIZ.md) e [inventário gerado das 33 unidades e dos 11 módulos registrados](UNIDADES.md)
- [Ensaios, métricas e limites de validação](QA.md)
- [Desenho e referências](REFERENCIAS.md)
- [Variáveis de exemplo, sem chaves](servidor.env.example)

## Como conferir o fluxo

Com uma conta de teste vinculada, pergunte “O que eu tenho hoje?” e “E amanhã?”. A linha do tempo mantém o horário de São Paulo. Se houver referência inequívoca ao local, escreva “Marca uma reunião amanhã das três às quatro da tarde ali mesmo”. Complete o título e corrija “começa às três e meia”. A assistente pergunta sobre a duração. Revise responsáveis, comissão, data, hora, alertas e efeitos. “Pode criar” vale apenas para a ficha em revisão. A resposta de sucesso permite abrir o identificador confirmado pela Agenda. O laboratório descartável reproduz esse caminho sem comunicação com pessoas reais.

“Quanto já vendemos?” consulta a visão interna, a presidência concedida ou recebe recusa. A resposta indica seu recorte. Uma venda não representa entrada de caixa. Valores autorizados aparecem apenas no cartão.

### Semana e inventário comercial

- “Quais são os eventos na próxima semana?” abre a semana de segunda a domingo no fuso operacional. A consulta exige acesso à Agenda Fenasoja e usa o JWT do usuário, a organização e a política de leitura de cada evento. “Meus eventos” mantém a projeção pessoal. Um pedido para uma unidade usa o vínculo com ela.
- A semana considera eventos que atravessam dias, com fim exclusivo. Não conta cancelados e adiados. A projeção geral verifica a contagem completa e omite descrições, participantes e dados de contato. A linha do tempo avisa se mostrar apenas os primeiros 64 resultados. Acima de 500 candidatos, a consulta fica indisponível para evitar uma contagem parcial.
- “Quais os lotes que estão comercializados?” lista apenas os vendidos por localização. O filtro por número e setor atua na lista autorizada da resposta, sem incluir compradores ou preços. “Quantos lotes estão disponíveis?” conta a situação disponível e separa lotes, módulos e alimentação. O percentual usa o mesmo denominador comercial da Dashboard.
- A autorização para esses dois cartões vem dos indicadores internos ou da presidência do segmento. As ações do cartão voltam ao servidor e exigem o escopo atual. A consulta simples de espaço continua separada.

## Fronteiras

| Componente | Responsabilidade |
|---|---|
| [Entrada](../../src/features/fenasoja-ai/Entry.tsx) e [conversa](../../src/features/fenasoja-ai/useConversation.ts) | Uma instância por usuário, organização, sessão e ciclo. Turnos com cancelamento, histórico volátil, reconsulta e invalidação. As preferências de linguagem ficam no navegador por usuário e organização. |
| [Painel](../../src/features/fenasoja-ai/Assistant.tsx) | A recepção e as respostas usam cartões, campo de mensagem e botões. A assistente não pede microfone, não reproduz som e não consulta o ElevenLabs. |
| [Contrato](../../supabase/functions/_shared/fenasoja-ai/contract.ts) | Envelope v2 independente do histórico da Equipe. Zod valida os dois lados. Apenas ações, destinos e cartões conhecidos podem atravessar a fronteira. |
| [Porta HTTP](../../supabase/functions/fenasoja-ai) e [controle dos turnos](../../supabase/functions/_shared/fenasoja-ai/handler.ts) | Verificação JWT no gateway, Auth `getUser`, identidade autenticada, sessão vigente e RPCs com o JWT do usuário. Sem chave administrativa. As respostas têm cache desativado. A verificação de um cartão refaz sua consulta e confere a impressão digital da resposta. |
| [Roteamento](../../supabase/functions/_shared/fenasoja-ai/router.ts) e [registro](../../supabase/functions/_shared/fenasoja-ai/registry.ts) | Cálculos, vínculos, destinos e validações determinísticos. Só palavras de um vocabulário público fechado podem entrar na classificação estruturada pela Lovable AI. O modelo só sugere ajuda, história, agenda pessoal de hoje ou dúvida. Entidades e correções ficam no servidor. |
| [Ação de Agenda](../../supabase/functions/_shared/fenasoja-ai/events.ts) | A proposta armazena versão, SHA-256 do pedido e dos avisos, validade e recibo. O conteúdo viaja cifrado no contexto. Corrigir ou descartar invalida a proposta anterior. Confirmação e reconciliação usam o mesmo identificador. |
| [Banco](../../supabase/migrations/20261213063000_fenasoja_ai.sql) | A função invocadora valida o escopo, serializa a criação, chama `cronograma_save_event(payload,NULL)` uma vez e confere autoria, versão, responsáveis e comissões na mesma transação. Uma falha na verificação desfaz o conjunto. O encaminhamento ao Restaurante permanece sujeito a aprovação. A agenda oficial continua como única fonte de eventos. |

O primeiro responsável é o principal. Os demais têm papel explícito de corresponsável. Vínculos históricos de convidados continuam como convidados. Não há envio geral inferido à comissão. A criação respeita o ciclo oficial de 2026 a 2028, um único dia e início futuro. A consulta de Agenda também cobre sobreposições. Para ações fora dessa versão, a pessoa usa o fluxo oficial do módulo com seus próprios direitos.

O executor e as conversas de `/equipe-ia` continuam isolados pela elegibilidade e senha. A busca histórica reaproveita o ranqueamento e as citações do Bot. No banco de referência, `workers_search_kb` valida o usuário autenticado. A função da AI limita o resultado ao acervo Fenasoja gerenciado, com fonte e situação confirmada ou divergente. O gerador de catálogo copia os módulos puros necessários para a Edge. O pacote do servidor não depende de `src/`.

## Ativação e reversão
Para atualizar uma instalação com o banco da recepção já aplicado, implante primeiro a Edge e depois publique o cliente. Esta versão não requer mudanças de esquema. A API só aceita comandos de texto nas duas versões. A resposta v1 inclui campos inertes exigidos por abas antigas, sem permissão de reprodução. Recarregue essas abas para atualizar também os controles.

### Instalação inicial

1. Confirme o projeto Fenasoja Log, a integração GitHub, a ponta de `main` e os dois históricos. Antes da alteração, o banco observado terminava em Supabase `20261207153000` e Drizzle `0047`. Confira os arquivos com `node scripts/fenasoja-ai/migration.mjs --check`.
2. Para ativar em etapas, defina explicitamente as flags do [exemplo](servidor.env.example) antes de expor a função. A ausência de `false` habilita cada recurso configurado. O build respeita `VITE_FENASOJA_AI=false`. Na Edge, `FENASOJA_AI_ENABLED=false` desliga a entrada, `FENASOJA_AI_CREATE=false` desliga a criação, `FENASOJA_AI_DAILY=false` suspende a recepção e `FENASOJA_AI_INTERPRET=false` desliga o classificador externo.
3. Depois do merge, confirme que a cópia do projeto no Lovable tem os mesmos hashes. Solicite pelo conector **somente a aplicação de 0048**. O arquivo [Drizzle 0048](../../drizzle/migrations/0048_fenasoja_ai.sql) incorpora o SQL Supabase, verifica o hash e registra o histórico Supabase na mesma transação. Não execute as duas versões em sequência. O migrador Drizzle registra a outra entrada. Uma segunda execução da mesma fonte não deve gravar objetos de novo. Pare diante de divergência.
4. Verifique os dois históricos por leitura, as 14 funções públicas, o auxiliar de unidade, as duas tabelas com RLS no esquema privado e os privilégios. A função de auditoria é a única nova função pública com direitos de definidor. Verifique a implantação de `fenasoja-ai` e a rejeição de um POST sem credenciais. A publicação do cliente, o provisionamento de segredos e a implantação da Edge são verificações distintas do merge e da migração.
5. Confirme o acesso por texto, uma recusa, uma interrupção e a ausência de controles de áudio. Em ambiente de teste, libere a criação, confira o recibo e o mesmo ID em todas as agendas vinculadas. Não cadastre compromissos de teste na organização real.

Para conter falhas, desligue primeiro a ferramenta específica. A [reversão de banco](rollback.sql) revoga a execução e o acesso ao esquema interno sem apagar a Agenda, os recibos, a auditoria ou os históricos. Para restaurar depois de conferir o código e os hashes, use a [restauração de permissões](restore.sql). Versione essas operações como migrações pelo mesmo fluxo do projeto. A reversão técnica nunca cancela um evento confirmado.

## Provedores e privacidade

A Edge usa as chaves publicáveis do projeto e uma chave de contexto com pelo menos 24 caracteres. Prefira um segredo aleatório dedicado de 32 bytes. Quando ausente, a função usa `LOVABLE_API_KEY` com derivação própria para o contexto. A rotação invalida fichas e cartões ativos. Nunca use prefixo `VITE_` nesses segredos.

- Contexto autenticado com AES-GCM por usuário, sessão, organização e escopo por até 20 minutos. A ficha de criação vale por cinco minutos. A revalidação protege as consultas ao mudar de aba ou de escopo.
- A auditoria restringe os campos a ator, organização, turno, operação, desfecho, recurso e horário. No banco, a limpeza por atividade remove até 32 linhas antigas por chamada, após 30 dias para auditoria e 24 horas depois do vencimento para propostas. Em ambiente inativo, a remoção aguarda a próxima chamada. As mensagens da conversa não entram nessas tabelas.
- Há limites de 120 registros de auditoria por usuário por minuto, 480 inícios por organização por minuto e, por usuário em 24 horas, 1.500 turnos e 50 classificações.
