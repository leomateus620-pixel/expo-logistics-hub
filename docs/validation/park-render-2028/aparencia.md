# Aparência do parque

As três escalas das duas rotas comparam a base `4b971b9a` com a revisão de produto `7932a2c3`. A Gestão usa o mesmo inventário de UUIDs, preços e revisão da série fria. O relatório de cada execução confirma a consulta de preço antes das capturas. A Gestão usa sua rota com sessão sintética e o Parque Completo abre o link público em contexto anônimo. As duas rotas recebem respostas locais controladas de inventário. As três poses de controle usam dia, Natural quente, Chrome no Mac M5 e 1366 × 768 pixels CSS. Os recortes conservam um pixel de origem para cada pixel da imagem. As coordenadas, o perfil efetivo, o DPR e os hashes dos JPEGs estão nos manifestos.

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

## Isolamento gráfico

O ensaio sintético usa a cena de diagnóstico, distinta das duas rotas de integração acima. No Chrome 158.0.8127.108, a GPU Apple M5 executou o mesmo arco de 0,18 rad, com sol fixo, tier MEDIUM, DPR 1 e buffer de 1366 × 704. A fixture contém 1.587 entidades e 1.471 lotes. O experimento chama o renderer diretamente, fora do compositor e dos callbacks do React Three Fiber. Cada condição teve três blocos em ordem invertida no bloco central. Cada bloco descarta quatro quadros e mede 32, com oito consultas de tempo da GPU válidas por bloco. A tabela traz a mediana das três medianas de bloco.

| Condição no laboratório | Draws por quadro | Triângulos | CPU base → candidata (ms) | GPU base → candidata (ms) |
| --- | ---: | ---: | ---: | ---: |
| Cena integral, sombra estática | 490 | 450.669 | 3,4 → 3,9 | 7,04 → 5,19 |
| 16 grupos de árvores ocultos | 472 | 279.983 | 3,4 → 3,8 | 6,17 → 4,76 |
| Sombra recalculada em todo quadro | 817 | 772.929 | 4,4 → 4,4 | 6,86 → 5,61 |

A renovação forçada da sombra acrescentou 327 draws em cada revisão. Os grupos de árvores representaram 170.686 triângulos no arco. O produto segue usando sombra estática nessa condição e exibe as árvores. Com a cena integral, o p95 dos intervalos entre callbacks foi 16,7 ms na base e 16,8 ms na candidata. O tempo de GPU oscilou entre blocos; as medições demonstram o orçamento nessa pose e não isolam o ganho de um material específico entre revisões. O acervo residente observado foi de 657 geometrias nas duas cenas, 117 → 115 texturas e 275 → 273 programas. O raio no pixel da copa identificou o mesh `copas-arvores-comerciais` em ambas. [Medição direta da base](subsystem-base.json) [Medição direta da candidata](subsystem-candidate.json)

## Hachura isolada no buffer de estado

A fixture inicial deixava as quadras bloqueadas. Em um segundo ensaio, o evento oficial de atualização de disponibilidade atribuiu Vendido e Disponível a dois dos quatro grupos intercalados de lotes externos. As demais parcelas mantiveram seu estado. Na mesma câmera, zerar a fase do atributo de status preservou as marcações de perímetro, os símbolos, a rua e os edifícios. O buffer de 1366 × 704 apresentou 6.937 pixels alterados nas duas revisões, com interseção de 6.936 pixels na comparação das máscaras. Em cada revisão o renderer contou os mesmos 493 draws e 455.527 triângulos com a fase ativa e zerada. As duas execuções suplementares coincidiram com testes funcionais na mesma GPU, por isso o resultado usa contagens e cobertura de pixels. [Contagem de pixels](hachura-pixels.json) [Ensaio da base](hatch-base.json) [Ensaio da candidata](hatch-candidate.json)

![Aproximação de uma quadra com a hachura ligada e desligada via atributo na mesma malha.](hachura-isolada.webp)

## Percurso por setor

As seis vistas usam a distribuição de estados do segundo ensaio, os polígonos da fixture e deslocamentos fixos em unidades do mapa. O ensaio conferiu posição, alvo, DPR, tamanho do buffer, tier e saúde do renderer na base e na candidata antes da montagem da prancha.

![Arvoredo, acesso A1, Exporural, quadras D e O e Alameda Gastronômica, na base e na candidata.](setores.webp)

## Como reproduzir o isolamento

Com o build Vite de produção de diagnóstico servido em loopback, substitua PORTA pela porta da revisão. Execute as duas revisões em sequência e compare o JSON e as imagens da subpasta de setores. A variável opcional `PLAYWRIGHT_MODULE` aponta para a instalação local de Playwright.

```sh
node scripts/commercial-map-performance/render-isolation.cjs PORTA /tmp/subsistemas.json
HATCH_QA=1 node scripts/commercial-map-performance/render-isolation.cjs PORTA /tmp/hachuras.json
```
