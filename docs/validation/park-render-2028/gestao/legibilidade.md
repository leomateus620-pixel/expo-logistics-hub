# Área útil, rótulos e alvos de navegação

A medição em pixels CSS descreve o espaço para a cena e a cobertura do painel indicado. O cabeçalho já está fora do retângulo do canvas. Ícones e nomes que pertencem ao parque continuam dentro dele.

## Gestão

| Viewport e navegador | Área fora do painel recolhido | Área fora do painel aberto | Espaço com painel aberto |
| --- | ---: | ---: | --- |
| 1366 × 768, Chromium | 959.728 px² | 768.768 px² | 1092 × 704 px |
| 1024 × 768, Chromium | 718.960 px² | 528.000 px² | 750 × 704 px |
| 390 × 844, Chromium emulado | 273.780 px² | 38.098 px² | Cerca de 98 px acima do painel |
| 390 × 844, WebKit emulado | 273.774 px² | 38.092 px² | Cerca de 98 px acima do painel |

O painel ocupa 274 px na lateral dos desktops. No celular, o mesmo controle abre uma folha inferior de 658,31 px e sobrepõe a maior parte da cena. Esta é uma limitação observada para enxergar e tocar lotes enquanto a folha está expandida. O controle **Resumir painel do mapa** permite voltar à altura intermediária, e o gesto para baixo também permite recolher a folha. Os dois navegadores móveis emulados abriram o lote por interação no canvas e concluíram a volta do pavilhão. [Continuidade e áreas medidas](continuidade.md)

## Parque Completo

O WebKit emulado registrou canvas de 390 × 737,98 px em retrato e de 844 × 311 px em paisagem. Nas duas orientações o conteúdo coube na largura do viewport. O toque no lote externo e no módulo do pavilhão abriu o UUID esperado. Nas três poses salvas do desktop as entradas de pavilhão exibidas foram 5 na vista aérea, 0 no horizonte e 5 na aproximação, tanto na base como na candidata. [WebKit](../public/webkit-3d.json) [Poses públicas da base](../public/base-poses.json) [Poses públicas da candidata](../public/candidate-poses.json)

| Viewport, Chromium | Cena pública inicial | Com diretório de pavilhões | Com legenda aberta |
| --- | ---: | ---: | ---: |
| 1024 × 768 | 705.536 px² (1024 × 689) | 596.992 px² (1024 × 583) | Legenda integrada ao cabeçalho |
| 390 × 844 | 287.820 px² (390 × 738) | 248.820 px² (390 × 638) | 246.516 px² |

A leitura intersecta o retângulo do canvas com o viewport e desconta a porção ocupada pelos painéis. O diretório ocupa uma faixa acima do mapa. No celular a legenda flutua sobre ele. Estes números descrevem o espaço livre dos painéis identificados, incluindo o restante dos controles usuais da cena.

## Densidade nas três câmeras

As duas revisões produziram as mesmas contagens nas poses fixas abaixo. Gestão a 1366 × 704 px e Parque Completo a 1366 × 695 px, com o mesmo viewport de 1366 × 768. As ruas e quadras contam âncoras dentro do enquadramento que superam o limiar de opacidade do shader e passam a supressão de conflitos da camada. Uma edificação em primeiro plano ainda pode ocultar o texto no teste de profundidade. As placas de lote são as instâncias efetivamente admitidas pela disposição pública. Os marcadores de área e de pavilhão contam controles HTML com retângulo na cena e apresentação ativa.

| Câmera | Gestão, ruas / quadras | Público, ruas | Público, placas de lote | Público, entradas / áreas |
| --- | ---: | ---: | ---: | ---: |
| Vista aérea | 23 / 16 | 23 | 0 | 5 / 0 |
| Horizonte | 21 / 15 | 22 | 1 | 0 / 1 |
| Aproximação dos pavilhões | 12 / 10 | 8 | 18 | 5 / 1 |

As poses acima estavam sem seleção e com o ponteiro fora do mapa. Nelas não havia cartão contextual sobre as ruas e quadras da Gestão. No público, o arranjo apenas ofereceu números do conjunto autorizado que couberam na projeção.

## Movimento e prioridade

O roteiro fez um arco de 0,06 rad e voltou à mesma pose, em sete posições, e depois um arrasto real de 30 × 8 px com dez passos. O arrasto coletou 32 callbacks de animação. Na Gestão, o total de âncoras elegíveis durante o arrasto variou de 22 a 24, com no máximo um ID alterado por amostra. No público, o total de âncoras e controles variou de 33 a 36, com até três alterações por amostra. Nenhum ID saiu e reapareceu no mesmo arrasto. A malha do atlas e o checksum de suas âncoras se mantiveram nas duas rotas. Os retângulos das placas de lote públicas tiveram zero sobreposições nas amostras.

Na repetição dos sete pontos, a Gestão restaurou todos os IDs ativos no ponto inicial. No público, a volta terminou com uma placa de lote adicional, na base e na candidata. A posição final da câmera coincidiu em ambos os testes. O projetor público guarda o estado anterior de encaixe da placa ao decidir a próxima projeção. Esse efeito é distinto de mudar o vínculo comercial do lote. [Amostras da base e da candidata](rotulos.json)

## Sanitários da Cozinha da Soja

O primeiro teste moveu o cursor logo depois de um movimento de câmera e terminou sem tooltip. Em uma sessão específica da candidata, a sonda aguardou a estabilização, projetou o centro da cobertura de E-07 e moveu o ponteiro até x = 716,34 px e y = 415,70 px do viewport. A posição e o alvo da câmera foram idênticos nas duas leituras. Antes do hover havia zero cartões contextuais. Depois, apareceu apenas “Sanitários — Cozinha da Soja”. O clique mudou o cartão de hover para foco, abriu a ficha correspondente e iniciou o enquadramento previsto da estrutura. A ficha e o rótulo conservaram a identificação depois que o ponteiro saiu. Esse teste mede a prioridade na seleção desta entidade. A política de rótulos consolidada está em [useContextualMapLabel.ts](../../../../src/features/commercial-map/hooks/useContextualMapLabel.ts).

As contagens e os gestos vêm de builds locais de produção com instrumentação, Chrome 158 no M5 e fixtures sintéticas. A sequência descreve as escalas e o arco exercitados. A amostra de movimento dura 32 callbacks. Para reproduzir, rode `node scripts/commercial-map-performance/label-review.cjs PORTA_GESTAO PORTA_PUBLICO INVENTARIO SAIDA` com o inventário persistido saneado e os servidores de fixture usados nos outros percursos.

A opção `LABEL_FOCUS_ONLY=1` executa apenas o ensaio de E-07 na Gestão.
