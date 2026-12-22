# FENASOJA 2028 · Abertura do mapa, do portal e das agendas

[Ver as quatro transições em velocidade real](aberturas.mp4) · [Medições pareadas](desempenho.md) · [Amostras por execução](amostras.csv) · [Quadros das transições](quadros.jpg)

A referência é a revisão `d945ac25be10`. Os vídeos e as capturas são da aplicação compilada no Chrome, com conta de teste, inventário local e respostas simuladas. A gravação de nove segundos começa após o envio do formulário. Há cortes entre rotas, sem acelerar, desacelerar ou segurar quadros. Para registrar as duas fases de cada agenda, o servidor de teste respondeu mais devagar. O código do aplicativo não recebe essa configuração.

## Comparação visual

| Entrada | Antes, 1366 × 768 | Depois, 1366 × 768 | Antes, 390 × 844 | Depois, 390 × 844 |
| --- | --- | --- | --- | --- |
| Mapa | ![Mapa original](before-map-1366.jpg) | ![Mapa com as linhas de plantio](after-map-1366.jpg) | ![Mapa original no celular](before-map-390.jpg) | ![Mapa no celular](after-map-390.jpg) |
| Portal | ![Espera do portal](before-portal-1366.jpg) | ![Horizonte do portal](after-portal-1366.jpg) | ![Portal original no celular](before-portal-390.jpg) | ![Portal no celular](after-portal-390.jpg) |
| Agenda FENASOJA | ![Espera da agenda](before-agenda-1366.jpg) | ![Do calendário à linha do tempo](after-agenda-1366.jpg) | ![Agenda original no celular](before-agenda-390.jpg) | ![Agenda no celular](after-agenda-390.jpg) |
| Eventos em consulta | ![Esqueleto anterior](before-agenda-1366-data.jpg) | ![Três posições reservadas](after-agenda-1366-data.jpg) | ![Esqueleto original no celular](before-agenda-390-data.jpg) | ![Filtros e linha do tempo](after-agenda-390-data.jpg) |
| Restaurante e Arena | ![Espera dos espaços](before-venue-1366.jpg) | ![Elevação da Arena](after-venue-1366.jpg) | ![Espaços no celular antes](before-venue-390.jpg) | ![Espaços no celular depois](after-venue-390.jpg) |
| Programação em consulta | ![Consulta original](before-venue-1366-data.jpg) | ![Porta aberta](after-venue-1366-data.jpg) | ![Consulta original no celular](before-venue-390-data.jpg) | ![Consulta no celular](after-venue-390-data.jpg) |

Os comparativos de rota usam a mesma interceptação local de resposta dos arquivos de página e de canvas por 750 ms, com captura cerca de 220 ms depois de o estado aparecer. Essa interceptação é exclusiva das fotos. Os dados de desempenho foram medidos separadamente.

[Calendário em consulta](agenda-calendar.jpg) · [Painel em consulta](agenda-overview.jpg) · [Acesso direto ao Restaurante](venue-restaurante.jpg) · [Acesso direto à Arena](venue-arena.jpg)

## O que causava cada troca

| Rota e condição | Componente e região | Registro anterior | O que assume em seguida |
| --- | --- | --- | --- |
| Primeiro documento, ainda sem `data-app-ready` | `#boot-fallback`, janela | Círculo solitário por cerca de 2,5 s no perfil limitado do login | Cliente e verificação de sessão. O CSS inicial agora desenha o símbolo e o nome |
| `/login`, confirmação e troca de escopo | Botão local, `AuthStatus`, `SessionScope` e `Navigate` | Botão, quadro claro e intervalo sem identificação na navegação | Mensagem do destino no mesmo horizonte até o roteamento |
| `/portal`, página pendente, depois acessos | `RouteFallback` e `CommissionPortalPage`, janela | Indicador genérico em 40 vh, seguido de texto em fundo claro | Abertura do portão, mesma cena em repouso, depois o portal com a Alvorada |
| `/mapa-comercial`, permissões, preferências, dados e renderizador | `CommercialMapBootLoader`, janela ou área 3D | Troca de fundo a partir do indicador de organização e percentual de 11 px | Planta original sobre o campo, marca de prontidão e canvas utilizável |
| `/cronograma-eventos`, código e coleção vazia em consulta | `CronogramaRouteLoading` e `CronogramaTimelineSkeleton`, abaixo da barra | Cartão escuro, depois retângulos genéricos | Calendário, espaço reservado conforme a vista e eventos |
| `/eventos-restaurante-arena`, código e `operations.isLoading` | `VenueRouteLoading` e `VenueWorkspace`, dentro do módulo | Dois indicadores em fundos e alturas diferentes | Mesmo edifício com a entrada acesa, depois a programação |

No registro limitado do portal anterior, entre 3.398 e 3.535 ms desde a navegação não havia texto de estado detectável. Na nova execução a sessão aparece aos 3.137 ms, a mensagem do portal aos 3.259 ms e os primeiros controles aos 4.006 ms. O quadro do formulário pode desaparecer antes de o destino terminar de carregar. A mensagem acompanha o `Navigate` existente. O botão Entrar conserva seu indicador e suas correções locais.

## Matriz de estados

| Superfície | Verificação | Resultado |
| --- | --- | --- |
| Mapa e régua | Marcas individuais, simultâneas, em cache e fora de ordem, `force`, erro e recuperação | 0, 23, 55, 85 e 100% correspondem à soma dos pesos já existentes. Também foi verificado 62% fora de ordem. O valor visível e `aria-valuenow` são síncronos. O último quadro pode ser omitido |
| Mapa demorado | Relógio de teste, mapa inativo e retomado, falha, clique e teclado | O valor fica fixo durante a demora. Só há “Tentar novamente” quando permitido. “Abrir lista” foi retirado de toda a espera por solicitação posterior. A lista segue em Gestão e no aviso de falha do renderizador já apresentado |
| Mapa aberto | Acesso pela rota de gestão, alternância entre lista e mapa e retorno ao portal | Sem botão de lista no carregador. O canvas retido fica inerte ao sair. O mecanismo de recuperação, o temporizador de demora e a política de tentativas continuam os originais |
| Portal | Login válido, senha incorreta e correção, sessão ativa, expiração, falha de verificação e nova tentativa | Fluxos de correção acessíveis. Verificação não mostra dados da conta. Pular animação continua funcionando. Saudação, liberação do histórico, `modulesLoading` e `usePortalReady` permanecem com seus donos |
| Link e sessão | Login por `/login/eventos-restaurante-arena`, destinos diretos com sessão e link anônimo para Arena | A entrada pelo login do módulo abre Restaurante. Com sessão, os dois espaços abrem diretamente. **Limite herdado** · ao entrar por `/eventos-restaurante-arena/arena/agenda` sem sessão e autenticar em `/login`, o destino observado foi `/portal` nas duas revisões. Redirecionamentos foram preservados |
| Agenda FENASOJA | Linha do tempo, calendário, painel, detalhe do evento e volta, coleção vazia e perfil sem acesso | Cabeçalho e filtros ficam disponíveis durante a consulta. O teste de atualização mantém o evento anterior visível e recebe o título atualizado. O carregador de workspace foi exercitado isoladamente |
| Restaurante e Arena | Entrada comum, links diretos, troca entre áreas, histórico, consulta lenta, falha e nova tentativa, perfil sem acesso | A área de espera se mantém em y = 73 com 695 px de altura no desktop e y = 109 com 735 px no celular. A segunda montagem usa a pose estável |
| Ciclos de navegação | Cinco voltas pelo portal para cada um dos três módulos na mesma página | Após cada retorno sobraram zero telas de espera, animações dos carregadores ou observadores de visibilidade dessas telas. O primeiro clique de retorno funcionou |
| Movimento e foco | Chrome com redução de movimento, cores forçadas, navegação com Tab, Enter e toque emulado | Nas cenas isoladas houve zero animações com redução ativa. O mapa inativo pausa a decoração. A ação de nova tentativa mede 44 px de altura, recebe contorno de foco e pode ser alcançada por rolagem em paisagem |

[Marcos visuais do mapa e falha simulada](mapa-estados.jpg) · [Alto contraste a 100%](contraste.png)

### Alcance

Com a conta de teste, os caminhos de ExpoRural, Indústria, Comércio e Serviços e Espaço Automóvel passaram pelo redirecionamento autorizado para o mapa completo. A entrada por `/login/mapa-comercial` também abriu o canvas. O carregador do mapa aparece também nos caminhos protegidos de comissões, nas preferências gerenciadas e na espera do renderizador. O host do parque público usa seus próprios componentes. As páginas públicas, seus links, a cena 3D, o modelo de vendas, a autenticação e as consultas continuam inalterados.

O indicador institucional curto acompanha os usos existentes de `Suspended`. Inclui o retorno OAuth, áreas, equipes, Equipe IA, administração, comissões e páginas legadas de logística como dashboard, veículos, carrinhos, transportes, hóspedes, agenda, checklist, equipe, escala, despesas, emissões, configurações e relatórios. Os caminhos de desenvolvimento que usam esse componente herdam a mesma apresentação. Esse inventário vem da árvore de rotas. O controle de sessão e os guardas de organização, permissão e módulo usam o horizonte. A Contagem Oficial mantém o rótulo passado pela sua rota. Os indicadores de salvamento, atualização de um item, auditoria, envio e saída continuam locais.

### Condições e limites

- Chrome headless em macOS, WebGL por software e Playwright com dados fictícios. Desktop e celular emulados. Nenhum teste em aparelho físico ou com uma conta de produção.
- Quadros revisados a 25 fps, inclusive primeira pintura, aproximadamente 150 e 400 ms, 1 s e saída quando a espera chegou a esses pontos. As ilustrações não dependem de imagem remota, fonte baixada ou conclusão de uma animação.
- Componentes isolados em 360 × 800, 390 × 844, 844 × 390, 768 × 1024, 1366 × 768 e 1920 × 1080. Ampliação de 200% aproximada com área de 683 × 384 e escala 2. No ensaio adicional de apenas 180 px de largura útil, o mínimo global de 320 px do documento exige rolagem horizontal no portal e nas agendas. A regra global não foi alterada.
- A gravação mostra a sequência real das rotas com respostas controladas. A montagem de estados do mapa injeta as marcas pelos métodos de diagnóstico no ensaio isolado. Não há tempo mínimo, cálculo por relógio, contagem de porcentagem ou espera por `animationend`. A transição de 180 ms da régua pode ser interrompida.

### Testes

- `npm run typecheck` e `npm run build` concluídos.
- `npm test` passou com 1.310 testes em 159 arquivos. O recorte de regressão passou com 93 testes em oito arquivos, incluindo [a suíte das novas telas](../../../src/test/loadingScenes.test.tsx).
- ESLint nos arquivos novos de apresentação, na suíte, em `AuthStatus` e no carregador do mapa passou sem erros. Permanece o aviso de Fast Refresh sobre a exportação de `commercialMapBootProgress` no mesmo arquivo do componente.
- [Teste de atualização da Agenda](../../../scripts/loading-scenes/agenda-refresh.cjs) aprovado com uma prévia local. Para repetir, disponibilize Playwright e Chrome e execute `PREVIEW_URL=http://127.0.0.1:8080 node scripts/loading-scenes/agenda-refresh.cjs` com a aplicação local em execução. Nenhum evento real é lido ou alterado.

## Referências de movimento e custo

- [affectUI](https://github.com/flohoeller/affectui) orientou a distinção entre etapa atual, demora e falha do mapa. [Konva](https://github.com/konvajs/konva), [Two.js](https://github.com/jonobr1/two.js) e [LUME](https://github.com/lume/lume) orientaram a separação dos planos, as curvas agrupadas e a perspectiva das fileiras de plantio.
- [Motion](https://github.com/motiondivision/motion), [Shifty](https://github.com/jeremyckahn/shifty) e [TweenJS](https://github.com/CreateJS/TweenJS) serviram de referência para desaceleração curta e interrupção imediata. O arquivo de Motion já presente no build ocupa 38,86 kB ou 14,73 kB com gzip. Nenhuma espera nova importa esse pacote.
- [Anime.js](https://github.com/juliangarnier/anime) e [Manim](https://github.com/ManimCommunity/manim) inspiraram a entrada escalonada dos blocos e o sublinhado que vira eixo da Agenda. [Lottie Web](https://github.com/airbnb/lottie-web) e [Motion Canvas](https://github.com/motion-canvas/motion-canvas) orientaram as camadas do horizonte e a pose comum da cobertura nas duas esperas dos espaços.
- [Remotion Skills](https://github.com/remotion-dev/skills) serviu de referência para a revisão por quadros e [Libraries.dev](https://github.com/Jakubantalik/Libraries.dev) para escala tipográfica e microinterações. [gifenc](https://github.com/mattdesl/gifenc) foi avaliado para a prévia. A gravação foi montada com FFmpeg fora da aplicação.

As ideias foram redesenhadas em CSS e SVG. Foi considerada a licença MIT indicada em projetos como Motion, Anime.js e Two.js. Repositórios com termos distintos para modelos, conteúdo ou ferramentas não foram tratados como uma licença geral de redistribuição. Não se incorporaram código, modelos, ilustrações ou runtimes dessas referências.
