# Aparência do parque

Comparação local entre a base `4b971b9a` e o renderer com as alterações até `81f5c072`. A Gestão usa sua rota com sessão sintética e o Parque Completo abre o link público em contexto anônimo. As duas rotas recebem respostas locais controladas de inventário. As três poses de controle usam dia, Natural quente, Chrome no Mac M5 e 1366 × 768 pixels CSS. Os recortes conservam um pixel de origem para cada pixel da imagem. As coordenadas, o perfil efetivo, o DPR e os hashes dos JPEGs estão nos manifestos.

## Gestão

![Pastagem, horizonte, copa, cobertura, hachura e interface. Base à esquerda e candidata à direita.](recortes-management.webp)

- **Vista aérea.** O alfa da textura de grama representa densidade de pasto a cada 48 m. A primeira alternativa reduziu o intervalo P90−P10 do canal verde a 6 níveis na janela de controle de 150 × 70 px. O ajuste final recupera a variação do pasto resolvida pelos mipmaps e atenua a variação dos tufos de menor escala. A base mede 26 níveis e a candidata mede 15. As clareiras, o solo exposto e o perímetro de gramado cuidado usam a máscara territorial existente.
- **Vista baixa.** A névoa do Natural quente começa além da distância que abrange o parque inteiro no maior zoom permitido. Na posição do antigo corte do terreno, a diferença absoluta média entre os canais RGB de duas linhas separadas por 6 px cai de 71,8 para 1,3 em uma escala de 0 a 255. A amostra cobre 175 colunas. A transição usa a névoa já presente no render normal.
- **Aproximação.** O material das árvores externas legadas solicitava uma cor por vértice. As geometrias de copa, tronco e base traziam a cor apenas por instância. A multiplicação pelo atributo vazio escurecia a folhagem. A correção recupera a paleta das famílias e a contribuição da luz do sol. Ao redor do perímetro, as geometrias territoriais já coloridas passam a variar suavemente o tom em altura, inclusive nas três distâncias de LOD. O contorno facetado das copas legadas continua visível em aproximação.
- **Edifícios e situação comercial.** Nas coberturas fotografadas, a mesma textura de relevo de zinco produz um reflexo mais difuso e nervuras mais legíveis a baixa altura. A geometria de telhados e fachadas segue o catálogo oficial. No recorte da rua e quadra, a máscara de 4.218 pixels azuis de Vendido e 2.057 dourados de Venda em aberto coincide pixel a pixel. O critério usa os mesmos intervalos RGB nas duas capturas. [Manifesto e medições da Gestão](recortes-management.json)

## Parque Completo

![Detalhes em escala nativa do Parque Completo. Base à esquerda e candidata à direita.](recortes-public.webp)

A pastagem na vista geral conserva variação de tom, com contraste P90−P10 verde de 27 para 14 níveis. Na vista baixa o salto médio de cor entre duas linhas que atravessam o horizonte passa de 57,4 para 6,3 numa escala de 0 a 255. A copa ganha a cor própria da família na mesma posição. A máscara azul no recorte de situação pública coincide nos 1.717 pixels, com a mesma mediana RGB de 73, 129 e 188. A projeção e a legenda seguem as regras da publicação. [Manifesto e medições do Parque Completo](recortes-public.json)

## As duas entradas na candidata

As câmeras coincidem em posição, alvo e campo de visão de 38°. O navegador aplicou HIGH e o mesmo DPR nas seis imagens. O público acrescenta os identificadores e filtros da publicação. A Gestão acrescenta sua barra de navegação e a situação de Venda em aberto. Os cabeçalhos das duas rotas ocupam alturas diferentes; nas capturas completas abaixo é possível comparar a área de cena que sobra em cada interface.

![Comparação simultânea da candidata nas três poses. Gestão à esquerda e Parque Completo à direita.](paridade-rotas.webp)

## Recursos e CPU

O ruído determinístico de solo usa um canal de 8 bits. A amostragem, os 65.536 valores, as coordenadas de mundo e a cadeia de mipmaps permanecem equivalentes. O tamanho teórico do armazenamento dos texels de 256² até 1² passa de 349.524 para 87.381 bytes, uma redução de 75%. O consumo medido pelo driver pode diferir.

As quatro texturas procedurais de pavilhões demoraram 10,43 ms na base e 3,95 ms na candidata em mediana, com 12 pares alternados no Node 24.22.3 no M5. A geração reutiliza a seção de cada fiada de tijolos e o perfil de cada nervura metálica. Os quatro hashes SHA-256 de texels coincidem. O ensaio sintético com buffers de pixels isola CPU e exclui os custos de Canvas 2D, transferência, GPU e apresentação. [Amostras e hashes](pavilion-materials-cpu.json)

A calibração usa as referências arquitetônicas e os registros de material já incorporados, inclusive a escala de 10 cm das nervuras e de 1,60 m da grama de perto. [Referências arquitetônicas](../park-appearance/arquitetura-e-luz.md) [Preparação dos materiais](../park-appearance/materiais.md)
