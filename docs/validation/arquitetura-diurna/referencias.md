# Como o desenho se relaciona com as fontes

Revisão de 17/12/2026. O inventário comercial, os polígonos e as vias permanecem nas coordenadas do projeto. Uma foto orienta apenas as faces que mostra. O azimute do mapa é uma escolha de apresentação. Não há metadados suficientes para simular o horário de todas as tomadas ou reconstruir as faces ocultas.

O kit de arquitetura reúne 30 fotografias de campo e três referências de implantação. Conferi as 33 assinaturas SHA-256 com o índice recebido. Fotos, planta, estudos e galeria de comparação ficam na pasta local de trabalho. As imagens versionadas aqui são saídas do renderizador com os dados sintéticos de revisão.

## Evidência por conjunto

| Fonte | O que sustenta | Onde conferir e o que continua estimado |
|---|---|---|
| F01 | Canto e lateral de P1 | `C-frente-b1`. O recuo do pórtico é legível. Falta a face oposta completa. |
| F02 e F03 | Ala envidraçada e acesso de P3 | `C-frente-b6`. O alinhamento da ala inclui a antiga referência B19. Manter o vidro, os apoios e a placa fora das dobraduras. Os fundos continuam estimados. |
| F04 a F06 | Altura relativa da testeira, quina, venezianas e portão de P5 | `P5`, `P5-porta`. A dobra lateral, os painéis e os pares de venezianas seguem a foto. Profundidade e juntas são hipóteses de desenho. A abertura respeita o modelo do pavilhão. |
| F07 e F08 | Duas vistas da marquise e da empena de P8 | `C-frente-b4`. Eixo da marquise, terças, tesoura, colunas vazadas, faixa de janelas e arremate. Permanecem incertos comprimento em balanço, altura da verga e distância da tomada. |
| F09 e F10 | Tijolo e frente de P12 | `C-janelas-b3`, `C-frente-b3`. A alvenaria e os recessos foram inspecionados. O perfil inteiro da cobertura requer outra vista. |
| F11 | Marquise, acessos e apoios de P13 | `C-frente-b5`. A largura é própria deste pavilhão. Em P8 e P13, o número fica diante da treliça para se ler também na diagonal. Não se infere numeração comercial das imagens. |
| F12 e F13 | Fachada protegida e frente para a alameda de C1 | `C1`. Árvores, piso, vidro atrás do beiral e leitura da marca. As fotos são do Centro de Eventos. As faces da Administração e da Casa FenaSoja ficam fora deste conjunto. |
| F14 a F16 | Contraste na quina dos Costeiros, alpendre e acesso à Pecuária | `costeiros`, `pecuaria`, `D-rural`. Sol e forma dos beirais. As alturas de cercados, bebedouros e porteiras são visuais. |
| F17 a F22 | Apoios, travessas, dobra da testeira, painel alto junto ao Mirante, pátio e faixa tátil | `arena`, `trelica`, `arena-interna`, `arco`, `mirante`. Um vão para o painel é uma estimativa. A planta define cinco vãos no comprimento. Os dois lados recebem treliças. O arco principal e o corredor têm estruturas próprias. F17 e F21 são tomadas distintas. |
| F23 e F24 | Alameda e Espaço do Cooperativismo | `alameda` e `sitio-B28`. Conferência do alinhamento de pilares, beirais e recuos. Os elementos temporários seguem o conjunto ativo. |
| F25 a F29 | Manchas de sombra, tronco inclinado, mobiliário, calçada e rua | `arvoredo`, `arvoredo-oeste`, `arvoredo-sombra`. A referência da árvore inclinada é preservada. O alargamento irregular do pé dos troncos instanciados usa o raio atual de plantio. A medida em F25 serve como controle de contraste. |
| F30 | Relação de uma árvore isolada com o solo | `D-rural`. Preserva-se a escala das árvores cadastradas. As espécies, raízes e a distribuição fina da folhagem são aproximações. |
| A01 | Posição das casas e dos espaços da Praça das Nações | `praca`, `polonia`, `italia`, `italia-escada`, `afro`, `alemanha`. Varandas da Polonesa e da Alemã a leste, Italiana e Afro a oeste. A escada, o patamar e a varanda da Italiana foram tratados em conjunto. Permanecem estimados caixilhos, inclinações e acabamentos das quatro casas. |
| A02 | Ligação da Q5, RBS, torre e avenida às Etnias | `Q5`, `RBS`. Preservar posição e cobertura das alas. O desenho das residências e dos quintais depende de confirmação. |
| A03 | Vias, localização de acessos e postes | `abertura`, `avenida`, `sitio-A1` a `sitio-A11`, demais vistas do [inventário](parque.csv). Portões cadastrados e portões usados na visita são conjuntos distintos. Posição de implantação não determina o acabamento de guaritas, sanitários ou reservatórios. |

### Fontes complementares e limites

A [Fenasoja descreve as intervenções no parque](https://fenasoja.com.br/portal-oficial/uncategorized/obras-avancam-e-parque-de-exposicoes-passa-por-melhorias-estruturais/). Em P7 a existência de obras no acesso não define a inclinação final, o perfil ou as dimensões da nova rampa. P7 e P14 usam as aberturas existentes para orientar o contato com o passeio. Falta fotografar ambas as entradas depois das obras.

A Prefeitura descreve o [fechamento da Casa Alemã e as varandas](https://prefeitura.santarosa.rs.gov.br/?p=16516) e registra a [inauguração](https://prefeitura.santarosa.rs.gov.br/?p=16700). Essa documentação orienta a interpretação de C8. A área divulgada para o conjunto não fornece cotas por fachada. Não se expandiram a planta nem a ocupação de outras etnias.

Em B11, `C-frente-b11` e `C-corredor-b11` usam o volume atual e a cobertura modelada. Em B12, `C-casa` usa a sede detalhada já disponibilizada pelo projeto, junto com a versão leve durante o carregamento. Requerem conferência em campo o perfil das águas e calhas de B11, as empenas e caixilhos de B12 e o fundo de C1.

Na Q5 há divergência entre o resumo e as parcelas. O [registro individual](quadras.csv) tem cinco residências marcadas como visíveis e sete inferidas. Há nove piscinas modeladas, cinco em parcelas inferidas. A classificação é da parcela. Ela não permite identificar com segurança quais são as cinco piscinas vistas do alto. O desenho preserva as nove até haver imagem datada com identificação por imóvel.

## Modelos de estudo

Inspeção com GLTFLoader, validador glTF da Khronos e Blender 5.2.6 LTS em modo Python. As duas leituras coincidiram na quantidade de triângulos e grupos. Os quatro arquivos apresentam posição, normal e UV. O validador indicou apenas informação de objeto sem uso (`UNUSED_OBJECT`), com zero erros e avisos. Não apareceram triângulos de área desprezível. Os modelos não trazem tangentes.

| Recorte | Dimensões totais do estudo em metros (X × Y × Z) | Partes LOD0 / LOD1 | Triângulos LOD0 / LOD1 |
|---|---|---|---|
| Chalé ocre Q2 | 10,28 × 5,04 × 14,855 | 8 / 7 | 3.708 / 1.128 |
| Frente de P8 | 18,40 × 7,936 × 6,743 | 6 / 6 | 3.332 / 1.508 |

As dimensões incluem saliências. O chalé orienta a relação entre o alpendre, o telhado principal e a ala. O eixo +Z do estudo aponta para +X local da casa. A posição do portão foi resolvida pelos trechos livres da parede e pelo caminho até a rua. O estudo de P8 é um recorte aberto atrás. O desenho do pavilhão usa os limites reais do modelo do mapa. Os GLBs não são carregados pela aplicação.


## Onde as medidas se afastam das imagens

As vistas de comparação repetem a pose sobre os dois modelos. As seis tomadas fotográficas adicionais usam os ângulos originais de cada arquivo. Em cada uma, o ajuste minimiza o erro de reprojeção de um conjunto de marcos. A avaliação usa marcos distintos. Esses controles também serviram para revisar o desenho, portanto não constituem uma amostra cega. A calibração adota o centro da foto como ponto principal, pixels quadrados e rotação lateral nula. Os intervalos abaixo conservam as lentes com erro quadrático até 10% maior que o mínimo. Eles medem sensibilidade à escolha da lente.

| Foto | Largura usada | Pontos de ajuste e controle | Ângulo vertical e intervalo plausível | Erro de ajuste em pixels (RMSE) | Mediana de ajuste | Mediana de controle | Maior desvio de controle |
|---|---|---|---|---|---|---|---|
| F06 · P5 | 882 px | 6 e 5 | 68° · 63–68° | 16,02 | 1,28% | 1,80% | 3,26% |
| F07 · P8 | 667 px | 7 e 5 | 68° · 53–85° | 21,34 | 2,95% | **4,54%** | 4,78% |
| F08 · P8 | 911 px | 8 e 6 | 61° · 46–68° | 28,67 | 1,89% | 2,72% | 6,77% |
| F11 · P13 | 837 px | 5 e 6 | 65° · 49–79° | 13,39 | 0,67% | **3,72%** | 5,24% |
| F17 · Arena | 854 px | 6 e 4 | 63° · 54–74° | 48,55 | **4,46%** | 2,47% | 4,34% |
| F21 · Arena | 946 px | 5 e 2 | 45° · 45–56° | 35,58 | **3,93%** | 1,89% | 2,04% |

Em P8, o estudo usa 44% da largura para a altura e 78% para a marquise. O desenho aplicado usa 40% e 83% após considerar as duas fotos. Os portões conservam os eixos de −23% e +24% e as larguras de 20% e 17%. Em P13, a relação de altura é 39,4% e o vão da marquise ocupa 88% da frente. Os dois pavilhões respeitam o balanço de 0,19 unidade até a testeira. Os sinais e pés de apoio permanecem antes da rua. A alvenaria clara da frente continua pelas laterais como hipótese. As fotos não mostram o perímetro completo.

F06 e F21 chegaram a um limite da faixa de lentes do ensaio. Em F21 a largura é parcial e dois controles no painel têm pouco poder para testar o restante da estrutura. Na Arena, mesmo com os controles abaixo do alvo, o erro de ajuste ultrapassa 3%. Os [marcos](marcos.csv) discriminam medidas de ajuste e de controle e o [registro de tentativas](../../../IMPOSSIBLE.md) aponta quais medições em campo resolveriam as dúvidas.

### Evolução das medianas dos pontos de controle

| Etapa | P5 · F06 | P8 · F07 | P8 · F08 | P13 · F11 |
|---|---|---|---|---|
| [Primeiro ajuste](piloto/ajuste.csv) | 13,55% | 8,94% | 6,10% | 9,63% |
| [Segunda geometria](piloto/ajuste-f79de04c.csv) | 1,80% | 7,05% | 4,64% | 7,79% |
| [Revisão das marquises](piloto/ajuste-antes-soleiras.csv) | 1,80% | 4,96% | 3,16% | 3,96% |
| [Apoios sobre a cota externa](ajuste.csv) | 1,80% | 4,54% | 2,72% | 3,72% |

O primeiro ajuste já inclui alterações da PR. A comparação visual com `ea5b10ff` usa uma pose idêntica por par. As porcentagens da tabela comparam cada iteração com as fotos depois de reajustar a sua câmera. O patamar adotado corresponde a 3% da largura de referência em pixels.
