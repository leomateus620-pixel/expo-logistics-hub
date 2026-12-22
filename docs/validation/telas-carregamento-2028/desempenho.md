# Medições em build de produção

[Relatório visual](README.md) · [120 observações em CSV](amostras.csv)

Comparação de `d945ac25be10` com a branch de revisão. Cada célula apresenta **antes → depois**, em mediana e intervalo mínimo–máximo, com valor único quando as cinco leituras coincidem. Cinco pares por rota e perfil, alternando a ordem das versões. Os vídeos usam uma passagem separada.

## Primeiro conteúdo utilizável

| Destino | Perfil | Tempo em ms | Tarefas longas | Deslocamento de layout |
| --- | --- | --- | --- | --- |
| Portal | frio | 372 (89–691) → 376 (372–394) | 0 → 0 | 0 → 0 |
| Portal | quente | 74 (62–676) → 665 (651–680) | 0 → 0 | 0 → 0 |
| Portal | limitado | 865 (852–967) → 894 (882–982) | 1 → 1 | 0 → 0 |
| Agenda | frio | 418 (401–459) → 420 (413–483) | 0 → 0 | 0,0035 (0–0,0035) → 0,0026 (0,0026–0,0036) |
| Agenda | quente | 370 (357–408) → 372 (358–440) | 0 → 0 | 0 (0–0,0026) → 0 (0–0,0026) |
| Agenda | limitado | 4022 (3999–4189) → 4015 (4009–4177) | 1 (1–3) → 1 (1–4) | 0,0035 → 0,0035 |
| Restaurante e Arena | frio | 141 (125–243) → 733 (725–811) | 0 → 0 | 0 → 0 |
| Restaurante e Arena | quente | 74 (72–118) → 92 (75–692) | 0 → 0 | 0 → 0 |
| Restaurante e Arena | limitado | 3709 (3693–3783) → 3715 (3689–3880) | 1 (1–2) → 1 (1–2) | 0 → 0 |
| Mapa | frio | 2123 (1993–2735) → 2196 (2043–2631) | 2 (1–8) → 6 (3–8) | 0,2606 (0,2604–0,2607) → 0,2606 (0,2605–0,2607) |
| Mapa | quente | 2007 (1856–2467) → 1890 (1855–2463) | 5 (1–7) → 1 (1–7) | 0,2607 (0,2604–0,2607) → 0,2606 (0,2603–0,2607) |
| Mapa | limitado | 10864 (10402–10949) → 10814 (10468–11125) | 8 (7–8) → 8 (8–9) | 0,2607 → 0,2608 |

## Transferência e recursos até o primeiro conteúdo

| Destino | Perfil | JS em KiB | CSS em KiB | Recursos observados | REST visível na rede local |
| --- | --- | --- | --- | --- | --- |
| Portal | frio | 951,4 → 959,7 | 99,3 → 103,0 | 262 → 264 | 10 → 10 |
| Portal | quente | 0,0 → 0,0 | 0,0 → 0,0 | 262 → 264 | 10 → 10 |
| Portal | limitado | 602,6 (602,6–605,6) → 611,3 (611,3–615,5) | 99,3 → 103,0 | 239 (239–245) → 242 (242–248) | 10 → 10 |
| Agenda | frio | 718,9 → 727,2 | 114,4 → 118,1 | 259 → 260 | 6 → 6 |
| Agenda | quente | 0,0 → 0,0 | 0,0 → 0,0 | 259 → 260 | 6 → 6 |
| Agenda | limitado | 718,9 → 727,2 | 114,4 → 118,1 | 259 → 260 | 6 → 6 |
| Restaurante e Arena | frio | 649,5 → 657,3 | 100,8 → 104,5 | 257 → 259 (257–259) | 23 → 23 (22–23) |
| Restaurante e Arena | quente | 0,0 → 0,0 | 0,0 → 0,0 | 257 → 259 | 23 → 23 |
| Restaurante e Arena | limitado | 649,5 → 657,3 | 100,8 → 104,5 | 255 → 257 | 22 → 22 |
| Mapa | frio | 1841,6 → 1850,3 | 137,0 → 140,7 | 405 → 408 | 28 → 28 |
| Mapa | quente | 0,0 → 0,0 | 0,0 → 0,0 | 405 → 408 | 28 → 28 |
| Mapa | limitado | 1841,6 → 1850,3 | 137,0 → 140,7 | 405 → 408 | 28 → 28 |

## Marcos do Mapa Comercial em ms

| Marca de diagnóstico | Frio | Quente | Limitado |
| --- | --- | --- | --- |
| `module-ready` | 147 (136–179) → 162 (143–182) | 125 (98–144) → 95 (89–126) | 4977 (4959–5004) → 5015 (4973–5069) |
| `essential-data:ok` | 510 (491–555) → 538 (509–570) | 496 (212–552) → 480 (469–534) | 5655 (5639–5686) → 5705 (5658–5767) |
| `critical-scene:end` | 1654 (1547–2093) → 1698 (1544–2045) | 1538 (1439–1909) → 1430 (1412–1871) | 9888 (9518–9973) → 9815 (9563–10074) |
| `essential-scene:prepared` | 2025 (1903–2627) → 2096 (1940–2518) | 1912 (1771–2356) → 1799 (1758–2347) | 10643 (10202–10724) → 10589 (10264–10898) |
| `commercial-map-ready` | 2106 (1976–2718) → 2180 (2027–2614) | 1990 (1839–2450) → 1872 (1838–2448) | 10833 (10369–10918) → 10779 (10438–11091) |

## Como reproduzir e interpretar

- Dois builds com o lockfile do projeto, via `npm run build`. A saída Nitro foi servida em portas locais distintas, com gzip para JS, CSS, JSON e SVG e cache HTTP de uma hora. Chrome 159.0.8154.113 headless, 1366 × 768, SwiftShader, mesmo computador, sem service worker. Inventário gerado por `scripts/commercial-map-performance/review-inventory.ts` e sessão fictícia pelo servidor local de `scripts/internal-ground/fixture.cjs`. Hosts externos bloqueados. Acesso aos espaços, calendário e permissões receberam respostas locais.
- Frio usa um contexto novo. Quente é a segunda navegação de documento no mesmo contexto. Essa condição exercita cache HTTP e não equivale a sair do módulo na SPA com o canvas retido. Limitado usa contexto novo, CPU 4× mais lenta, 80 ms de latência, 4 MB/s de download e 1 MB/s de upload pelo protocolo de desenvolvimento do Chrome.
- Entradas diretas autenticadas em `/cronograma-eventos`, `/eventos-restaurante-arena` e `/mapa-comercial`. O relógio parte da navegação. Para o portal, cada visita começa em `/login`, com e-mail de teste digitado a 40 ms por caractere. Só o intervalo a partir do envio conta para o tempo do portal. As transferências contam desde o documento de login.
- A cada quadro de teste foi procurado o primeiro controle de módulo do portal, a linha do tempo da Agenda, o workspace dos espaços ou o canvas com `data-commercial-map-ready=true`, sem carregador de mapa. O resultado registra a primeira presença em DOM, uma aproximação da disponibilidade. A introdução do portal, o restante do histórico e os detalhes posteriores do parque continuam independentes. Cliques foram verificados em passagens funcionais distintas.
- O CSV inclui `submit`, `ready` e `fcp` relativos ao documento em ms. `ms` é a diferença entre a prontidão e o envio quando há formulário. JS e CSS somam `transferSize` em bytes para recursos que começaram até a prontidão e foram observados até a coleta logo depois. Recursos servidos do cache podem contar como zero bytes. O total de recursos inclui cache e tentativas externas bloqueadas. A coluna REST conta entradas de Resource Timing com `/rest/v1/`. Respostas sintéticas em memória ficam fora dessa contagem.
- Um PerformanceObserver coletou tarefas longas e deslocamentos sem entrada recente no período medido. A soma de deslocamentos é da abertura, não uma medição de campo da sessão inteira. A classe `commercial-map-module__content` muda de y = 64 para 69 quando as ações do cabeçalho são montadas em ambas as revisões. Esse deslocamento preexistente responde por cerca de 0,2603 no desktop.

## O que variou

O build gerou novos arquivos compartilhados locais. Em cache frio, a diferença ficou entre 7,8 e 8,7 KiB de JS e em torno de 3,7 KiB de CSS. O total de recursos observados variou de um a três a mais na mediana fria. Não foram acrescentadas fontes, imagens externas, chamadas de API ou bibliotecas de animação. A assinatura de notificações já existente nos espaços pode aparecer antes ou depois do corte de medição durante a resolução da área inicial.

**Investiguei duas diferenças importantes na rede local sem latência adicionada.** No login com cache, a mediana passou de 74 para 665 ms. Na entrada fria de Restaurante e Arena, passou de 141 para 733 ms. A revisão anterior também exibiu esperas próximas de 670 ms em parte dos logins. Não há espera mínima no aplicativo.

Um registro independente dos agendamentos mostrou o mesmo código de `client-CmTbct8U.js` nas duas versões. Na passagem de 729 ms dos espaços, o JS da página já tinha chegado aos 103 ms. Aos 129 e 408 ms, o agendador do React marcou tentativas de commit de Suspense com cerca de 277 e 298 ms, no trecho identificado por `Throttled`. A consulta dos espaços começou aos 713 ms. Os agendamentos também aparecem no original, mas uma atualização pode liberar a tela antes. Em ensaios locais removendo arte da verificação e da rota apenas em memória, a duração de cerca de 730 ms continuou ocorrendo. Remover só a animação CSS também não eliminou a variação. Uma segunda série de cinco logins quentes com observação das trocas de DOM e 950 ms entre a exibição do formulário e seu preenchimento mediu 65 ms antes e 73 ms depois.

### Controle com 20 ms de latência

Repeti as duas rotas em cinco pares por perfil com 20 ms de latência, 11 MB/s de download, 4 MB/s de upload e CPU normal. Os valores abaixo também são medianas e intervalos em ms. [Amostras do controle](controle.csv)

| Destino | Cache | Antes | Depois |
| --- | --- | --- | --- |
| Portal | Frio | 448 (446–449) | 453 (438–456) |
| Portal | Quente | 129 (124–132) | 130 (129–135) |
| Restaurante e Arena | Frio | 1.328 (1.326–1.350) | 1.335 (1.318–1.343) |
| Restaurante e Arena | Quente | 253 (240–254) | 253 (241–271) |

O efeito de cerca de 600 ms foi repetível na primeira série e não se repetiu no controle de 20 ms nem no perfil limitado. Os resultados não isolam uma causa única nem comprovam ganho de velocidade. Não alterei os limites de Suspense, a ordem de importação, as permissões ou o agendador para interferir nos tempos. Recomenda-se acompanhar a distribuição do tempo de entrada após o fluxo normal de revisão.
