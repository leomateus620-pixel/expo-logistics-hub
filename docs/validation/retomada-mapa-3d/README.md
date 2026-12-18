# Retomada do Mapa Comercial 3D

Comparação local de 18/12/2026 com [main em 95d5b887](https://github.com/leomateus620-pixel/expo-logistics-hub/tree/95d5b887bcbb703724b015fcfaa6de7daea6617f). A árvore Git de `src` na versão final é `c9f618dab381a0b55764d783ccb3c54853d21a90`. Os dados são sintéticos. Não houve venda, modificação de planta ou acesso a contas de produção.

## Demonstração

Cada linha mostra a vista inicial, a interrupção e a volta. Os tempos são medianas de 20 voltas na mesma superfície, em desktop. A linha da Gestão ilustra também o desvio pela Agenda. O percurso cronometrado passa só pelo Portal.

| Percurso | Antes | Durante | Depois |
|---|---|---|---|
| Parque, 82,2 ms | ![Rua Argentina na diagonal](parque-1.jpg) | ![Ficha no P8](parque-2.jpg) | ![Mesma diagonal](parque-3.jpg) |
| Gestão, 40,6 ms | ![Módulo da planta](gestao-1.jpg) | ![Agenda](gestao-2.jpg) | ![Mesmo módulo](gestao-3.jpg) |
| Espaço do Automóvel, 27,3 ms | ![Mapa da área](area-1.jpg) | ![Lista da área](area-2.jpg) | ![Mesmo mapa](area-3.jpg) |

No parque a posição inicial e final foi (10, 31, 44), com alvo (−2,5, 0, 15). Fechar a ficha conservou a posição interna e o alvo. Só o botão de volta saiu da planta. Na Gestão a consulta no P8 sobreviveu à passagem pelo Portal e pela Agenda. Foi possível fechar a ficha e sair da planta em ações distintas.

## Resultados

Chrome 159.0.8154.112 headless, Apple M5 com 16 GB, build de produção Vite e Nitro, RPCs locais sem limitação de banda. Perfil adaptativo diurno, DPR 1, desktop de 1440 × 900 e emulação com toque de 390 × 844 no mesmo computador. Cada par de tempos em ms representa mediana / P95 pelo posto 19 de 20. A janela começa antes de acionar o botão de volta e termina na primeira observação com canvas visível e pronto, sem abertura global, com renderização ativa e controles disponíveis. A versão inicial do instrumento na base não exigia explicitamente controles ativos. Os tempos incluem a automação. Não medem a saída física da GPU.

| Retorno imediato | Total antes | Total depois | Local antes | Local depois | Validação depois |
|---|---:|---:|---:|---:|---:|
| P8 → parque | 924,2 / 949,1 | 82,2 / 90,7 | 917,8 / 943,8 | 70,7 / 80,6 | 10,9 / 13,7 |
| Portal → Gestão | 1131,8 / 1263,3 | 40,6 / 43,8 | 1131,8 / 1263,3 | 39,6 / 42,7 | 0,8 / 1,2 |
| Lista → mapa individual | 13,5 / 23,7 | 27,3 / 50,5 | 13,5 / 23,7 | 24,8 / 44,3 | 3,2 / 7,3 |
| P8 → parque, emulação | — | 81,1 / 135,2 | — | 73,9 / 125,8 | 6,8 / 11,0 |
| Portal → Gestão, emulação | — | 65,5 / 78,5 | — | 64,7 / 77,5 | 0,8 / 1,0 |
| Lista → mapa individual, emulação | — | 28,0 / 126,6 | — | 25,5 / 103,6 | 3,9 / 24,3 |

O custo local é uma estimativa por amostra, descontando a duração observada do manifesto, revisão pública ou consulta de vínculo. Outras chamadas, como a revisão comercial em segundo plano, ficam no total. A rede local é mais rápida que uma conexão real. No link individual a consulta adicional evita reapresentar dados de um link revogado. A comparação foi feita ao longo do desenvolvimento, com nova série da Gestão emulada após corrigir a notificação de tamanho do painel. As séries de referência antecedem as últimas proteções de interface e histórico.

| 20 voltas, desktop | Chamadas observadas durante o retorno, antes → depois | Recriações no ciclo completo de canvas, renderer e contexto, cada | Reinícios do carregador | Maior desvio em px CSS |
|---|---|---:|---:|---:|
| Parque | manifesto 20 → 20, telemetria 40 → 40, inventário 20 → 0, geometria 20 → 0 | 40 → 0 | 40 → 0 | 0 → 0 |
| Gestão | revisão 20 → 20, preferências 20 → 0, escopos da presidência 38 → 0, vínculo 0 → 20 | 20 → 0 | 20 → 0 | 20,26 → 0 |
| Individual | revisão 1 → 20, inventário e geometria 0 → 0 | 0 → 0 | 0 → 0 | 29,55 → 0 |

A contagem de rede vai até 300 ms após a primeira amostra. Não inclui a primeira entrada no P8. Os bytes de transferência registrados, incluindo recursos diferidos, foram 8.725.495 → 23.200 no parque, 32.198 → 878.253 na Gestão e 364 → 7.280 no link. Na Gestão apareceram módulos tardios de iluminação, chuva e hidrologia. Não houve recarga integral do inventário para a revisão estável.

As referências do contêiner, canvas, renderer, contexto, cena, grupo pai, geometria e material da malha com mais vértices se mantiveram no retorno. A comparação usa WeakMap e três pontos projetados em torno do alvo, na primeira amostra e 300 ms depois. A emulação também terminou com desvio máximo zero. Um arrasto após a última volta no desktop alterou a câmera em 38,9 / 19,9 / 21,7 ms respectivamente. No intervalo suspenso medido, Gestão e lista individual produziram zero quadros. A lista produzia 302 antes. O interior do parque continua ativo enquanto está visível.

### Memória e primeira entrada

| Superfície | Heap JS em MiB antes, ciclos 1 / 11 / 20 | Depois, mesmos ciclos | Após coleta, ciclos 1 / 10 / 20 | Listeners após coleta | Programas / texturas / geometrias no ciclo 20 |
|---|---|---|---|---|---|
| Parque | 149 / 138 / 241 | 106 / 121 / 136 | 53 / 58 / 58 | 289 / 291 / 291 | 180 / 115 / 616 |
| Gestão | 240 / 571 / 973 | 160 / 181 / 148 | 66 / 71 / 73 | 786 / 791 / 797 | 300 / 144 / 635 |
| Individual | 100 / 111 / 97 | 93 / 100 / 107 | 52 / 55 / 56 | 272 / 274 / 274 | 133 / 82 / 448 |

A leitura normal usa performance.memory. A série separada força coleta por CDP antes de consultar Runtime e Memory. Heap não equivale à memória de vídeo. Entre os ciclos 10 e 20 os programas na Gestão passaram de 293 para 300, com 144 texturas e 635 geometrias constantes. O pequeno aumento de heap e listeners na Gestão pede observação prolongada. Vinte ciclos não comprovam estabilização definitiva.

Medianas de dez aberturas frias, com contexto novo no mesmo navegador, em ms. Parque 1964 → 2036, Gestão 2286 → 2443, área 1789 → 1921. Repetimos as duas diferenças acima de 5% alternando base e candidata, com dez processos novos de Chrome por versão. Gestão 4090 → 3710 e área 1937 → 1950. A regressão acima de 5% não se repetiu nesse controle. Os protocolos têm custos de inicialização distintos.

## Causas e alterações

Caminhos relativos a `src/features/commercial-map` salvo indicação da raiz.

| Arquivos | Diagnóstico e intervenção |
|---|---|
| `src/routes/-app-routes.tsx`, `src/pages/CommercialMapPage.tsx` | A saída do ramo de rotas desmontava o mapa mesmo com os dados no cache. Agora o mapa pertence à sessão interna, começa sob demanda e fica inerte fora de vista. A volta aguarda vínculo, capabilities e escopo presidencial quando aplicáveis. |
| `hooks/useMapPresence.ts`, `hooks/useWorkspaceHistory.ts`, `CommercialMapPage.tsx` | Observam visibilidade, saída e restauração do documento. Guardam até 24 vistas de consulta na memória por proprietário e entrada, preservam filtros e camadas, isolam os parâmetros da rota e suspendem atalhos e sincronização da dashboard. |
| `components/shell/CommercialMapShell.tsx`, `components/shell/useMapFullscreen.ts`, `components/editor/GeometryEditor.tsx`, `components/editor/LotCreationWorkspace.tsx`, `sales/components/SalesModeLayer.tsx` | Impedem que atalhos, tela cheia e diálogos do mapa capturem a navegação de outros menus. A retomada não repete operações de checkout. |
| `public/park/PublicParkPage.tsx`, `public/park/ParkScene.tsx` | A mudança de destino desmontava a cena e descartava as consultas. Agora o manifesto é consultado a cada destino, a planta usa o mesmo renderer e a cena externa permanece residente. Inventário e geometria têm chaves de revisão distintas. A vista de origem e o foco são recuperados separadamente da vista geral. |
| `components/canvas/CommercialMapCanvas.tsx`, `CommercialMapEnvironment.tsx`, `CommercialPavilionWayfindingLayer.tsx` na mesma pasta | O grupo externo e o material do terreno eram substituídos na troca de planta. Conservam a identidade, com raios de seleção restritos à vista ativa. A restauração cancela movimentos transitórios, aplica lente e alvo e ignora notificações espúrias do painel móvel até um gesto ou redimensionamento. O destino do portal de marcadores permanece estável. |
| `public/PublicAreaMapPage.tsx`, `public/usePublicMapRenderState.ts`, `public/usePublicScopeRevision.ts` | A lista apenas escondia o canvas. Agora pausa o desenho, adia inclusive a sondagem de WebGL na primeira entrada em lista e verifica a revisão antes de voltar a mostrar a área. Mantém a seleção válida e a rolagem. |
| `public/publicNavigation.ts` | Substitui o caminho literal pelo SHA-256 de escopo, credencial e entrada. Remove nomes antigos, valida a forma da pose e expira dados visuais. Sem Web Crypto usa uma chave volátil. O armazenamento da aba recebe somente campos visuais autorizados, sem token, preço ou comprador. |
| `src/test/commercialMapResume.test.tsx`, `scripts/public-park/{browser-common,e2e,resume-links}.cjs`, `scripts/commercial-map-performance/resume.cjs` | Testes de expiração e privacidade, navegação em produção local e instrumentação de identidade, câmera, rede e memória. |

Em até dez minutos de suspensão, uma navegação compatível pode reutilizar o contexto. A aplicação descarta o interior anterior ao trocar de planta. Inatividade prolongada, perda de autorização, troca de proprietário, falha do renderer, nova página ou descarte da aba podem exigir nova preparação. Somente dados visuais mínimos de navegação pública podem sobreviver a recarga. O histórico interno termina com a sessão do mapa. O manifesto, a conferência de vínculo e a revisão pública continuam sendo consultas independentes do cache visual. A persistência de consultas públicas permanece desativada.

## Reprodução

A máquina tinha os binários locais das dependências e Node 24, sem npm ou Bun no PATH. Executados diretamente os scripts correspondentes de package.json. Typecheck e build concluídos. Vitest com 1.226 testes aprovados em 153 arquivos. Uma execução sob carga excedeu o tempo de um teste de presidência. A repetição isolada da suíte completa passou.

Com Chrome e Playwright disponíveis, execute os comandos na raiz. A prévia e o servidor de dados devem permanecer abertos em terminais próprios. Use diretórios de saída novos para cada versão.

```sh
node_modules/.bin/tsc --noEmit
node_modules/.bin/vite build
node_modules/.bin/vitest run --maxWorkers=3
mkdir -p /tmp/retoma/serie
node_modules/.bin/tsx scripts/public-park/fixtures.ts /tmp/retoma/p.json
node_modules/.bin/tsx scripts/commercial-map-performance/review-inventory.ts /tmp/retoma/g.json
node scripts/public-park/preview.cjs .output/public /tmp/retoma/p.json 56448
node_modules/.bin/vite preview --config scripts/preview.config.mjs --host 127.0.0.1 --port 56452
```

```sh
export PARK_PREVIEW_PORT=56452 PARK_CANDIDATE_PORT=56448
export PARK_FIXTURE=/tmp/retoma/p.json PARK_TEST_OUTPUT=/tmp/retoma/e2e
node scripts/public-park/e2e.cjs
node scripts/public-park/resume-links.cjs
for surface in park management espaco-automovel
do
  VERIFY_RESUME=1 node scripts/commercial-map-performance/resume.cjs 56452 /tmp/retoma/serie "$surface" 20 10 > "/tmp/retoma/serie/$surface.log"
done
```

Use o mesmo instrumento sem VERIFY_RESUME para caracterizar a versão anterior. MOBILE=1 ativa emulação. COLLECT_GARBAGE=1 habilita a série separada de coleta. DWELL define o intervalo em ms. O instrumento registra amostras JSON por linha e salva capturas do primeiro ciclo.

Na última repetição em desktop, com as asserções de identidade, repouso e posição ativas, as 60 voltas passaram com desvio zero. Os P95 totais foram 139,7 ms no parque, 159,9 ms na Gestão e 43,7 ms na área. Os locais foram 129,6, 155,7 e 38,5 ms. As quatro áreas individuais passaram em abertura na lista, ficha, suspensão e retorno. A troca de credencial não reabriu a ficha e a revogação retirou o conteúdo.

## Cobertura e limites

- Parque em desktop e emulação, setores externos e P1, P3, P5, P8, P12, P13 e P14 publicados na configuração principal. P7 foi verificado à parte com publicação simulada. Com a geometria atrasada, a sequência Expo Rural → P8 → P12 → exterior preservou a posição e o canvas de origem após as respostas. A suíte inclui retorno pelo histórico, venda simulada, retirada da publicação, perda e restauração do contexto, ausência de WebGL e falha de rede.
- Portal com ausência de 45 s e 5 min teve uma observação exploratória por intervalo em versão intermediária. Registraram 634,6 e 558,7 ms, com a mesma câmera e contexto. A consulta de vínculo consumiu cerca de 2 ms. O custo restante, predominantemente local, excedeu a meta de 250 ms nessas amostras. Não há série suficiente para estimar o P95 prolongado.
- Permanecem sem cobertura completa a combinação de menus, dashboard, Origem dos expositores e durações, todas as combinações de marcador e diretório, duas sessões reais com troca de comissão ou expiração, remoção de lote, revisão física, rotação em aparelho real, pressão de memória, assinaturas e P95 de duração dos quadros em movimento. O retorno em memória não mede recuperação após descarte do documento. Não houve teste em produção.

## Reversão

Fechar a PR antes do merge ou reverter o commit integrado e publicar novamente o frontend. Não há alteração de banco, política de acesso, servidor de produção, dependências ou service worker. A versão anterior ignora as novas chaves visuais.
