# Exporural · conferência em produção

Alterações das PRs [#275](https://github.com/leomateus620-pixel/expo-logistics-hub/pull/275), [#276](https://github.com/leomateus620-pixel/expo-logistics-hub/pull/276) e [#277](https://github.com/leomateus620-pixel/expo-logistics-hub/pull/277) publicadas na revisão `09fa5ae53aebf09e5d0a05d03fea62fb1e4fba14`. A publicação pelo Lovable foi conferida na Gestão, no Parque Completo e no link dedicado da Exporural após a recarga dos domínios oficiais.

![Quadras S e R com a mesma escala nas duas colunas](comparacao-fileiras.jpg)

## Tamanho da marca da feira

A tabela informa a maior diferença de diâmetro entre duas marcas exibidas ao mesmo tempo. A medida usa pixels CSS projetados pelo renderizador. A logo conserva a transparência, a orientação e a proporção.

| Mapa | Desktop antes | Desktop depois | Celular antes | Celular depois |
| --- | ---: | ---: | ---: | ---: |
| Parque Completo | 24 px | 0 px | 23 px | 0 px |
| Exporural dedicada | 26 px | 0 px | 21 px | 0 px |
| Gestão | 21 px | 0 px | 24 px | 0 px |

As mesmas poses cobriram vista aérea e inclinada, em três distâncias. As verificações do mapa público incluíram clique e toque no lote S-18 e no vendido R35, a identidade autorizada na ficha, o estado após o gesto e as chamadas realizadas antes da seleção. O celular foi emulado em Chrome a 390 × 844. O desktop usou 1280 × 760. Os números de cada pose estão nas [medições](medicoes.json). As dez âncoras amostradas ficaram dentro dos seus lotes. O desvio do eixo da sequência e a variação de posição da marca ao girar foram zero nas duas quadras. [Fileiras](fileiras.json)

| Superfície | Desktop | Celular |
| --- | --- | --- |
| Parque Completo | [Fileira R69–72](parque-desktop-r69.jpg) · [Quadras R e S](parque-desktop-rs.jpg) · [Emater](parque-desktop-s25.jpg) | [Fileira R69–72](parque-celular-r69.jpg) · [Quadras R e S](parque-celular-rs.jpg) · [Emater](parque-celular-s25.jpg) |
| Gestão | [Fileira R69–72](gestao-desktop-r69.jpg) · [Quadras R e S](gestao-desktop-rs.jpg) · [Emater](gestao-desktop-s25.jpg) | [Fileira R69–72](gestao-celular-r69.jpg) · [Quadras R e S](gestao-celular-rs.jpg) · [Emater](gestao-celular-s25.jpg) |
| Exporural dedicada | [Fileira R69–72](exporural-desktop-r69.jpg) · [Quadras R e S](exporural-desktop-rs.jpg) · [Emater](exporural-desktop-s25.jpg) | [Fileira R69–72](exporural-celular-r69.jpg) · [Quadras R e S](exporural-celular-rs.jpg) · [Emater](exporural-celular-s25.jpg) |

[Parque Completo em zoom distante](parque-desktop-distante.jpg) · [Ficha pública S-18](ficha-s18.jpg) · [Ficha de lote vendido R35](ficha-r35.jpg)

## Espaços cedidos na Gestão

A Dashboard manteve os indicadores e o botão **Acessar** de **Vendas e contratos**. A seção de áreas passa a ocupar o espaço logo após os indicadores. A consulta em **Espaços cedidos** mostra quatro operações e quinze lotes. O detalhe original abriu para Emater Ascar, Palco Semear, Encerramento da Colheita Nacional da Soja e QG da Exporural.

| Operação | Lotes |
| --- | --- |
| Encerramento da Colheita Nacional da Soja | S-18, S-19 e S-20 |
| QG da Exporural | S-24 |
| Espaço Palco Semear | R-69 a R-72 |
| Emater Ascar | S-25, S-26 e V-01 a V-05 |

[Consulta das quatro operações em produção](consulta-na-gestao.json) · [Dashboard anterior](dashboard-anterior.jpg) · [Dashboard publicada](dashboard-publicada.jpg) · [Espaços cedidos em Vendas e contratos](espacos-cedidos.jpg)

O cadastro real conservou dois IDs de cessão para os quatro lotes e quatro eventos de auditoria. A reaplicação em transação de leitura reconheceu os vínculos existentes. O cadastro preservou os 248 pedidos, os 912 lotes vendidos e os 104 em venda aberta. O inventário disponível passou de 482 a 478.

Os 146 testes focados, o build, o TypeScript e os contratos públicos em PostgreSQL isolado passaram. A navegação ponta a ponta em homologação percorreu os três setores e sete pavilhões, a Lista sem WebGL, a retirada de escopo, a troca rápida e a falha de rede. A PR documenta também os quatro workflows com falhas preexistentes.

## Visibilidade efetiva das marcas

O piso dos lotes ocultava a marca em vistas inclinadas. A camada de contexto do link dedicado também aplicava cinza às marcas comerciais autorizadas. A correção preserva a inclinação do piso no teste de profundidade e as cores da marca nas cessões publicadas. Uma edificação que esteja à frente continua podendo encobrir o símbolo.

As leituras abaixo somam as duas resoluções em 48 poses por mapa e incluem a marca Fenasoja e o símbolo de cessão a instituição. Em todas as 777 observações da versão publicada, tanto a largura quanto a altura visíveis coincidiram com a referência com tolerância de um pixel de tela. A referência usa a mesma câmera e a mesma cena, com a marca desenhada sem o teste de profundidade. O cenário WebGL isolado comparou também uma edificação à frente. As 12 combinações desenharam todos os pixels esperados sobre o lote e zero atrás da edificação.

| Superfície | Observações antes / depois | Marcas invisíveis antes / depois | Metades vazias antes / depois | Pixels da referência visíveis depois |
| --- | ---: | ---: | ---: | ---: |
| Parque Completo | 256 / 256 | 72 / 0 | 74 / 0 | 100.0% |
| Exporural dedicada | 261 / 261 | 0 / 0 | 89 / 0 | 99.46% |
| Gestão | 258 / 260 | 54 / 0 | 54 / 0 | 99.59% |

[Pixels por área, pose, símbolo e resolução](pixels.json) · [Cabeçalho em 14 larguras](cabecalho/tamanhos.json) · [Exporural no celular](cabecalho/390-cabecalho.jpg)

## Abertura e navegação

A abertura foi medida na mesma máquina e conexão. A tabela compara uma amostra anterior com três amostras da versão publicada para cada condição. Os tempos e bytes publicados usam a mediana. Toda repetição de cache frio começou com um contexto de navegador novo.

| Dispositivo | Vista | Cache | Antes | Publicado | Intervalo publicado | KiB antes / depois |
| --- | --- | --- | ---: | ---: | ---: | ---: |
| desktop | mapa | frio | 6,77 s | 6,63 s | 5,42–13,90 s | 2064 / 2048 |
| desktop | mapa | quente | 4,88 s | 4,29 s | 4,25–4,77 s | 786 / 756 |
| desktop | lista | frio | 3,01 s | 2,47 s | 2,47–2,48 s | 324 / 339 |
| desktop | lista | quente | 1,98 s | 1,93 s | 1,92–2,40 s | 45 / 44 |
| celular | mapa | frio | 5,97 s | 5,10 s | 5,10–5,65 s | 2064 / 2048 |
| celular | mapa | quente | 4,73 s | 4,59 s | 4,19–4,65 s | 786 / 756 |
| celular | lista | frio | 2,99 s | 2,49 s | 2,47–2,51 s | 324 / 340 |
| celular | lista | quente | 1,92 s | 1,92 s | 1,91–2,41 s | 44 / 44 |

A primeira abertura fria do desktop após o deploy levou 13,90 s. As duas repetições levaram 6,63 s e 5,42 s. O mapa abriu com um canvas e a Lista abriu com zero em todas as medições. Os gestos no parque tiveram intervalo p95 de 16,8 ms no desktop e 16,7 ms no celular emulado. A comparação controlada entre Gestão, Parque Completo e links individuais inclui bytes, cache, recursos WebGL e tempo de gesto. [Comparação no mesmo aparelho e nas mesmas poses](https://github.com/leomateus620-pixel/expo-logistics-hub/blob/09fa5ae53aebf09e5d0a05d03fea62fb1e4fba14/docs/validation/public-park/README.md#verifica%C3%A7%C3%A3o-e-desempenho)

As visitas nos dois formatos de tela abriram o interior e a ficha de módulo dos sete pavilhões, incluindo a recarga por URL no Pavilhão 13. Os 29 testes focados da PR #277, a checagem de tipos, o build e o roteiro de planta, Lista, revogação e troca rápida passaram. A PR registra as falhas que já se reproduziam nas suítes espacial, territorial e Arena.

[Parque no desktop](desktop-visao-geral.jpg) · [Parque no celular](celular-visao-geral.jpg) · [Pavilhão](desktop-pavilhao-publicado.jpg) · [Lista](celular-lista-publicada.jpg) · [Navegação publicada](navegacao-publicada.json) · [Abertura](abertura.json)

[Matriz de escopos, ativação e rollback](https://github.com/leomateus620-pixel/expo-logistics-hub/blob/09fa5ae53aebf09e5d0a05d03fea62fb1e4fba14/docs/validation/public-park/README.md) · [Relação entre os vínculos da Gestão e as alterações visuais](https://github.com/leomateus620-pixel/expo-logistics-hub/blob/09fa5ae53aebf09e5d0a05d03fea62fb1e4fba14/docs/validation/exporural-cessoes/README.md)
