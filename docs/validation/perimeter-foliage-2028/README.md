# Folhagem das bordas e da Exporural

A comparação reproduz as copas esbranquiçadas da [PR #295](https://github.com/leomateus620-pixel/expo-logistics-hub/pull/295) no renderer integrado em `1cb5a318`. O build de QA da base foi reaproveitado de `7932a2c3`, com o mesmo código de renderização nas duas rotas. As imagens da candidata usam `0614139b`. O ensaio percorreu a Gestão autenticada com dados sintéticos e o Parque Completo anônimo com a publicação simulada. Chrome 158 no MacBook Air M5, 1.366 × 768 px CSS, DPR 1 e qualidade HIGH. Cada par usa a mesma câmera, campo de visão e aparência Natural quente.

## Exporural

![A Exporural em vista baixa. As copas sólidas verde-claras da base dão lugar a copas verdes com folhas e forquilhas discerníveis.](exporural.webp)

A projeção dos centros no canvas identificou as 26 árvores altas do estacionamento posterior que aparecem junto à Exporural e nas duas bordas do parque. A correção de cor por instância da PR anterior revelou tons verde-menta muito claros nas faces planas. Na borda leste, a mesma inspeção encontrou 97 árvores menores da camada de ambiente que usavam uma segunda paleta clara.

A candidata reaproveita o atlas da Fenasoja nas duas camadas. As tonalidades vão de verdes fechados a oliva nas folhas iluminadas, com vazios entre os grupos de folhas e troncos afunilados que chegam até a copa. Os dois galhos conduzem aos volumes baixos de folhagem das árvores maiores. A direção segue os verdes, o recorte e a ramificação da referência da Indumóveis. [Recorte em escala de pixels](folhas-e-galhos.webp) · [Bordas oeste e leste](bordas.webp) · [Vista geral e aproximações no Parque Completo](parque-completo.webp)

## Posições e custo de desenho

O inventário autorizado, os 26 centros das árvores altas e os 97 centros das árvores menores coincidiram nas duas revisões. As árvores passam pelos mesmos filtros de implantação e têm o mesmo raio cadastral. A folhagem chega a 76 triângulos por volume das copas altas e 64 por copa na camada menor, ante 80 em cada geometria anterior. A textura de folhas tem o mesmo identificador de recurso nas duas camadas da candidata e atravessou os ciclos LOW → MEDIUM → HIGH → ULTRA → HIGH e a alternância de visibilidade na Gestão.

| Rota e vista | Chamadas nas duas revisões | Triângulos na base | Triângulos na candidata |
| --- | ---: | ---: | ---: |
| Gestão, parque inteiro | 884 | 799.304 | 797.024 |
| Gestão, Exporural | 666 | 563.944 | 563.216 |
| Gestão, borda leste | 799 | 786.002 | 783.722 |
| Parque Completo, parque inteiro | 850 | 629.519 | 627.239 |
| Parque Completo, Exporural | 636 | 476.598 | 475.870 |
| Parque Completo, borda leste | 767 | 619.283 | 617.003 |

Nas cinco poses por rota, as chamadas e a contagem de texturas coincidiram. Na vista geral, o renderer registrou 140 texturas na Gestão e 112 no Parque Completo em cada revisão. O p95 de intervalos de `requestAnimationFrame` ficou entre 16,7 e 16,8 ms nas duas revisões, em três órbitas curtas por vista na Exporural e na borda leste. Nenhum dos 1.728 intervalos passou de 50 ms. A medição descreve a cadência no Mac de teste. Na Gestão, a aparência Clássico apresentou as copas da Exporural e da borda leste. A configuração Natural quente entrou e saiu do modo noturno com as duas camadas prontas e zero perdas de contexto.

## Primeiro uso

Com rede emulada de 8 Mb/s de download, 2 Mb/s de upload e 35 ms de latência, o ensaio de abertura alternou dois pares por condição. Na Gestão, a primeira rotação ficou em 5,14 → 5,15 s. O lote 01 da quadra D e seu preço individual foram resolvidos nas quatro sessões. O clique até a ficha ficou em cerca de 130 ms. No Parque Completo, a primeira rotação ficou em 3,55 → 3,52 s a frio e 1,56 → 1,55 s com cache quente. A seleção por teclado abriu a ficha autorizada nas oito sessões. Essas amostras verificam a continuidade do fluxo nas duas rotas. [Poses, contadores e amostras](medicoes.json)

## Validação

Typecheck e build Vite de produção passaram. O Vitest aprovou 74 de 75 testes nos dez arquivos de vegetação, execução gráfica e cena pública. O teste que falhou sobre os IDs de postes em conflito com vias falhou igualmente ao reexecutar o arquivo na base.
