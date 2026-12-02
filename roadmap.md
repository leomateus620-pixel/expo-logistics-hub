# Roadmap

## Fenasoja Meeting — erro ao baixar relatório
- [x] Confirmar divergência de implantação: serviço devolvia JSON (HTTP 200, ~949 bytes), cliente exige arquivo PDF; arquivo privado existente tinha 298.011 bytes.
- [x] Reimplantar somente agenda-meeting-export com fonte existente de entrega binária autenticada; melhorar mensagem de resposta incompatível e validar 24 testes do cliente/tela.
- [x] Conferir entrega real pelo cliente da aplicação como Leonardo e Zélia: PDF da reunião com 298.011 bytes, sete páginas abertas e inspecionadas, sem cortes ou sobreposições; transcrição PDF como Zélia com 321.361 bytes e 15 páginas.
- [ ] Conferir clique no botão em sessão navegável — bloqueio: sessão restaurada abre “Não foi possível verificar sua sessão”; entrega autenticada real foi validada diretamente pelo cliente da aplicação, não por clique. Versões anteriores exercitadas nos testes, só versão 1 existente nesta reunião.
- Não publicar nem alterar os dados ou permissões da reunião.

## Recuperação de tentativas de venda
- [x] Permitir remover somente avisos locais sem pedido encontrado, com confirmação e nova consulta; preservar erros e pedidos existentes.
- [x] Preservar tentativa e dados originais ao fechar/reabrir o checkout e sair/voltar ao modo Vendas, sem persistir dados pessoais do reenvio.
- [x] Validar 50 testes de regressão; remoção com consulta real autenticada no mapa em desktop/celular, incluindo recarga e limpeza das tentativas sintéticas locais. Nenhuma gravação comercial, SQL ou publicação.
- Auditoria por código: recuperação compartilhada do mapa 3D/lista e verificação no checkout desktop/celular receberam dispensa segura; checkout e remontagem do modo Vendas preservam o reenvio original. Armazenamento local/legado mantém escopo; serviço/hook de venda mantém erros indeterminados e consulta autorizada; RPCs versionadas de consulta/registro mantêm escopo e idempotência, sem alterações. Nenhum consumidor adicional ou job de recuperação foi encontrado nas funções pesquisadas.
- Corrigido também o botão coberto pela camada da lista (evidência de clique bloqueado no navegador); permanece abaixo dos diálogos.
- Limite da validação: checkout com falha e reenvio exercitado em testes de componentes; navegador autenticado validou a recuperação pela lista porque a cena WebGL travou no ambiente de teste, não o checkout 3D completo.

## Fenasoja Meeting — áudio real, Gemini 3.5 Transcribe e relatório GPT‑6.1 Sol
- [x] Banco: pipeline de áudio, provedores efetivos, fila de transcrição, relatório estruturado, artefatos, flag e limites (migração aditiva).
- [x] Armazenamento privado: áudio temporário (até 72 h) e exportações.
- [x] Backend: ingestão autenticada, worker Gemini, relatório Sol, exportação PDF/TXT, exclusão com limpeza recursiva de arquivos.
- [x] Captura real (WAV 16 kHz em partes, inclui as primeiras palavras ditas durante o início) e envio durável.
- [x] Provider acima das rotas + barra compacta; fechar painel/detalhes/voltar não interrompe a gravação.
- [x] Interface: Relatório / Transcrição / Histórico, downloads, exclusões, estados honestos.
- [x] Validação real ponta a ponta (computador e celular) com fixture isolada, recusas de acesso e limpeza.
- [ ] Testar em iPhone/Android reais com tela bloqueada e microfone Bluetooth — bloqueio: exige aparelho físico.
- Não publicar sem pedido.

## Pavilhão 5 — Floriculturas
- [x] Alinhar referências, atividade e identificação pública com o nome oficial aprovado.
- [x] Atualizar exclusivamente o nome persistido de B8 e da planta interna com auditoria; conferir preservação dos demais campos e 35 testes aprovados.
- [ ] Conferir visualmente o título na prévia — bloqueio: navegador autenticado permaneceu na preparação do mapa, sem abrir o painel.
- Não publicar.

## Retratos de Diana e Roberto
- [x] Registrar anexos originais por identidade confirmada na resolução compartilhada, sem alterar cadastros ou vínculos.
- [x] Validar resolução compartilhada, integração do Ecossistema e regressões (16 testes); conferir carregamento das duas imagens originais no navegador.
- [ ] Conferir campos autenticados da Agenda/Ecossistema em computador e celular — bloqueio: sem sessão; acesso automático do solicitante indisponível por ausência de conta correspondente.
- Não publicar.

## Agenda — CCPF, Entrevista/Podcast e cinco fotografias
- [x] CCPF único no cadastro institucional com Marcos, Dário, Elemar e Milton; nó raiz do Ecossistema lê os vínculos, sem nó inferior nem card.
- [x] Entrevista e Podcast no tipo, com ida e volta persistida e classificação por intenção.
- [x] Fotos de Débora, Thaís, Sara, Milton e Vanessa por ID, sem bordas, com prioridade comum.
- [ ] Conferência visual autenticada no computador/celular (aguarda sessão autorizada na prévia).
- Não publicar sem pedido.

## Agenda — zoom móvel, locais e alerta do Restaurante
- [x] Substituir a escolha nativa de locais por quatro opções explícitas e "Outro local", preservando código e texto histórico.
- [x] Corrigir fonte de edição móvel nos controles compartilhados e limites de painéis.
- [x] Disponibilizar quatro locais oficiais mantendo texto livre e código persistido.
- [x] Avisar sobre eventos do Restaurante no Centro de Eventos com consulta restrita por dia civil.
- [x] Conferir fonte móvel de 16px no navegador da prévia, códigos históricos inequívocos e testes focados de Agenda.
- [ ] Conferir teclado/zoom em iOS Safari real e alerta com sessão autorizada (bloqueio: sem conta do solicitante na prévia nem sessão autenticada disponível).
- Não publicar sem autorização.

## Edição de lotes da venda
- [x] Corrigir a lateral para usar o inventário comercial já carregado.
- [x] Restringir a busca ao pavilhão/segmento da venda e exibir os quatro estados comerciais.
- [x] Tornar adição, retirada e desfazer inequívocos; justificativa manual opcional com auditoria automática.
- [x] Validar testes, tipos e build; a conferência visual autenticada segue bloqueada pelo mapa em 55%. Não publicar.

## Finalizar venda — revisão e pagamento
- [x] Permitir valores inteiros em reais nos três campos de taxas, mantendo centavos e a edição de parcelas; conferir totais e distribuição.
- [x] Corrigir a quebra e o alinhamento dos dados da revisão para nomes e documentos longos, em telas largas e estreitas.
- [x] Iniciar boleto parcelado em 17 parcelas calculadas automaticamente no dia 5; preservar outras formas e edição manual.
- [x] Verificar cálculos e validações automatizadas sem registrar vendas.
- [ ] Conferir visualmente o fluxo autenticado desktop/celular quando o mapa carregar; nesta execução parou em “Preparando o Mapa Comercial”.
- Não publicar (pedido do usuário).

## Pavilhão 13 — circulação e numeração 100–104
- [x] Preencher visualmente o intervalo entre circulação norte e ilha; retirar as cotas 6,00 m sobre o box 78 e 3,25 m.
- [x] Validar continuidade da circulação, números de referência, acessos e cotas em testes focados (46 aprovados).
- [x] Corrigir no cadastro os cinco registros B5-M100–104 (agora 100–104), com registro no histórico do mapa.
- [ ] Conferir visualmente o mapa interno e link público em desktop/celular quando o WebGL carregar; não publicar.

## Ficha lateral dos módulos dos pavilhões
- [x] Priorizar venda em aberto ou confirmada e suas ações mesmo com detalhes recolhidos; manter permissões existentes.
- [x] Dimensionar valores oficiais, comprador, histórico, contrato e legenda pela largura da lateral; ampliar folha móvel quando há venda.
- [x] Preservar consulta pública sem ações e permitir nomes e valores longos em telas pequenas.
- [x] Validar testes focais de situações e permissões, preços e ficha pública.
- [ ] Inspecionar visualmente a ficha do módulo em desktop/celular no mapa carregado: WebGL permaneceu em “Preparando o Mapa Comercial” nesta execução.
- Não publicar (pedido do usuário).

## Orientação territorial do Mapa Comercial
- [x] Refinar nomes das ruas: fonte leve, sem caixa branca, horizontal e contida no pavimento apresentado; omitir quando não couber ou houver estrutura.
- [x] Testar contenção em via irregular, vazios e obstáculos, mantendo escopo e estilos das quadras.
- [x] Separar ruas, quadras e segmentos das quatro cores comerciais, usando âncoras e limites cadastrais sem etiquetar lotes externos.
- [x] Reaproveitar a camada leve nos links públicos dentro do escopo autorizado; preservar seleção, filtros e contagem derivada do cadastro.
- [x] Validar tipos e testes focais de segmentos, legendas, navegação, rótulos e escopo público.
- [ ] Conferir visualmente navegação 3D em desktop e celular, inclinação, rotação, modo noturno e comissões; acesso autenticado automatizado indisponível (gateway de sessão falhou). Sem capturas válidas da cena.

## Prévia de compartilhamento dos mapas públicos
- [x] Preparar onze imagens específicas por área, com correção da planta do Pavilhão 7 para 57 boxes.
- [x] Atualizar as prévias no navegador apenas após validação do link, sem revelar escopo de links inválidos.
- [x] Testar cobertura das áreas, unicidade das imagens e descarte de tags duplicadas.
- [ ] Entregar HTML personalizado aos aplicativos de mensagens: a hospedagem Vite ainda fornece a página genérica antes de executar JavaScript; exige renderização no servidor ou interceptação por proxy, sem publicar sem autorização.
- [ ] Conferir o resultado no domínio publicado após implementação do HTML por link e publicação autorizada.

## Quatro situações visíveis no Mapa Comercial
- [x] Remover situações antigas das legendas, filtros, listas, painéis, minimapas, dashboard e links públicos.
- [x] Usar verde, amarelo, azul e vermelho nas superfícies, mantendo os estados operacionais antigos restritos no cadastro.
- [x] Validar contagem contextual, apresentação pública, indicadores e tipagem sem alterar vendas nem publicar.
- [ ] Conferir visualmente a cena 3D autenticada em desktop e celular quando o carregamento WebGL automatizado estiver disponível.

## Links públicos do Mapa Comercial
- [x] Confirmar dez endereços ativos e identificar erro comum de consulta à coluna inexistente de venda.
- [x] Corrigir a função de revisão em nova migração sem trocar chaves, dados ou permissões.
- [x] Validar inventário e revisão dos dez links sem login; conferir listas de pavilhão e segmento e rejeição de chave inválida.
- [x] Confirmar seleção e cena 3D de pavilhão no navegador sem login; seleção e ficha da Exporural também funcionam pela lista.
- [ ] Conferir a cena 3D da Exporural após o carregamento WebGL; no navegador automatizado permaneceu em “Preparando o mapa da área…”. Nenhuma atualização da interface de produção.

## Legendas contextuais dos lotes
- [x] Retirar números permanentes da cena externa e dos cortes dos pavilhões, preservando a planta interna detalhada.
- [x] Manter identificação contextual do lote selecionado também nos links públicos.
- [ ] Conferir visualmente mapa administrativo, Modo Vendas e links públicos em desktop e celular — o navegador automatizado permaneceu na preparação da cena em 55%, impedindo inspeção da seleção.

## Identificação oficial dos espaços comerciais
- [x] Resolver número/quadra/segmento/pavilhão a partir do cadastro oficial sem deduzir metragem ou renumeração do código técnico.
- [x] Aplicar identificação no mapa, seleção, carrinho, revisão, painel, mini mapa, consulta pública e detalhe de venda sem mudar snapshots.
- [x] Conferir Q-R-20/21/22 e validar 53 testes focais e compilação.
- [ ] Conferir visualmente os rótulos em desktop/celular com sessão autorizada — prévia automatizada permaneceu na abertura, sem canvas.
- Não publicar (pedido do usuário)

## Progresso comercial por valor na Dashboard
- [x] Somar valores confirmados e em andamento sobre o total conhecido, com segmentos azul/amarelo, cobertura parcial e atualização junto aos indicadores.
- [x] Posicionar Sojinha animado sobre a extremidade da barra, preservar legendas e limitar a apresentação a 0–100%; validar os cálculos e a integração em testes focados.
- [ ] Conferir a aparência em telas largas e estreitas após acesso à Dashboard autenticada; a sessão automatizada da prévia não está disponível nesta execução.
- Não publicar (pedido permanente do usuário).

## Sidebar comercial por estado do lote
- [x] Destacar venda confirmada com comprador, data/hora, etapa e responsável
- [x] Diferenciar as composições de lotes vendidos e disponíveis
- [x] Marcar a etapa oficial efetivamente usada na venda
- [x] Tornar contrato compacto e remover ações técnicas da lateral
- [x] Validar atualização automática, histórico, testes e build
- [ ] Validar visualmente desktop/celular — bloqueada pelo renderer WebGL automatizado, que permaneceu em 55% sem abrir a lateral
- Não publicar (pedido permanente do usuário)

## Comprador em lotes vendidos no Mapa Comercial
- [x] Exibir o comprador no tooltip compartilhado somente para lotes `SOLD`
- [x] Liberar somente o nome do comprador nos links públicos autorizados por token
- [x] Atualizar automaticamente links públicos após venda ou reversão
- [x] Validar privacidade, desktop, toque móvel e regressões automatizadas
- Não publicar (pedido permanente do usuário)

## Logística 2028, acesso do presidente e login institucional
- [x] Auditar cadastro e permissões do presidente Eduardo
- [x] Separar estruturalmente os dados operacionais em ciclos 2026 e 2028, preservando a base existente em 2026
- [x] Conectar todos os menus e fluxos operacionais ao ciclo ativo, com 2028 como padrão vazio
- [x] Adicionar troca de ciclo nas Configurações e identificação do ano ativo
- [x] Atualizar e validar o acesso de Eduardo com segurança
- [x] Aplicar e validar o novo login institucional da Logística em desktop e celular
- Não publicar (pedido do usuário)

## Seleção sistêmica de módulos irregulares + B1-M141 oficial
- [x] Centralizar a seleção visual de regulares e irregulares pela seleção persistente de Vendas
- [x] Atualizar o footprint do B1-M141 para 18,00 m² e o total modular do B1 para 586,50 m²
- [x] Reconciliar área e geometria persistidas do mesmo B1-M141, preservando identidade e estado comercial
- [x] Validar seleção individual/múltipla, remoção, limpeza, preço derivado e regressões automatizadas
- [ ] Validar visualmente desktop/mobile — sujeito à disponibilidade do renderer WebGL automatizado
- Não publicar (pedido do usuário)

## Pavilhão 5 / B8 — planta interativa com apoios protegidos
- [x] Preservar orientação 0/0, projeção identity, 81 módulos, áreas, corredores, acessos, apoios e discrepância do módulo 28
- [x] Ativar perfil compartilhado de PAN, zoom, lotes planos, numeração prioritária e fit official-content
- [x] Validar regressões automatizadas e TypeScript (124 testes)
- [ ] Validar navegação visual desktop/mobile e capturar evidências — bloqueada pelo renderer WebGL automatizado: desktop e mobile permaneceram no carregamento, com DOM vazio e nenhum canvas após 90 segundos
- Não publicar (pedido do usuário)

## Pavilhão 1 / B1 — planta interativa com quarter-turn
- [x] Preservar quarter-turn, orientação Math.PI/2 e Math.PI, 189 módulos, áreas, acessos e módulo irregular 141
- [x] Ativar perfil compartilhado de PAN, zoom, lotes planos e numeração prioritária somente no plano derivado
- [x] Validar regressões automatizadas e TypeScript (119 testes)
- [ ] Validar navegação visual desktop/mobile e capturar evidências — bloqueada pelo renderer WebGL automatizado: o DOM ficou vazio e a captura excedeu 30 segundos antes de abrir o interior
- Não publicar (pedido do usuário)

## Pavilhão 14 / B2 — planta interativa com quarter-turn
- [x] Preservar quarter-turn, orientação Math.PI/2 e -Math.PI/2, 186 módulos, áreas e acessos
- [x] Ativar perfil compartilhado de PAN, zoom, lotes planos e numeração prioritária no plano derivado
- [x] Validar regressões automatizadas e TypeScript (81 testes)
- [ ] Validar navegação visual desktop/mobile e capturar evidências — bloqueada pelo renderer WebGL automatizado, que deixou a prévia sem resposta antes da leitura da tela
- Não publicar (pedido do usuário)

## Pavilhão 12 / B3 — planta interativa horizontal
- [x] Preservar orientação canônica de 180°, 257 módulos, áreas, corredores e acessos invertidos
- [x] Ativar perfil compartilhado de PAN, zoom, lotes planos e numeração prioritária no plano derivado
- [x] Validar regressões automatizadas e TypeScript (66 testes)
- [ ] Validar navegação visual desktop/mobile e capturar evidências — bloqueada pelo renderer WebGL automatizado, que permaneceu em 85% após 90 segundos nos dois viewports
- Não publicar (pedido do usuário)

## Pavilhão 8 / B4 — planta interativa
- [x] Preservar orientação, 114 módulos, módulo 90, áreas de apoio e acessos
- [x] Ativar perfil compartilhado de PAN, zoom, lotes planos e numeração prioritária
- [x] Validar regressões automatizadas (65 testes + TypeScript)
- [ ] Validar navegação visual desktop/mobile — bloqueada pelo renderer WebGL automatizado, que permaneceu em 85% após 110 segundos
- Não publicar (pedido do usuário)

## Pavilhão 8 / B4 — planta oficial Fenasoja 2028
- [x] Reconciliar o frame métrico em 21,70 × 35,00 m e os gaps superior/inferior em 3,00 m
- [x] Preservar 114 módulos, 438,50 m², 760,20 m², corredores laterais e módulo 90 em L
- [x] Atualizar nome, fonte documental e revisão exclusivamente do B4
- [x] Reconciliar geometrias persistidas preservando IDs, status, preços e histórico
- [x] Validar hit-test, rota pública e regressões automatizadas (77 testes + TypeScript)
- [ ] Validar navegação visual desktop/mobile — bloqueada pelo renderer WebGL automatizado, que permaneceu em 85% até o limite da captura
- Não publicar (pedido do usuário)

## Pavilhão 13 / B5 — planta interativa
- [x] Preservar orientação canônica, 104 módulos, áreas e geometrias irregulares
- [x] Ativar perfil compartilhado de PAN, zoom, lotes planos e numeração prioritária
- [x] Validar regressões automatizadas (53 testes + TypeScript)
- [ ] Validar navegação visual desktop/mobile — bloqueada pelo renderer WebGL automatizado, que permaneceu carregando por mais de 7 minutos
- Não publicar (pedido do usuário)

## Pavilhão 13 / B5 — planta oficial Fenasoja 2028
- [x] Preservar frame métrico, acessos e corredores laterais sem alterar a organização física
- [x] Reorganizar as ilhas em 78→53 / 27→52 e remover 27–29 da faixa superior
- [x] Atualizar B5-M025/080 para 13,50 m² e B5-M026/079 para 9,00 m²
- [x] Atualizar inventário para 104 módulos, soma 345,00 m², fonte e revisão exclusiva do B5
- [x] Reconciliar geometria e áreas persistidas preservando os 103 IDs, status, preços e histórico
- [x] Validar hit-test, rota pública, soma 345 e regressões automatizadas
- [ ] Inspecionar visualmente desktop/mobile; não há evidência visual automatizada nesta execução
- Não publicar (pedido do usuário)

## Avisos no celular (push / FCM)
- [x] Tabelas `push_devices` e `push_send_log` com RLS por usuário
- [x] Edge function `send-push-notification` via conector FCM (gateway)
- [x] Lembretes de evento no canal `push` (mesmos destinatários do e-mail)
- [x] Service worker (`push` / `notificationclick`) + `firebase-messaging-sw.js`
- [x] Hook `usePushRegistration` + seção "Avisos no celular" nas Configurações
- [x] Conector Firebase Cloud Messaging conectado e vinculado ao projeto
- [x] Ícone/branding Fenasoja na notificação
- [x] Testes do conteúdo do aviso
- Não publicar (pedido do usuário)

## Pavilhão 3 / B6 — planta oficial Fenasoja 2028
- [ ] Corrigir a numeração/âncoras das quatro colunas centrais conforme a planta oficial
- [ ] Modelar B6-M036 como lote único em L de 24,00 m²
- [ ] Atualizar totais, fonte documental e revisão somente do B6
- [ ] Reconciliar geometrias e áreas persistidas preservando IDs, status, preços e histórico
- [ ] Validar renderização, hit-test, rota pública, desktop/mobile e testes
- Não publicar (pedido do usuário)

## Edição manual de valores 2028
- [x] Override por lote/etapa na fonte oficial, RPCs com permissão, histórico, edição inline na lateral e nos módulos.
- [x] Corrigir contenção responsiva do editor e remover “Vendido por” dos cards de preço.
- [ ] Revisar 9 testes antigos de `commercialMapPavilionModuleCard.test.tsx` (expectativas desatualizadas desde o redesign da lateral/áreas; não relacionados aos preços).

## Exporural 2028 — preflight e áreas oficiais (relatório Codex 25/09/2026)
- [x] Preflight somente-leitura do banco vivo contra a proposta (projeto, revisão, inventário, vínculos, colisões, vias, calibrações, snapshots)
- [x] Cruzar crosswalk/manifesto com inventário vivo: 13 preservações candidatas já têm área oficial idêntica — nenhuma escrita necessária
- [x] Confirmar ausência de vínculos comerciais nos 95 lotes R/S e ausência de colisões de identificadores
- [x] Etapa 1: pacote reextraído (24 arquivos, SHA256 conferidos); cópia de segurança cbe3e0e7-7102-45e7-b0fe-46c4e1061334 (111 entidades, 95 lotes, 111 geometrias)
- [x] Etapa 2: planta aprovada; B37/B38 arquivados; Q-S-36 arquivado; 568,78 m² = via
- [x] Etapa 3: aplicada (snapshot c74019df-476c-4943-8a20-c9a6c3173cd9): 44 lotes preservados, 51 arquivados, 56 criados, 3 vias novas
- [x] Etapa 4: 65 R (29.564,26 m²) + 35 S (16.203,53 m²), R-56 = 249,03 m², transversal ativa
- [ ] 56 lotes novos BLOCKED — aguardando decisão do usuário sobre precificação/liberação para venda
- Não publicar (pedido permanente do usuário)

- [x] Imagem opcional na venda: tratamento local, vínculo privado ao pedido, exibição compartilhada nos lotes vendidos dos mapas interno e público, fallback do cadeado; teste local com anexo e regressões sem venda real.
- [ ] Validar ponta a ponta uma venda com upload e exibição autenticada, incluindo link público: bloqueado até haver uma venda de teste isolada e autorização explícita para divulgar a foto pessoal anexada. Não registrar venda de teste na base oficial.

## Expo Rural — área comercial de 568,78 m² sem número
- [x] Investigar exclusão do inventário antigo e descartar reutilização da praça/via arquivada.
- [x] Cadastrar polígono irregular exclusivo acima do Mirante, lote disponível sem número, 568,78 m² oficiais e segmento Expo Rural; validar ausência de interseção.
- [x] Resolver preços da faixa R 01–12 explicitamente para este lote: R$ 27,50/m² e R$ 30,25/m², sem alterar os demais.
- [ ] Verificar visualmente mapa normal, vendas, links públicos e seleção múltipla no navegador autenticado; não criar venda real de teste.
- [x] Validar apresentação do número temporário e retorno a vazio em fixture isolada; a edição administrativa aceita número vazio, sem escrever número fictício na base oficial.
- [ ] Conferir a edição persistida ponta a ponta somente em ambiente isolado; o banco oficial permanece sem número.
- Não publicar (pedido permanente do usuário).

## Agenda Restaurante e Arena — notificações
- [x] Push (criação/alteração/cancelamento/1h antes) e Google Agenda por inscrição
- [ ] Roque ativar avisos no aparelho e conectar o Google (ação dele)
- [x] Trocar lotes Êxito (68–72) e Boleiros (33–38) e criar edição de lotes da venda com recálculo.

## Financeiro Operacional Fenasoja 2028
- [x] Separar execução (previsto/realizado/confirmado) de liquidação (pago/recebido) e saldos em aberto no rascunho, painel e testes locais.
- [x] Estorno por saldo líquido com bloqueio ordenado e obrigações vinculadas validadas (rascunho + testes locais e de concorrência).
- [x] Estrutura aplicada em produção (migration 20261006200356), sem dados financeiros; permissões financeiras ainda não concedidas.
- [ ] Conferir leitura autenticada do painel 2028 no navegador como administrador.
- [ ] Telas de cadastro de despesas 2028 usando `financial_save_expense` (aguarda ativação autorizada do banco).
- [x] Mapa de fontes, relações e matriz de campos (plano aprovado).
- [x] Estrutura do banco em rascunho (`docs/financeiro-2028/financial_operational_2028.sql`): edições, orçamento + linhas + histórico, receitas, patrocínios, obrigações, movimentos com estorno, cenários versionados, categorias e campos complementares, auditoria, idempotência e resumo agregado. Testada em banco local sintético (`local-test.sql`).
- [x] Seletor "Fenasoja 2026 · Histórico" / "Fenasoja 2028"; 2026 intacto.
- [x] 2028: painel consolidado, orçamento por comissão com linhas, receitas projetadas/confirmadas, carteira de patrocínios.
- [ ] Aplicar a estrutura no backend (bloqueio: autorização expressa do usuário; preview e produção compartilham o backend).
- [ ] Despesas previstas/realizadas sobre `expenses` (colunas de edição, comissão, vencimento) e quitação de ressarcimento.
- [ ] Comercialização: extrair regra da Dashboard Comercial e consulta só de leitura para o Financeiro.
- [ ] Telas de obrigações e movimentos (recebimentos/pagamentos/estornos) e comprovantes privados.
- [ ] Proteger valores recebidos parcialmente em `revise_sale_order_items` antes de quitação parcial de parcelas.
- [ ] Simulações versionadas, relatórios/exportação e rastreio de origem dos totais.
- [ ] Mover a base 2026 do código do app para o servidor (somente leitura, com acesso financeiro).
- [ ] Administração de categorias e campos complementares na interface.
- Não publicar, não conceder acessos, não importar lançamentos reais.

## Agenda — eventos sem data
- [x] Eventos sem data listados dentro de Pendências (seção "Sem data"), sem menu separado.
- [x] Filtro "Sem data", aviso na Linha do tempo e aviso ao salvar levam a Pendências › Sem data.
