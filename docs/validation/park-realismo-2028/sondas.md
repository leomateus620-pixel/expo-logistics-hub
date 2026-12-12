# Controles fora das séries principais

As medições abaixo usam o mesmo M5. Há uma observação por condição de Portal e toque. Os tempos em ms mostram a ordem de grandeza. A amostra não sustenta inferência de ganho. [Valores dos controles](sondas.json) e [resultados funcionais](controles.json).

## Portal da Gestão

Clique imediato simula economia de dados. A entrada preparada aguarda a marca de conclusão da preparação. Nenhum canvas de mapa estava montado no Portal. Os bytes são transferSize de recursos concluídos, excluindo HTML. A coluna anterior ao clique inclui o próprio Portal. O excesso sobre a entrada imediata estima o tráfego que poderia ficar sem uso se a pessoa não entrasse.

| Entrada | Versão | Link visível | Clique desde navegação | Bytes antes | Bytes entre clique e gesto | Clique → gesto | Clique → fila visual |
|---|---|---:|---:|---:|---:|---:|---:|
| Imediata | Base | 1.849,3 | 1.924,4 | 659.078 | 4.553.152 | 6.098,0 | 16.176,7 |
| Imediata | Candidata | 1.337,9 | 1.593,0 | 659.102 | 4.554.847 | 5.568,5 | 13.527,2 |
| Preparada | Base | 1.344,3 | 7.375,7 | 5.736.940 | 18.800 | 1.929,6 | 12.291,6 |
| Preparada | Candidata | 1.840,2 | 7.593,5 | 5.738.659 | 19.122 | 1.409,7 | 11.271,8 |

## Parque Completo com toque emulado

Chrome com CPU desacelerada 3×, pinça CDP, toque em polígono autorizado e viewport de 390 × 844. A GPU continua sendo a do M5.

| Cache | Versão | Perfil | Buffer | Entrada → pinça | Pressão → quadro | Toque → ficha |
|---|---|---|---|---:|---:|---:|
| Frio | Base | HIGH | 390 × 738 | 5.260,9 | 64,8 | 74,6 |
| Quente | Base | HIGH | 390 × 738 | 3.066,1 | 65,6 | 72,5 |
| Frio | Candidata | HIGH | 390 × 738 | 5.092,7 | 59,6 | 85,5 |
| Quente | Candidata | HIGH | 390 × 738 | 2.782,2 | 65,2 | 70,7 |

## Desenho isolado por perfil

Três blocos de 32 desenhos diretos de um arco curto por condição, com sol estático. Nas colunas há medianas das medianas por bloco. CPU mede submissão. GPU usa consultas assíncronas válidas, exclui blocos com disjoint e aparece em ms. Forçar o recálculo da sombra é uma prova de custo. Esconder os grupos de árvores deixa os demais elementos da cena. Nenhuma das duas coisas faz parte do produto. Não inclui callbacks React Three Fiber ou compositor.

| Perfil | Versão | Buffer | Chamadas | Sem grupos de árvores | Sombra forçada | Triângulos | CPU | GPU | GPU sem árvores | GPU com sombra forçada |
|---|---|---|---:|---:|---:|---:|---:|---:|---:|---:|
| LOW | Base | 1366 × 704 | 490 | 472 | 813 | 449.941 | 3,90 | 5,03 | 4,09 | 4,44 |
| LOW | Candidata | 1366 × 704 | 490 | 472 | 813 | 449.941 | 3,60 | 4,73 | 4,18 | 5,99 |
| MEDIUM | Base | 1366 × 704 | 490 | 472 | 817 | 449.941 | 4,00 | 6,45 | 4,70 | 13,20 |
| MEDIUM | Candidata | 1366 × 704 | 490 | 472 | 817 | 449.941 | 3,70 | 6,45 | 5,29 | 7,42 |
| HIGH | Base | 1366 × 704 | 490 | 472 | 820 | 449.941 | 3,50 | 5,10 | 4,12 | 9,22 |
| HIGH | Candidata | 1366 × 704 | 490 | 472 | 820 | 449.941 | 3,70 | 5,56 | 4,42 | 9,96 |
| ULTRA | Base | 1366 × 704 | 490 | 472 | 820 | 449.941 | 3,60 | 5,23 | 4,11 | 11,06 |
| ULTRA | Candidata | 1366 × 704 | 490 | 472 | 820 | 449.941 | 4,10 | 5,60 | 4,31 | 10,79 |

## Caminho público a frio

Medianas de dez aberturas. O catálogo e a geometria começam depois do manifesto e podem avançar juntos. A última coluna é o fim da resposta do detalhe autorizado menos o início dessa requisição, depois do gesto.

| Versão | Manifesto início / fim | Inventário início / fim | Geometria início / fim | Montagem concluída | Detalhe sob demanda |
|---|---:|---:|---:|---:|---:|
| Base | 962,0 / 1.004,3 | 1.005,9 / 1.072,4 | 1.006,1 / 1.116,8 | 2.951,6 | 45,4 |
| Candidata | 944,1 / 986,8 | 988,5 / 1.052,3 | 988,7 / 1.101,4 | 2.933,1 | 45,4 |

## Repetição de GPU com ordem invertida

As medianas de GPU da primeira série ficaram um pouco maiores na candidata em HIGH e ULTRA. Repetimos os dois perfis com a base primeiro. A tabela compara os blocos completos de cada sequência. Os números em ms são medianas das medianas de cada bloco com timer válido.

| Perfil | Base primeira série | Candidata primeira série | Base repetição | Candidata repetição | Base combinada | Candidata combinada |
|---|---:|---:|---:|---:|---:|---:|
| HIGH | 5,10 | 5,56 | 5,52 | 5,52 | 5,20 | 5,55 |
| ULTRA | 5,23 | 5,60 | 5,37 | 5,67 | 5,35 | 5,63 |


A combinação indica um custo adicional de 0,35 ms em HIGH e de 0,28 ms em ULTRA nesse arco. Os blocos se sobrepõem e a repetição de HIGH empatou. Em ULTRA o custo extra apareceu nas duas séries. As leituras de céu e o trabalho por fragmento das superfícies são candidatos a esse custo. O teste não separou essas duas causas. A redução da sobreposição das folhas não comprova economia da cena inteira. O intervalo p95 do percurso integrado permaneceu em 16,7 ms. Não há base para afirmar redução do tempo de GPU.

Com a preparação do Portal ativa, a candidata completou cerca de 5,08 MB adicionais antes do clique no cenário observado. O clique respondeu mais cedo, mas somando também a espera pela preparação foram 9,00 s desde a entrada no Portal, contra 7,16 s com o clique imediato e economia de dados. Não houve ampliação da preparação no produto.
