# Do acesso ao primeiro movimento

Chrome 158.0.8127.108 · MacBook Air M5 · WebGL2 ANGLE Metal · 1.366 × 768 · 60 Hz · DPR 1 · HIGH · Natural quente · 8/2 Mb/s · 35 ms. [Amostras individuais e intervalos](amostras.json).

Cada bloco traz dez pares completos, em ordem alternada. Tempos em ms. As colunas mostram mediana [P25–P75] e p90 por interpolação linear. Δ é a mediana de candidata menos base dentro do mesmo par. Ganho é a razão entre medianas. Diferenças pequenas ou com sinal instável são inconclusivas.

O primeiro gesto exige variação da matriz, controles e quadro novo com a cena liberada. A confirmação da ficha usa o quadro seguinte ao DOM. O fim visual usa a marca de hidratação secundária, que mede a conclusão da fila e não garante a residência de todo ativo opcional. A órbita da Gestão mede 90 intervalos do renderer. No público a janela de gesto mede callbacks de animação. Nenhuma série é um cronômetro de GPU ou de varredura da tela.

Os bytes são transferSize local concluído até o gesto na Gestão, sem o documento, e até a liberação no Parque Completo, incluindo o HTML nessa rota. A coleta pública adicional ocorre após o arraste e mais 750 ms e exclui o HTML. A maior tarefa começa até o gesto. A duração de preparo direto é a primeira marca da aplicação. Submissão e introspecção somam as tentativas anteriores ao gesto, inclusive se houver recuperação. Preparo e envio são intervalos de parede. A submissão mede o tempo síncrono no cliente. Contadores finais são a amostra do renderer ao concluir o refinamento e podem variar com o último quadro. Memória JS em MiB.

## Gestão · frio

1366 × 704 px. 20/20 seleções válidas. Para 10× seria preciso chegar a 538,8 ms. Faltam 4.368,6 ms de redução.

| Jornada | Base | Candidata | Ganho | Δ pareado | Pares mais rápidos |
|---|---:|---:|---:|---:|---:|
| Entrada → gesto visível | 5.388,4 [5.343,9–5.461,5] · 5.544,1 | 4.907,5 [4.808,6–4.976,9] · 5.099,8 | 1,1× | -538,5 | 10/10 |
| Entrada → fim da fila visual | 14.884,6 [14.467,3–15.885,8] · 16.429,3 | 13.768,7 [13.234,6–14.210,9] · 14.669,9 | 1,08× | -1.481,6 | 8/10 |
| Gesto → fim da fila | 9.478,8 [9.162,2–10.433] · 11.057 | 8.825,3 [8.303,5–9.315,3] · 9.848,8 | 1,07× | -1.085,5 | 8/10 |
| Pressão → quadro | 30,6 [30,3–30,8] · 31,2 | 31,7 [30,6–34,1] · 35,2 | 0,97× | 1,2 | 3/10 |
| Clique → ficha | 129,4 [129,2–130,5] · 144,8 | 129,8 [129,6–130,5] · 146 | 1× | 0,6 | 3/10 |
| Intervalo p50 | 16,7 [16,7–16,7] · 16,7 | 16,7 [16,7–16,7] · 16,7 | 1× | 0 | 0/10 |
| Intervalo p95 | 16,7 [16,7–16,7] · 16,8 | 16,7 [16,7–16,8] · 16,8 | 1× | 0 | 2/10 |
| Intervalo p99 | 16,8 [16,8–16,8] · 16,8 | 16,8 [16,8–16,8] · 16,8 | 1× | 0 | 0/10 |

| Custos e contadores | Base | Candidata |
|---|---:|---:|
| Bytes críticos | 2.508.194 | 2.509.902 |
| Maior tarefa | 926 | 924 |
| Módulo do renderer | 1.405 | 1.408 |
| Dados | 1.060 | 1.061,5 |
| Contexto WebGL | 3 | 3 |
| Montagem | 832 | 830,5 |
| Texturas procedurais | 51,5 | 51,25 |
| Preparo direto | 592,5 | 276 |
| Submissão de programas | 74,5 | 75,35 |
| Introspecção síncrona | 49,4 | 36,15 |
| Programas iniciais | 124 | 124 |
| Recuperações de programa, soma | 1 | 0 |
| Lotes de introspecção | 63 | 63 |
| Lotes de envio | 10 | 10 |
| Etapa de envio | 150,5 | 2 |
| Submissão das texturas | 4,25 | 1,4 |
| Texturas enviadas | 109 | 109 |
| Primeiro desenho | 729,5 | 230 |
| Asfalto pronto desde entrada | — | 10.060,6 |
| Decodificação do asfalto | — | 4,1 |
| Envio do asfalto | — | 4,55 |
| Heap JS | 135,44 | 137,93 |
| Programas finais | 284 | 284 |
| Texturas | 140 | 141 |
| Geometrias | 623 | 623 |
| Chamadas | 865 | 867,5 |
| Triângulos | 805.588 | 805.792 |
| Pausas > 50 ms, soma | 0 | 0 |
| Pausas > 100 ms, soma | 0 | 0 |

## Gestão · quente

1366 × 704 px. 20/20 seleções válidas. Para 10× seria preciso chegar a 275,3 ms. Faltam 1.970 ms de redução.

| Jornada | Base | Candidata | Ganho | Δ pareado | Pares mais rápidos |
|---|---:|---:|---:|---:|---:|
| Entrada → gesto visível | 2.752,6 [2.729,1–2.774,9] · 2.796,8 | 2.245,3 [2.228,1–2.258,8] · 2.281 | 1,23× | -517,2 | 10/10 |
| Entrada → fim da fila visual | 11.799,5 [11.036,5–12.149,5] · 13.328,5 | 10.974,6 [10.549,3–11.186,6] · 12.291,2 | 1,08× | -608,3 | 6/10 |
| Gesto → fim da fila | 9.037,1 [8.274,7–9.382,9] · 10.613,5 | 8.703,9 [8.313–8.932,9] · 10.090,6 | 1,04× | -107,7 | 6/10 |
| Pressão → quadro | 31,6 [31,4–31,7] · 32,3 | 30,2 [30–30,4] · 30,5 | 1,05× | -1,5 | 10/10 |
| Clique → ficha | 46,4 [46,2–46,7] · 47 | 46,4 [46,4–46,6] · 46,6 | 1× | 0 | 4/10 |
| Intervalo p50 | 16,7 [16,7–16,7] · 16,7 | 16,7 [16,7–16,7] · 16,7 | 1× | 0 | 0/10 |
| Intervalo p95 | 16,7 [16,7–16,8] · 16,8 | 16,7 [16,7–16,8] · 16,8 | 1× | 0 | 3/10 |
| Intervalo p99 | 16,8 [16,8–16,8] · 16,8 | 16,8 [16,8–16,8] · 16,8 | 1× | 0 | 0/10 |

| Custos e contadores | Base | Candidata |
|---|---:|---:|
| Bytes críticos | 427.438 | 427.438 |
| Maior tarefa | 911,5 | 914,5 |
| Módulo do renderer | 28,5 | 28 |
| Dados | 755,5 | 760 |
| Contexto WebGL | 3 | 3 |
| Montagem | 752 | 751 |
| Texturas procedurais | 45,85 | 45,7 |
| Preparo direto | 611,5 | 293 |
| Submissão de programas | 146,85 | 150,45 |
| Introspecção síncrona | 54,4 | 17,5 |
| Programas iniciais | 124 | 124 |
| Recuperações de programa, soma | 0 | 0 |
| Lotes de introspecção | 63 | 62 |
| Lotes de envio | 10 | 10 |
| Etapa de envio | 149 | 2 |
| Submissão das texturas | 4,35 | 1,3 |
| Texturas enviadas | 109 | 109 |
| Primeiro desenho | 665,5 | 172,5 |
| Asfalto pronto desde entrada | — | 6.902,25 |
| Decodificação do asfalto | — | 4,15 |
| Envio do asfalto | — | 4,6 |
| Heap JS | 228,83 | 230,47 |
| Programas finais | 284 | 284 |
| Texturas | 140 | 141 |
| Geometrias | 622 | 622 |
| Chamadas | 870 | 870 |
| Triângulos | 805.544 | 805.544 |
| Pausas > 50 ms, soma | 0 | 0 |
| Pausas > 100 ms, soma | 0 | 0 |

## Parque Completo · frio

1366 × 695 px. 20/20 seleções válidas. Para 10× seria preciso chegar a 365,8 ms. Faltam 2.896,6 ms de redução.

| Jornada | Base | Candidata | Ganho | Δ pareado | Pares mais rápidos |
|---|---:|---:|---:|---:|---:|
| Entrada → gesto visível | 3.657,8 [3.616–3.667,5] · 3.818,3 | 3.262,4 [3.240,5–3.316,3] · 3.439,5 | 1,12× | -387,5 | 9/10 |
| Entrada → fim da fila visual | 9.312,6 [9.279,1–9.347,6] · 9.479,5 | 8.637,3 [8.591,7–8.687,1] · 8.789,6 | 1,08× | -687,5 | 9/10 |
| Gesto → fim da fila | 5.663,1 [5.662,9–5.675,6] · 5.682,1 | 5.346,8 [5.335–5.380] · 5.396,4 | 1,06× | -299,4 | 10/10 |
| Pressão → quadro | 29 [27,1–29,3] · 29,8 | 28,2 [26,3–30,1] · 30,3 | 1,03× | -0,8 | 6/10 |
| Enter → ficha | 62,8 [58,5–66,6] · 71,9 | 61,4 [57,7–65] · 66,3 | 1,02× | -0,3 | 6/10 |
| Intervalo p50 | 16,7 [16,7–16,7] · 16,7 | 16,7 [16,7–16,7] · 16,7 | 1× | 0 | 0/10 |
| Intervalo p95 | 16,7 [16,7–16,8] · 16,8 | 16,7 [16,7–16,8] · 16,8 | 1× | 0 | 3/10 |
| Intervalo p99 | 16,8 [16,8–16,8] · 16,8 | 16,8 [16,8–16,8] · 16,8 | 1× | 0 | 2/10 |

| Custos e contadores | Base | Candidata |
|---|---:|---:|
| Bytes críticos | 1.583.470 | 1.340.159 |
| Bytes na coleta após o gesto | 1.582.476 | 1.584.148 |
| JS transferido nessa coleta | 1.216.691 | 1.218.363 |
| Maior tarefa | 819 | 818,5 |
| Contexto WebGL | 3 | 3 |
| Montagem | 701,5 | 699 |
| Texturas procedurais | 53,4 | 52,85 |
| Preparo direto | 404,5 | 184,5 |
| Etapa de envio | 130,5 | 2 |
| Primeiro desenho | 473 | 106 |
| Programas finais | 149 | 149 |
| Texturas | 112 | 113 |
| Geometrias | 600 | 600 |
| Chamadas | 836 | 836 |
| Triângulos | 635.243 | 635.243 |
| Pausas > 50 ms, soma | 0 | 0 |
| Pausas > 100 ms, soma | 0 | 0 |

## Parque Completo · quente

1366 × 695 px. 20/20 seleções válidas. Para 10× seria preciso chegar a 155,4 ms. Faltam 1.032 ms de redução.

| Jornada | Base | Candidata | Ganho | Δ pareado | Pares mais rápidos |
|---|---:|---:|---:|---:|---:|
| Entrada → gesto visível | 1.554,4 [1.546,4–1.562,7] · 1.568,3 | 1.187,4 [1.179,4–1.196,5] · 1.211,3 | 1,31× | -366,8 | 10/10 |
| Entrada → fim da fila visual | 7.142,5 [7.141–7.158,6] · 7.163,7 | 6.458,5 [6.426–6.470,5] · 6.480,5 | 1,11× | -692,2 | 10/10 |
| Gesto → fim da fila | 5.595,7 [5.579,2–5.595,8] · 5.597,8 | 5.262,6 [5.246–5.275,2] · 5.297,9 | 1,06× | -325,1 | 10/10 |
| Pressão → quadro | 32,2 [32,1–32,4] · 32,5 | 32,6 [32,5–32,7] · 32,8 | 0,99× | 0,4 | 2/10 |
| Enter → ficha | 59 [58–60,2] · 66,1 | 58,9 [58,5–64] · 73,5 | 1× | 0,9 | 4/10 |
| Intervalo p50 | 16,7 [16,7–16,7] · 16,7 | 16,7 [16,7–16,7] · 16,7 | 1× | 0 | 0/10 |
| Intervalo p95 | 16,7 [16,7–16,8] · 16,8 | 16,7 [16,7–16,8] · 16,8 | 1× | 0 | 2/10 |
| Intervalo p99 | 16,8 [16,8–16,8] · 16,8 | 16,8 [16,8–16,8] · 16,8 | 1× | 0 | 1/10 |

| Custos e contadores | Base | Candidata |
|---|---:|---:|
| Bytes críticos | 24.197 | 24.194 |
| Bytes na coleta após o gesto | 23.203 | 23.203 |
| JS transferido nessa coleta | 0 | 0 |
| Maior tarefa | 751 | 741,5 |
| Contexto WebGL | 3 | 3 |
| Montagem | 633 | 626 |
| Texturas procedurais | 47,6 | 45,6 |
| Preparo direto | 416,5 | 186 |
| Etapa de envio | 114,5 | 1 |
| Primeiro desenho | 472 | 100 |
| Programas finais | 149 | 149 |
| Texturas | 112 | 113 |
| Geometrias | 600 | 600 |
| Chamadas | 836 | 836 |
| Triângulos | 635.243 | 635.243 |
| Pausas > 50 ms, soma | 0 | 0 |
| Pausas > 100 ms, soma | 0 | 0 |
