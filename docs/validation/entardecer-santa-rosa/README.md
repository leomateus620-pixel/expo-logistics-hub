# Entardecer no Parque de Exposições de Santa Rosa

A câmera do Administrativo aponta para oeste. Em `a47e8981` o sol de Entardecer iluminava o outro lado do mapa. Alinhar apenas a direção recuperou parte do calor no horizonte. A forma da massa coral, a clareira e os filetes vieram do campo atmosférico reconstruído. O relógio continua na mesma sequência e preserva a posição escolhida por quem navega.

## Três vistas no mesmo mapa

Em cada prancha, da esquerda para a direita, aparecem o controle `a47e8981`, a correção exclusiva do azimute e da elevação, e a versão completa. Os três quadros de cada linha usam o mesmo buffer, câmera, exposição e inventário de demonstração. O WebP da prancha serve para leitura no GitHub. Os cálculos usam os PNGs nativos do canvas. As referências fotográficas, as máscaras, o comparador e as gravações ficam no ensaio privado.

### A · Centro Administrativo

![Vista do Administrativo com a fenda entre os troncos, a clareira, C1 e a Casa](./mapa-A.webp)

### B · Rua

![Vista da rua com a sequência de postes e a Casa à direita](./mapa-B.webp)

### C · Vista elevada

![Recorte mais baixo da mesma atmosfera sobre B11, B12, C1 e Arena](./mapa-C.webp)

## O que foi medido

Os [dados do ensaio](./medicoes.json) incluem os vetores lidos no navegador, matrizes, parâmetros da câmera, amostras, desempenho e testes de navegação. A direção local cresce de −Z para +X. Para obter o azimute geográfico apliquei apenas a parte linear do [registro territorial](../ultra-realista/territorio.md) aos vetores XZ, seguindo [geo.py](../../../scripts/ultra-realistic/geo.py).

| Medida na cena ativa | Controle | Apenas direção | Entardecer completo |
| --- | ---: | ---: | ---: |
| Azimute local da fonte | −128° | +23,365° | +23,365° |
| Azimute geográfico | 112,194° | 263,559° | 263,559° |
| Elevação | +7,500° | +2,510° | +2,510° |
| Produto escalar XZ até B12 | −0,9674 | +0,9705 | +0,9705 |
| Produto escalar XZ até C1 | −0,9481 | +0,9845 | +0,9845 |
| `facing` no raio da abertura | 0 | 0,9971 | 0,9971 |
| `facing` no centro da vista oposta | 0,8235 | 0 | 0 |
| ΔE00 mediano nas oito zonas de céu de A | 38,052 | 35,098 | 0,504 |
| ΔE00 mediano nos mesmos pontos da cena inteira | 44,877 | 49,074 | 0,819 |
| ΔE00 mediano nos 433.343 pixels aceitos da referência A | 43,561 | 43,271 | 0,604 |

O controle confirma a hipótese pela luz, pelas matrizes e pelos uniforms. A captura original do aplicativo, sozinha, não revela qual estado estava ativo. Nas três séries, `twilight = [1, 1, 0.78]`, peso de Entardecer 1, chuva 0, Noite 0 e densidade `park-natural-clouds` com peso 1. Na candidata, `park-natural-dusk` também chega ao peso 1. Para a comparação mantive o cálculo anterior de `facing` como instrumento. Na versão completa, a bruma, a base de nuvem e o brilho baixo têm respostas angulares próprias.

- Os centros carregados de B11, B12 e C1 em XZ foram (9,764 · 22,364), (15,297 · 15,107) e (19,745 · 7,255). B11 → B12 mede 37,325° locais e 277,520° geográficos. B11 → C1 mede 33,451° e 273,645°. Nenhuma inversão adicional apareceu em execução.
- Em A, o raio por (355, 860) aponta para 23,36484° locais, 263,55932° geográficos e 2,50980° de elevação. A fonte tem vetor unitário (0,396207 · 0,043794 · −0,917116). A luz se propaga no sentido inverso. A direção do disco, o uniform e a luz direta concordam a menos de 0,00001 em distância entre vetores.
- Amanhecer permaneceu em +52° locais e +10,5° de elevação. A matriz o coloca em 292,194° geográficos, ainda a oeste. Uma eventual revisão dessa direção é independente deste ajuste.

### Calibração da câmera

| Pose | Posição X · Y · Z | Azimute | Inclinação | FOV vertical | Canvas em CSS px |
| --- | --- | ---: | ---: | ---: | ---: |
| A | 9,310 · 0,795 · 19,240 | 32,60° | +6,42° | 59° | 1152 × 1536 |
| B | 13,235 · 0,292 · 19,940 | 12,00° | +8,48° | 44° | 1152 × 1536 |
| C | 0,850 · 4,825 · 33,040 | 36,59° | −7,09° | 30,23° | 1125 × 1553 |

As poses estão em [dusk-poses.json](../../../scripts/commercial-map-performance/dusk-poses.json). São lentes do ensaio. O código do produto não as importa. Painel recolhido, cabeçalho de 69 px, zoom 1, câmera centrada, saída sRGB e exposição 0,93. O DPR de Detalhe e Ultra foi 1. Em Fluidez foi 0,92, com reamostragem Lanczos para comparar no tamanho da fotografia. As matrizes de projeção e de mundo são idênticas entre as três versões em cada perfil. O relatório admite um ULP apenas no metadado dinâmico de distância final.

A geometria permaneceu intacta. A câmera A privilegia a cumeeira, a extensão de C1, a rua e o beiral de B11. A fotografia não fornece uma solução única de posição e lente.

| Marco | Referência aproximada | Projeção no modelo | Diferença |
| --- | --- | --- | --- |
| A · cumeeira de B12 | 91% × 54% | 91,06% × 53,63% | +0,06 e −0,37 p.p. |
| A · poste | 56% × 48% | 77,66% × 40,02% | +21,66 e −7,98 p.p. |
| A · entrada do telhado à esquerda | 70% de altura | cerca de 69% | cerca de −1 p.p. |
| A · cobertura de C1 | 43% × 54,5% | 36,46% × 52,73% | −6,54 e −1,77 p.p. |
| B · cumeeira de B12 | 57% × 46% | 59,76% × 45,05% | +2,76 e −0,95 p.p. |
| C · linha distante | y ≈ 420 | y = 425 pela mediana da máscara | +5 px em 1553 |

Os postes, a copa da esquerda, a árvore da direita e a orientação aparente da fachada na rua têm diferenças de modelagem. Em especial, a copa esquerda intercepta três janelas que na referência contêm céu. A comparação conserva esses desvios e as cores de situação dos lotes.

## Céu e iluminação

### Reconstrução angular

O [gerador](../../../scripts/commercial-map-performance/dusk-field.py) trabalha fora do navegador. A foto do Administrativo decide a composição. A foto da rua informa os filetes e o flanco oculto. A foto mais clara limita o tratamento de altas luzes. A captura do produto orienta apenas a câmera C. Os horários dos arquivos não entram nos cálculos.

1. O gerador verifica perfil Display P3 e dimensões. Polígonos conservadores e exclusões por traçado retiram os primeiros planos. O filtro morfológico amplia a rejeição de bordas escuras e descarta pequenos resíduos entre ferragens. As máscaras de céu e oclusores ficam na área de trabalho privada.
2. A projeção inversa usa a lente de cada pose. As direções são armazenadas em torno de 23,365° com intervalo de ±40°. A coordenada vertical segue `h = −2 + 20v(1 + v)`, em graus. A resolução é maior perto da fenda. Em A, as alturas de 24% a 37% correspondem aproximadamente a 22,8° até 14,8° no eixo central. A clareira de 38% a 49% ocupa 14,2° até 7,1°.
3. A máscara de confiança registra apenas observações diretas. Na principal, as amostras acima de 99% de confiança vão de 9,02° a 51,10° locais e de 8,14° a 34,81° de elevação. Esse retângulo contém lacunas. Abaixo dele há observações descontínuas entre fios e copas. Na rua, o segundo registro restringe a forma do flanco esquerdo. As duas exposições não formam um panorama sincronizado.
4. Em lacunas pequenas, a reconstrução usa médias locais ponderadas pela máscara, com suporte maior ao longo das faixas. Nos trechos encobertos, a curvatura das duas massas, a espessura da faixa baixa e os filetes são estimados. A fenda resulta da variação independente de cobertura, gradiente e transmissão. Nas demais direções, inclusive todo o lado oposto e o zênite, a continuidade é interpretada. O campo antigo de densidade fornece cirros e o ruído esférico desfaz o padrão no alto.

### Cor e campo de dados

Converti cada referência pelo perfil ICC para sRGB com LittleCMS. Por isso algumas medianas diferem em poucos códigos das aproximações fornecidas. A curva da câmera e a radiância original são desconhecidas. O processamento aproveita a gradação do vermelho em P3 na compressão de altas luzes antes de estimar radiância linear pela inversa da transformação ACES do Three r170. A saída da cena recebe uma passagem de ACES e a codificação sRGB existente.

O arquivo `park-dusk-v1.webp` ocupa **552.380 bytes**. Os três canais codificam espessura óptica diferencial pelo avermelhamento, intensidade incidente comprimida por raiz quadrada e parcela relativa de luz azul. Para radiâncias estimadas R, G e B, as variáveis são `log(1,5 R/G) / 4,4`, `√(R/5)` e `√(B/G) / 1,65`. A transmissão é exponencial. O shader consulta a densidade também em direção à fonte para distinguir a borda iluminada. Essa decomposição é uma aproximação de aparência, sem pretensão de determinar uma densidade física única a partir de JPEG.

O empacotamento WebP é sem perdas após a quantização das três grandezas. O erro máximo por canal normalizado foi 0,00713, 0,00713 e 0,00981, arredondado para cima. A soma SHA-256 dos pixels RGBA decodificados no navegador coincidiu com a do decodificador de referência. Na GPU, `NoColorSpace`, clamp nas bordas, filtragem trilinear e mipmaps. Os 7 MiB são uma estimativa para RGBA8 com a cadeia de mipmaps. O valor exclui o armazenamento do driver e os buffers de renderização.

- A direção do céu independe da câmera. O corpo principal entra pelo caminho comum que continua ativo em crepúsculo pleno. No Ultra, a substituição de GLSL se restringe ao bloco diurno. O relevo e a água usam a mesma função direcional de bruma. O fecho angular corrige derivadas e a região polar converge para um ruído planar contínuo.
- O céu analítico está disponível desde o primeiro quadro. O campo detalhado entra progressivamente em até 0,25 s de tempo de animação após a disponibilização, dentro do relógio de 680 ms quando o arquivo chega a tempo. A falha de rede mantém o céu analítico. O disco, a coroa e os raios desaparecem antes de completar Entardecer.
- A fonte velada usa `#ffad78` × 0,63, preenchimento hemisférico 0,79, ambiente 0,22, iluminação do ambiente refletido 0,215 e névoa `#ad8590`. A sombra é mais suave. A cobertura de B11 e os metais recebem reflexo largo, as fachadas ficam em sombra aberta e a entrada âmbar de B12 atinge apenas os materiais selecionados. Com a camada de iluminação disponível, os LEDs usam os postes existentes. As poças de luz e as atrações da Noite permanecem separadas. A resposta do asfalto seco é difusa.
- O cálculo das normais de prédios regionais passou a tratar triângulos cuja área projetada colapsa. Nos quadros 610 e 668 do percurso original, uma normal indefinida gerava um pixel HDR inválido que contaminava a pirâmide do brilho. O problema foi reproduzido também na base. A verificação de seis quadros nessa inclinação passou sem pixels inválidos e o roteiro decodifica os vídeos inteiros para detectar blocos pretos.

## Fidelidade e limites

As metas definidas antes do ajuste foram ΔE00 mediano de até 5 nas oito zonas de A, erro vertical de até 3% nas transições e erro horizontal de até 5% na abertura. A comparação usa Lab D65, observador de 2°, mediana por componente em janelas 25 × 25 e CIEDE2000. A referência é convertida para a mesma gama do canvas. Há uma passagem separada só com a atmosfera. Uma máscara conservadora considera como oclusão qualquer desvio maior que três códigos em um canal entre a cena e essa passagem, incluindo antisserrilhado e brilho.

| Centro em A | Referência sRGB | Céu sRGB | ΔE00 céu | ΔE00 cena | Céu visível |
| --- | --- | --- | ---: | ---: | ---: |
| 670, 45 | `#AD849C` | `#AE849B` | 0,253 | 0,253 | 100% |
| 505, 220 | `#C37C88` | `#C37E89` | 0,418 | 0,418 | 100% |
| 505, 405 | `#F47065` | `#F27065` | 0,291 | 0,291 | 100% |
| 505, 480 | `#FF7047` | `#FD7048` | 0,291 | 0,291 | 100% |
| 355, 540 | `#FF7D46` | `#FD7F47` | 0,590 | 56,979 | 24,16% |
| 355, 610 | `#FFC1A1` | `#FCC3A3` | 0,811 | 72,802 | 8,96% |
| 170, 660 | `#EEEADA` | `#F3E9D9` | 1,694 | 88,271 | 0,80% |
| 355, 860 | `#FF8B1C` | `#FD8B26` | 1,072 | 1,220 | 68,32% |

Na faixa x = [345, 640), a mediana horizontal suavizada identifica o início do coral, a mudança na base, a abertura e o retorno à sombra. O [cálculo reproduzível](../../../scripts/commercial-map-performance/dusk-metrics.py) usa os mesmos limiares em todas as versões. Na faixa y = [848, 873), a abertura é o máximo horizontal suavizado de verde menos azul entre os pixels quentes. O centro de calibração do raio e o máximo fotométrico podem diferir alguns pixels.

| Medida | Foto principal | Céu isolado | Com a feira |
| --- | ---: | ---: | ---: |
| Transições em y | 359, 565, 612, 745 | 359, 565, 611, 741 | 359, 566, 614, 741 |
| Maior erro vertical | — | 4 px · 0,260% | 4 px · 0,260% |
| Pico em x | 351 | 351 | 326 |
| Erro horizontal | — | 0 px | 25 px · 2,170% |

No recorte coral 275 × 305, a referência convertida tem 56,263% de vermelho em 255, contra 0,002% no render. Há 59 e 57 níveis distintos de vermelho, respectivamente. O contraste fino RMS de luminância codificada ficou em 0,979 e 1,001. Na máscara inteira da referência A, o P95 de ΔE00 foi 1,648 e 0,135% dos pixels superaram 10. Essas medidas avaliam o ajuste à foto usada na construção. Não são uma estimativa independente de precisão para o hemisfério.

**Rua.** A mediana das cinco zonas de B foi 2,965. O ponto (895, 320) tem ΔE00 de 27,818. Seu raio passa por aproximadamente (331, 395) em A, onde a nuvem é coral e em B há um intervalo frio. Respeitei a prioridade da foto A nesse conflito. A análise dos 340.732 pixels válidos da rua mostra a limitação mais claramente. A mediana foi 11,196 no total, 15,124 nas 217.101 direções observadas também em A e 2,008 nas 123.631 direções exclusivas de B. A separação é feita reprojetando os raios de B na máscara de A, sem deslocar nuvens ao trocar a câmera.

**Falha de textura.** Bloqueando a requisição do campo novo, a mediana de A ficou em 1,522 no céu e 3,569 no quadro. A aproximação preserva a direção e as grandes faixas. Os detalhes mais finos dependem do campo carregado.

## Verificação

O [roteiro de reprodução](./REPRODUZIR.md) permite repetir as poses, a comparação por ângulo, os ensaios de custo e a navegação sem acessar dados comerciais reais. A mudança é visual, sem alteração de plantas, vínculos, preços, permissões, vendas ou políticas de rotas públicas.

### Custo no navegador

Chrome 159.0.8154.59 com ANGLE Metal no Apple M5, execução local com massa de teste. Na tabela principal, Detalhe, janela 1366 × 768, canvas 1366 × 699 e DPR 1. Medianas de três inicializações frias de cada versão. O volume até fechar o carregador varia com a ordem de conclusão das requisições. A soma da sessão inclui as cargas em segundo plano.

| Medida | Controle inicial | Final |
| --- | ---: | ---: |
| Primeiro desenho | 2.106,5 ms | 2.175,3 ms |
| Primeiro quadro interativo | 2.136,4 ms | 2.238,0 ms |
| Fim do carregador | 2.143,1 ms | 2.245,0 ms |
| Bytes transferidos até fechar o carregador | 2.733.545 | 2.736.828 |
| Bytes transferidos na abertura completa | 3.909.738 | 3.913.471 |
| Requisições para o novo campo na abertura | 0 | 0 |
| Primeira entrada em Entardecer | 664,2 ms | 670,3 ms |
| Outras 19 entradas, mediana | 668,1 ms | 691,8 ms |
| Intervalo entre quadros P50 / P95 | 16,7 / 16,7 ms | 33,3 / 33,4 ms |
| Programas na abertura | 285 | 293 |
| Chamadas de desenho no Entardecer, ciclo 20 | 517 | 520 |
| Texturas no Entardecer, ciclo 20 | 146 | 147 |
| Geometrias no Entardecer, ciclo 20 | 636 | 636 |

A cadência do Chrome passou de 60 para 30 Hz entre as séries, com o Mac em bateria baixa. Os intervalos medem a distância entre quadros visíveis na transição. O custo exclusivo da GPU e o efeito isolado da mudança da cadência nos 101,6 ms adicionais até a interação permanecem desconhecidos. A transferência inicial cresceu 3.733 bytes. O único pedido do novo campo veio ao entrar em Entardecer, com 552.380 bytes de conteúdo e 552.680 transferidos. O detalhe atingiu peso 1 aos 431,5 ms dessa troca em Detalhe.

**Repetição no mesmo ritmo do navegador.** Medi 120 intervalos de animação em uma página vazia e depois mais 20 ciclos de Detalhe em `a47e8981`. A aba vazia, o controle repetido e a candidata registraram o mesmo P50 de 33,3 ms e P95 de 33,4 ms. A primeira troca do controle repetido levou 669,2 ms e a mediana das outras 19 foi de 691,5 ms. Na candidata foram 670,3 e 691,8 ms. A comparação indica que a queda de cadência também ocorre sem o shader. Ela não determina a margem disponível na GPU a 60 Hz. Os dois controles constam do relatório.

| Perfil final | Troca fria | Troca aquecida P50 | Quadro P50 / P95 | Desenhos em Entardecer | Texturas em Entardecer |
| --- | ---: | ---: | ---: | ---: | ---: |
| Fluidez | 668,9 ms | 667,2 ms | 33,3 / 33,4 ms | 842 | 117 |
| Detalhe | 670,3 ms | 691,8 ms | 33,3 / 33,4 ms | 520 | 147 |
| Ultra Realista | 699,5 ms | 698,7 ms | 33,3 / 33,4 ms | 976 | 170 |

- Em 20 ciclos por perfil, 80 mudanças de luz, permaneceram constantes câmera, DPR, tamanho do buffer, exposição, contexto e quantidade de programas. Nenhuma nova ligação de programa ao clicar. Após a primeira visita à Noite estabilizaram também as geometrias. Em cada perfil o custo visual adicional em Entardecer foi de três desenhos e uma textura em relação ao mesmo estado do controle.
- Em sessão separada de Detalhe, após coleta forçada nos ciclos 1, 5, 10, 15 e 20, o heap de JS foi de 66,65 a 67,78 MiB. No controle passou de 66,53 a 67,87 MiB. Na candidata permaneceram 907 nós e 660 escutas de eventos. A pequena alta no heap não veio acompanhada de crescimento progressivo dos recursos de renderização. O custo de 7 MiB do campo é estimado separadamente.
- Sem marcadores animados, o Entardecer em repouso gerou zero quadros em 1.255 ms. Na vista com cinco marcadores houve 19 em 1.265 ms. O contador ficou em 262 ao ocultar e ao reabrir a aba após 1.318 ms.

### Regressões e navegação

- Na pose `nascente`, os PNGs de abertura, Padrão, Amanhecer e Noite coincidiram pixel a pixel com os do controle. As combinações de aparência clássica e natural, Fluidez, Detalhe, Automático e Ultra estão discriminadas nos dados. O recorte 0° / 360° fechou sem diferença. Entre 359° e 0°, depois de reprojetar o trecho comum, o erro absoluto médio foi de 0,391 código por canal.
- O percurso tem 1.095 quadros, 1080 × 1440 a 30 fps. O giro tem 617 quadros, 1600 × 900 a 30 fps. Ambos foram gerados navegando na cena, com passos de câmera determinísticos. A taxa de codificação do filme é independente da taxa de execução medida no navegador.
- O roteiro conferiu cinco casos de situação comercial em três condições de luz. O retorno dos interiores B1, B6 e B5 teve erro zero de alvo e posição. Cinco cliques rápidos, movimento reduzido, controles por toque e o comportamento público fixo têm ensaios separados.
- O roteiro de clima percorreu 27 situações em Detalhe e 27 em Ultra, incluindo chuva, hidrologia e retorno ao Entardecer. Na atração J prevaleceu a luz local. Ao sair, o mapa retornou à escolha anterior.
- Em ambos os perfis, o teste de toque abriu Q-D-01 com a transição a 17,8% e também após sua conclusão. Abriu o primeiro ponto de alimentação com a mistura perto de 15% e mais dois com 100%. Ao reter a resposta do campo óptico, foi possível arrastar a câmera já na fase analítica. Ao liberar a resposta, o peso do detalhe subiu progressivamente com exposição, direção e DPR constantes. Nenhuma escrita comercial foi feita.
- Chrome e WebKit 26.5 rodaram no Mac. O retrato móvel e os gestos são emulados. O Chrome com perfil Display P3 forçado produziu os mesmos bytes sRGB no céu de A. A reprodução em telefone e a fidelidade de painel P3 calibrado permanecem sem medição física.
- O build de produção sem instrumentação passou pelo roteiro no Metal, com um único canvas e sem perda de contexto. O primeiro ensaio em SwiftShader com animação excedeu o tempo de espera. O ensaio diagnóstico por software com movimento reduzido em 1024 × 640, aguardando a hidratação secundária, confirmou peso 1, ausência de erros, uma requisição no mapa interno e zero na rota pública. Esse ensaio levou minutos e ficou fora das tabelas de desempenho.
- `npm run build`, `npm run typecheck`, `npm test -- --maxWorkers=3 --testTimeout=60000` (1.066 testes em 132 arquivos), `node scripts/spatial-cleanup/generate.cjs --check` e `git diff --check` passaram. O build ainda avisa sobre tamanho de chunks. A análise de TypeScript com a regra de formatação do Prettier desativada apontou cinco avisos existentes de React, sem erros.
