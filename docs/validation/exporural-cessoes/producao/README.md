# Exporural · conferência em produção

PR [#275](https://github.com/leomateus620-pixel/expo-logistics-hub/pull/275) integrada na revisão `66b109dc5754a99ba7e8c10d6015483e0ed027e4`. A publicação pelo Lovable foi conferida na Gestão, no Parque Completo e no link dedicado da Exporural após a recarga dos domínios oficiais.

## Tamanho da marca da feira

A tabela informa a maior diferença de diâmetro entre duas marcas exibidas ao mesmo tempo. A medida usa pixels CSS projetados pelo renderizador. A logo conserva a transparência, a orientação e a proporção.

| Mapa | Desktop antes | Desktop depois | Celular antes | Celular depois |
| --- | ---: | ---: | ---: | ---: |
| Parque Completo | 24 px | 0 px | 23 px | 0 px |
| Exporural dedicada | 26 px | 0 px | 21 px | 0 px |
| Gestão | 21 px | 0 px | 24 px | 0 px |

As mesmas poses cobriram vista aérea e inclinada, em três distâncias. As verificações do mapa público incluíram clique e toque no lote S-18 e no vendido R35, a identidade autorizada na ficha, o estado após o gesto e as chamadas realizadas antes da seleção. Nas fileiras R-69 a R-72 e S-18 a S-20, a distância máxima ao eixo passou, respectivamente, de 1,364 e 1,843 unidades cartográficas a menos de 0,0001. Os dez marcadores conferidos, inclusive S-24 e as cessões da Emater em S-25 e S-26, ficaram dentro dos próprios lotes em todas as poses. [Conferência geométrica por mapa](fileiras.json)

O celular foi emulado em Chrome a 390 × 844. O desktop usou 1280 × 760. Os números de cada pose estão nas [medições](medicoes.json).

| Superfície | Desktop | Celular |
| --- | --- | --- |
| Parque Completo | [Fileira R69–72](parque-desktop-r69.jpg) · [Quadras R e S](parque-desktop-rs.jpg) · [Emater](parque-desktop-s25.jpg) | [Fileira R69–72](parque-celular-r69.jpg) · [Quadras R e S](parque-celular-rs.jpg) · [Emater](parque-celular-s25.jpg) |
| Gestão | [Fileira R69–72](gestao-desktop-r69.jpg) · [Quadras R e S](gestao-desktop-rs.jpg) · [Emater](gestao-desktop-s25.jpg) | [Fileira R69–72](gestao-celular-r69.jpg) · [Quadras R e S](gestao-celular-rs.jpg) · [Emater](gestao-celular-s25.jpg) |
| Exporural dedicada | [Fileira R69–72](exporural-desktop-r69.jpg) · [Quadras R e S](exporural-desktop-rs.jpg) · [Emater](exporural-desktop-s25.jpg) | [Fileira R69–72](exporural-celular-r69.jpg) · [Quadras R e S](exporural-celular-rs.jpg) · [Emater](exporural-celular-s25.jpg) |

[Parque Completo em zoom distante](parque-desktop-distante.jpg) · [Ficha pública S-18](ficha-s18.jpg) · [Ficha de lote vendido R35](ficha-r35.jpg)

## Espaços cedidos na Gestão

A Dashboard manteve os indicadores e o botão **Acessar** de **Vendas e contratos**. A seção de áreas passa a ocupar o espaço logo após os indicadores. A consulta em **Espaços cedidos** mostra quatro operações e quinze lotes. O clique em cada um dos quatro novos lotes no mapa da Gestão abriu a ficha da quadra S com as cores e a destinação aprovadas. [Fichas e consulta na Gestão](consulta-na-gestao.json) O detalhe original abriu para Emater Ascar, Palco Semear, Encerramento da Colheita Nacional da Soja e QG da Exporural.

| Operação | Lotes |
| --- | --- |
| Encerramento da Colheita Nacional da Soja | S-18, S-19 e S-20 |
| QG da Exporural | S-24 |
| Espaço Palco Semear | R-69 a R-72 |
| Emater Ascar | S-25, S-26 e V-01 a V-05 |

[Dashboard anterior](dashboard-anterior.jpg) · [Dashboard publicada](dashboard-publicada.jpg) · [Espaços cedidos em Vendas e contratos](espacos-cedidos.jpg)

O cadastro real conservou dois IDs de cessão para os quatro lotes e quatro eventos de auditoria. A reaplicação em transação de leitura reconheceu os vínculos existentes. O cadastro preservou os 248 pedidos, os 912 lotes vendidos e os 104 em venda aberta. O inventário disponível passou de 482 a 478.

Os 146 testes focados, o build, o TypeScript e os contratos públicos em PostgreSQL isolado passaram. A navegação ponta a ponta em homologação percorreu os três setores e sete pavilhões, a Lista sem WebGL, a retirada de escopo, a troca rápida e a falha de rede. A PR documenta também os quatro workflows com falhas preexistentes.

## Abertura no domínio público

Na coleta com cache frio, o Parque Completo no desktop transferiu 2.113.609 bytes na versão anterior e 1.901.173 na publicada. O tempo até o primeiro mapa utilizável foi de 6,77 s e 7,28 s, respectivamente. No celular emulado, os tempos foram 5,98 s e 5,83 s. Cada combinação foi medida uma vez na rede disponível. A Lista abriu com zero canvases nos oito carregamentos. [Bytes e tempos com cache frio e quente](abertura.json)

## Navegação no parque publicado

Conferidos nos dois tamanhos de tela os três setores em Lista, os sete pavilhões com planta pronta e a abertura de uma ficha de módulo por pavilhão. A recarga direta também foi exercitada no Pavilhão 13. [Contagens e fichas por pavilhão](navegacao-publicada.json)

| Vista em produção | Desktop | Celular emulado |
| --- | --- | --- |
| Parque inteiro | [Desktop](desktop-visao-geral.jpg) | [Celular](celular-visao-geral.jpg) |
| Pavilhão 13 | [Desktop](desktop-pavilhao-publicado.jpg) | [Celular](celular-pavilhao-publicado.jpg) |
| Lista da Exporural | [Desktop](desktop-lista-publicada.jpg) | [Celular](celular-lista-publicada.jpg) |
