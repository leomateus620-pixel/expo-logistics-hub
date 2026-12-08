# Entrada pelo Portal e reabertura da Gestão

O teste local integrado segue a entrada autenticada do Portal até a Gestão, gira a câmera, clica no lote 1 da quadra D e observa ficha e preço. Chrome em Mac M5, 1366 × 768, DPR 1 e Natural quente. As revisões comparadas são a base `4b971b9a` e a candidata `7932a2c3`. A sessão e as respostas HTTP PostgREST são sintéticas e os IDs são iguais nas duas revisões. O CDP aplica 8 Mb/s de download, 2 Mb/s de upload e 35 ms de latência aos assets e à API local. Cada execução começa em um processo novo de Chrome. Os caches do sistema e do driver podem persistir.

No cenário imediato, o navegador anuncia economia de dados, que suspende a preparação especulativa. O clique acontece assim que o alvo fica acionável. No cenário preparado, o teste espera os quatro estágios ociosos terminarem antes de clicar no mesmo link. No cenário de recarga, o mapa abre diretamente e atinge o refinamento completo, depois o navegador recarrega a página no mesmo contexto. Assets estáticos usam cache HTTP imutável. A API usa `no-store` e a Gestão revalida o escopo e o inventário. Os intervalos até o gesto incluem o próximo callback de animação após mudança de câmera e incremento do contador do renderer.

## Medições

Cada célula mostra base → candidata. No Portal o ponto zero é o clique real. Na recarga o ponto zero é o início do novo documento. A ficha aparece após um segundo clique em coordenadas projetadas da geometria cadastral.

| Entrada | Pares | Interface do mapa (ms) | Primeiro draw (s) | Carregador fechado (s) | Gesto visível (s) | Gesto → feedback (ms) | Clique no lote → ficha (ms) |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| Portal, clique imediato | 1 | 6 → 10 | 5,99 → 5,90 | 6,04 → 5,93 | **6,10 → 5,99** | 35 → 31 | 146 → 146 |
| Portal, após preparo | 1 | 6 → 4 | 2,15 → 1,89 | 2,18 → 1,92 | **2,25 → 1,99** | 34 → 40 | 128 → 143 |
| Recarga no mesmo contexto | 3 | 202 → 204 | 2,89 → 2,62 | 2,93 → 2,65 | **3,00 → 2,72** | 31 → 30 | 130 → 129 |

As duas entradas pelo Portal têm um único par por cenário. Essas diferenças descrevem as amostras, com precisão limitada para atribuir efeitos pequenos. O intervalo observado até o gesto em **recarga no mesmo contexto** foi 2,96–3,08 s na base e 2,71–2,74 s na candidata. As séries complementam a comparação fria principal. Em cada medição o gesto moveu a câmera, o renderer produziu outro quadro, a ficha abriu, o preço da fixture apareceu e a saúde do contexto foi verificada. [Amostras, escopo e marcos](portal.json)

## Trabalho durante a permanência no Portal

O preparo existente exige usuário, organização e acesso à leitura integral já resolvidos. Com a aba visível, o Portal admite módulos, inventário autorizado, CPU do edifício-sede e arte estática, em sequência. O clique transfere o trabalho em curso para a rota. O navegador também desenha a experiência visual do próprio Portal. As contagens abaixo identificam o canvas específico do Mapa Comercial.

| Entrada | Documento → link visível (s) | Link visível → clique (s) | Documento → gesto no mapa (s) | Transferência até o clique (MB) | Tarefas > 50 ms até o clique | Canvas do mapa antes do clique |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| Portal, clique imediato | 1,33 → 1,34 | 0,03 → 0,40 | 7,47 → 7,73 | 0,56 → 0,66 | 0 → 0 | 0 → 0 |
| Portal, após preparo | 2,35 → 1,35 | 5,87 → 6,03 | 10,48 → 9,38 | 5,74 → 5,74 | 1 → 3 | 0 → 0 |

O total de transferência usa Resource Timing e inclui cabeçalhos estimados pelo Chromium. A API do inventário e os recursos da interface têm subtotais no JSON. As medições usam uma sessão já existente no navegador e incluem a resolução local de organização e capacidades no carregamento do documento.

O preparo ocioso inteiro levou 5,96 → 5,90 s. A importação de módulos ocupou 3,92 → 3,91 s, a consulta de inventário 1,16 → 1,13 s, a preparação de CPU 0,53 → 0,52 s e a arte estática 0,29 → 0,29 s. O intervalo upload → apresentação pertence à rota. Na entrada já preparada, a espera do observador de inventário da rota foi 3 → 3 ms.

## Reentrada no mesmo documento

Em um ensaio sintético separado, o roteiro `startup-matrix.cjs` abriu a cena de diagnóstico, esperou o refinamento, voltou à entrada e abriu novamente a cena na mesma SPA. O navegador usou loopback sem limitação de rede, viewport 1440 × 900, tier HIGH e um par de aberturas. Havia zero canvas no retorno à entrada e um canvas ativo após a segunda montagem nas duas revisões. O segundo clique até o primeiro gesto visível levou 2,02 s na base e 1,63 s na candidata. O primeiro arrasto da segunda montagem mudou a câmera nas duas revisões. O JSON registra o clique, a prontidão, a resposta ao gesto e o refinamento de cada uma.

## Reprodução

Sobre os builds Vite de diagnóstico da mesma revisão, use o arquivo de inventário saneado gerado pelo utilitário de revisão. Substitua PORTA, INVENTARIO e SAIDA por caminhos do ensaio. Cada comando inicia um navegador novo.

```sh
MAP_REVIEW_NETWORK=8mbps MAP_REVIEW_PORTAL=immediate node scripts/commercial-map-performance/management-review.cjs PORTA INVENTARIO SAIDA
MAP_REVIEW_NETWORK=8mbps MAP_REVIEW_PORTAL=prewarmed node scripts/commercial-map-performance/management-review.cjs PORTA INVENTARIO SAIDA
MAP_REVIEW_NETWORK=8mbps MAP_REVIEW_REOPEN=1 node scripts/commercial-map-performance/management-review.cjs PORTA INVENTARIO SAIDA
```

Para reentrada SPA sintética, use `STARTUP_LOCAL_SESSION=1 STARTUP_ROUNDS=1 STARTUP_CASES=reopen STARTUP_TIER=HIGH STARTUP_APPEARANCE=warm-natural STARTUP_PRESENTED_GESTURE=1` com `scripts/commercial-map-performance/startup-matrix.cjs`, configurando `STARTUP_BASE_URL` e `STARTUP_OUTPUT` para a revisão local.
