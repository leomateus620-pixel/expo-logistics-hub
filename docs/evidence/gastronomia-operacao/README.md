# Gastronomia 2028 · revisão operacional

## Auditoria anterior à troca de navegação

Base do GitHub e do Lovable em 30/11/2026: `61450de393eb3809a73a8cc386509884bcc80705`. O domínio publicado apresentou o formulário de acesso institucional ao abrir o painel. As capturas fornecidas pela coordenação mostram o interior do módulo. A reprodução local usou o layout, a barra lateral, o registro e o componente dessa revisão. No celular, o botão Abrir menu mostra os mesmos destinos em uma gaveta com rolagem. Painel, Fichas, Refeições, Consumo, Estoque, Devoluções e Relatórios exibiam o mesmo cabeçalho e a mesma contagem de áreas, fluxos e relatórios. Os links internos levavam a outra ficha de escopo ou ao administrador. Em seguida, uma sessão autorizada do portal permitiu conferir os destinos de escopo, o quadro da Equipe, a Agenda institucional e a entrada no Mapa Comercial completo. O comportamento do mapa restrito para uma segunda conta depende de verificação autenticada no portal publicado.

| Origem sob /comissoes/gastronomia | Conteúdo e fonte na revisão anterior | Necessidade operacional | Destino e demonstração |
|---|---|---|---|
| Painel da Comissão · dashboard | Registry → CommissionDashboardPlaceholder. Contagens 8 / 7 / 1, lista de áreas e escopo | Conferir o dia, identificar diferenças, encaminhar pendências | Painel → total abre a operação com período, crédito, energia e saldo separados |
| Fichas · fichas | Mesmo componente. Retirada, turno, responsável, quantidades e observação em texto | Entrega coletiva, nominal e devolução com histórico | Consumo → lote, recebedor, data de registro, saldo disponível e origem do vale |
| Refeições · refeicoes | Mesmo componente. Previstas, servidas, consumidas e turno | Planejar por comissão e conferir o que chegou aos pontos | Consumo → previsão/entrega. Gastos por ponto → recebimento com categoria e turno |
| Consumo por Comissão · consumo | Mesmo componente. Ranking, picos, comparação e divergências em texto | Explicar quem utilizou vales e o que falta conciliar | Consumo → comissões oficiais, líquido por tipo e período, identificação nos pontos, histórico |
| Estoque · estoque | Mesmo componente. Insumos, saídas, unidades, origem e alertas propostos | Responder quais destinos receberam cada bebida | Distribuição de bebidas → expedição, apresentação, conversão e retorno físico. Estoque mínimo, validade e compras exigem uma fonte oficial de estoque |
| Devoluções · devolucoes | Mesmo componente. Comissão, quantidade, motivo e responsável | Diferenciar retorno de vales, prestação do fornecedor e retorno físico | Consumo → devolução de não usados. Gastos por ponto → prestação. Distribuição → retorno de bebida |
| Relatórios · relatorios | Mesmo componente. Lista de relatórios futuros | Emitir por dia ou período e chegar ao lançamento | Painel → Relatórios. Cada menu oferece impressão e PDF da consulta |
| Mapa Comercial · mapa-comercial | CommissionCommercialMapPage / CommercialMapWorkspace. Consulta do segmento ou redirecionamento para mapa integral conforme capability | Reconhecer o ponto no parque | Locais → consulta com seleção. Mapa continua com rota e guard próprios |
| Equipe · equipe | CommissionVolunteerTeamPage na rota específica, vínculos institucionais | Consultar responsáveis e integrantes | Equipe institucional, com as permissões existentes |
| Agenda institucional · agenda | CommissionWorkspacePage e agenda da unidade no Agenda Fenasoja | Consultar e organizar compromissos | Agenda institucional, com as permissões existentes |

As descrições dos perfis alimentam o registro de quem retirou, entregou, conferiu e lançou. Solicitação e previsão precedem entrega. Devolução parcial e conciliação usam o lote. Divergências têm contexto antes do fechamento. A apuração usa vales recebidos como evidência de prestação. A contagem física de refeições servidas separadamente e a reposição de estoque dependem de registros próprios. Os contadores de planejamento, as observações editoriais e os títulos de escopo saem da navegação.

## Decisões das três jornadas

1. Entregar e devolver começa no card da comissão com dia e origem visíveis. Os quantitativos têm unidade e o retorno refere-se à entrega original.
2. Fechar um ponto começa pela estrutura e preserva o identificador do ponto nas consultas. O extrato distingue crédito, energia aprovada, direção do saldo e pendências.
3. Distribuir começa pelo destino. Uma saída comporta várias apresentações e preserva quantidades físicas em unidades comparáveis.

O título identifica o menu. O cabeçalho concentra edição, período e ação. A ficha mantém o contexto de origem. Inter e seus fallbacks institucionais atendem navegação, formulários e números. Os sete ícones usam a grade e o traço do Lucide. O detalhe funcional recebe verde da vagem sobre superfície clara e dourado do grão sobre azul-marinho. A ação usa o dourado institucional #F9C121 com texto azul. Teclado, ponteiro e toque animam brevemente o instrumento. A preferência por movimento reduzido mantém o desenho estático. [Prancha dos ícones](icones-operacionais.png) As capturas anteriores [Painel desktop](antes-painel-1440.jpg), [Painel celular](antes-painel-360.jpg), [Consumo desktop](antes-consumo-1440.jpg) e [Consumo celular](antes-consumo-360.jpg) correspondem a 1440 × 900 e 360 × 800.

## Catálogo e navegação

As quatro imagens anteriores foram recapturadas no Chromium com o código de `61450de` extraído por `git archive` em um diretório temporário. A sessão sintética montou o layout, a barra lateral, o registro e o componente de escopo originais. A captura aguardou fontes e transições e confirmou opacidade final 1. Cada par de antes e depois tem as mesmas dimensões em pixels. As imagens de login documentam uma sessão separada no domínio publicado.

| Verificação local | Resultado observado |
|---|---|
| Fornecedores, Locações e Locais em 360, 768 e 1440 px | Entrada direta e recarga preservaram a rota e o dia. Os três menus couberam na largura do navegador. |
| Estrutura → ficha → Energia → Voltar | A energia recebeu o UUID do ponto e o dia. Voltar reabriu a ficha. Fechar devolveu o foco a “Ficha do ponto” e manteve a busca e a estrutura. |
| Fornecedor de suprimento | Um contexto do navegador cadastrou a empresa. Um segundo contexto encontrou o documento normalizado, reutilizou a entidade, confirmou o autor no histórico e arquivou o cadastro sintético. |
| Links antigos | `fichas`, `refeicoes`, `devolucoes`, `estoque` e `relatorios` levaram ao destino esperado, com a ação, categoria ou âncora aplicável. Recarga e Voltar preservaram os parâmetros de período e a busca na página de origem. |
| Sem calendário configurado | O catálogo abriu com o corte da edição. Iniciar vínculo exigiu escolher a data de responsabilidade. |

A ficha em 360 × 800 mostra o ponto, o operador, a natureza da cobrança comercial e os atalhos para as operações. A listagem de Locações em 1440 × 960 mostra o contratado por item. As imagens usam registros sintéticos no banco local. O teste do link 3D confirmou o destino e o UUID. A interação do marcador dentro de uma sessão institucional publicada requer autenticação no portal. [Ficha do ponto no celular](ficha-do-ponto-360.jpg) · [Locações no desktop](locacoes-1440.jpg)

## Maquete do Mapa Comercial

O painel reutiliza a cena tridimensional do Mapa Comercial. A câmera vertical mantém o norte da planta para cima. A vista abrange os 120 × 90,55 unidades de coordenadas do parque. As consultas autorizadas para a edição devolveram 32 pontos de alimentação e 392 entidades físicas, entre elas 277 lotes, 21 quadras e 94 estruturas ou superfícies. As capturas abaixo mostram a interface local com esses resultados. [Primeira exibição em desktop](mapa-inicial-1440.jpg) · [Ponto da Alameda em 1440 px](mapa-aereo-1440.jpg) · [Ponto da Alameda em 360 px](mapa-aereo-360.jpg)

A comparação foi feita com uma segunda instância local do componente comercial oficial, no mesmo enquadramento, resolução e luz diurna. As duas cenas mostraram as camadas de vegetação periférica, terreno, vias e edificações. A máscara de pixels verdes teve 99,80% de interseção sobre a união na periferia e 99,69% no centro. A diferença absoluta média dos canais RGB ficou em 4,44 e 1,17 numa escala de 0 a 255. O teste de projeção dos quatro cantos também confirmou a orientação e a extensão. [Comparação das duas cenas](maquete-comercial-e-gastronomia.jpg) · [Câmera, materiais, iluminação e métricas regionais](maquete-comparacao.json)

Arrastar, usar a roda do mouse, tocar com dois dedos e navegar pelo teclado mantiveram a câmera fixa. Os controles e rótulos dos pontos permaneceram dentro do canvas pintado. Na mudança de 360 para 1440, 768 e novamente 360 px, os pins aguardaram o ajuste do buffer e voltaram nas posições projetadas. Todos os 32 pontos estavam representados após a estabilização, sem nova consulta cartográfica. Ao voltar da ficha e do link do mapa, o navegador recuperou o mesmo canvas, o contexto WebGL, o enquadramento e a seleção. Sair do módulo liberou o contexto. Em uma sessão com WebGL desativado, a lista continuou localizando os pontos e abrindo a ficha. O ensaio de atualização usou um sinal de revisão local. A entrega de eventos pelo WebSocket publicado e a experiência do mapa completo em contas institucionais distintas dependem dessas sessões.


## Fechamento, acessos e operação

O demonstrativo gerencial usa o mesmo corte de dados das consultas do painel e identifica as fontes por seção. Na jornada registrada, uma comissão recebeu dez vales e devolveu dois. O ponto apresentou oito a R$ 10,55, com R$ 84,40 de crédito. A leitura aprovada acrescentou uma dedução de R$ 7,70 e o acerto fechou em R$ 76,70. Na distribuição, duas saídas e um retorno resultaram em 36 unidades e 40 litros, informados separadamente. [Painel, filtros, jornadas e capturas](painel.md) · [Demonstrativo gerencial de validação](gerencial-fechamento-sintetico.pdf) · [Distribuição de bebidas](bebidas.md)

O login da Gastronomia usa a marca oficial uma vez, com texto azul-marinho sobre o dourado no botão. A composição específica e o formulário estão em `src/pages/LoginPage.tsx`, o tema em `src/styles/login-experience.css` e a regressão em `src/test/loginExperience.test.tsx`. [Login em desktop e celular, contraste e teclado](login.md)

A equipe deve configurar o calendário, as tarifas e vigências de energia e vales, a eventual coparticipação e as apresentações e destinos de bebidas. A abertura já consulta o catálogo comercial de 2028. [Contagens reais, histórico das migrações, acessos e escopo dos testes](banco.md)

Os anexos de 2026 orientaram a distinção entre carteira comercial e acerto por ponto, a separação entre amperagem e verificação, a isenção de energia, a devolução de vales e as conversões de bebidas por embalagem. As abas históricas permaneceram fora do catálogo institucional e dos registros operacionais de 2028.

## Verificação do código

O TypeScript e o build Vite passaram. O Vite emitiu o aviso de tamanho dos pacotes gráficos do mapa. A suíte de Gastronomia, catálogo, apuração e login passou nos 38 testes direcionados. A suíte completa com dois processos e limite de 20 segundos por teste registrou 4.607 aprovações e 87 falhas. Na revisão de origem, foram 4.585 aprovações e as mesmas 87 falhas, conferidas pelos nomes completos dos testes. Na execução com o limite padrão e os navegadores em paralelo, houve também um timeout na seleção comercial do Pavilhão 13. Os seis testes desse arquivo passaram na repetição isolada.

Para reproduzir a operação em navegador, o servidor de revisão usa o arquivo `scripts/gastronomia-operacao/review.vite.config.ts` e escuta em `127.0.0.1:4188`. A variável `GASTRO_PGLITE` aceita o caminho do módulo PGlite (versão verificada 0.6.1). Com o banco descartável recém-iniciado, execute `finance-browser-qa.cjs` e `beverage-browser-qa.cjs` antes de `fechamento-browser-qa.cjs`. Os roteiros usam Chrome com Playwright e aceitam o caminho da instalação em `PLAYWRIGHT_MODULE`. O ensaio do relatório aceita `PDF_PYTHON` com pypdf instalado. Os testes de concorrência e isolamento também foram executados em PostgreSQL nativo 17.12.

O navegador abriu o build de produção local pela rota protegida, passou pelo login da Gastronomia e abriu a autenticação de outra comissão. Após a troca dos arquivos do build, o service worker em funcionamento carregou a nova entrada do portal e a da cena. No domínio público, o HTML ainda identificava a revisão `61450de393eb3809a73a8cc386509884bcc80705` durante esta entrega. O fluxo do projeto continua pela revisão da PR, merge e publicação.
