# Santa Rosa · cobertura, escala e evidência

**Referência de trabalho em 14/12/2026.** Origem no centro do plano comercial. Norte em 0°, leste em 90°. Distâncias geodésicas em linha reta a partir dessa origem. O disco de 70 km inclui a margem argentina do Rio Uruguai. A região serve como cenário visual. As coordenadas dos marcos servem para orientação, sem função de demarcação ou guia de trânsito.

![Região, núcleos e passagens pelo rio](regiao.svg)

## O que cada indicação significa

- **Posição do cadastro** conserva a geometria de referência da aplicação. A projeção não atualiza lote, área, venda ou contrato.
- **Conferência cruzada** mede diferenças entre feições ou elevações de duas fontes distintas. Um centro de cidade pode ser uma praça, um centroide estatístico ou uma sede administrativa. Uma cobertura costuma avançar além da parede.
- **Estimativa** inclui a altura prevista por modelos, pavimentos e tipologia, perfis filtrados, coroamento das vias, posição da fachada principal e grupos de vegetação. Somente cinco volumes trazem um atributo de altura positivo. O método de medição desses cinco valores é desconhecido.
- **Acabamento ilustrativo** inclui cor de pintura, nervuras, vidro, juntas, ferragens, variação de folhas, brilho e luzes urbanas. Não há medição individual desses traços.

## Do plano à Terra

A planta ocupa 5.500 × 4.150 pontos. Subtraem-se 3.350 e 2.975 de suas coordenadas antes de multiplicar por 120/5.500 e 90,545455/4.150. X cresce para a direita, Z para baixo na folha e Y para cima no mundo 3D. O plano exterior de apoio fica a −0,08 unidade local, ou −0,5333 m. A origem de intercâmbio em WGS 84 é **−54,478853117°, −27,844951014°**, na ordem longitude e latitude. A vista do Earth fornecida pelo usuário serve para composição.

| Controle legado reutilizado | Ponto no plano | Lon, lat WGS 84 | Resíduo do ajuste rígido |
|---|---|---|---:|
| Brasília e Benvenuto, A3 | 3964, 4200 | −54,4777125°, −27,8434439° | 2,338 m |
| Rótula A2 | 1110, 4185 | −54,4756499°, −27,8467157° | 0,911 m |
| Extremidade da Rua Brasília | 3964, 2440 | −54,4800196°, −27,8446064° | 3,051 m |

As três bases dão 0,149826, 0,149013 e 0,146997 unidade por metro. Manter **0,15** preserva o contrato físico das construções existentes. O ajuste ortogonal por mínimos quadrados tem mediana 2,338 m, P95 2,980 m e máximo 3,051 m **nos três pontos usados no ajuste**. Esse número não comprova precisão absoluta.

[geo.py](../../../scripts/ultra-realistic/geo.py) resolve origem e eixos sem cisalhamento. A horizontal usa a projeção azimutal equidistante elipsoidal do parque. Em metros, leste = −0,49705758 X + 0,86771756 Z e norte = 0,86771756 X + 0,49705758 Z. A transformação inversa usa a transposta. Nas janelas de imagem cada amostra volta a longitude/latitude antes de entrar na zona correta, incluindo UTM 21S e 22S. O teste de ida e volta encontrou menos de 0,000001 m de erro numérico. Uma transformação afim da folha antiga não é extrapolada para os municípios.

A elevação de referência do Copernicus, filtrada na origem, é 320,672 m em EGM2008. A ondulação local acrescenta 8,236 m e leva a 328,909 m elipsoidais. O componente vertical é o produto escalar da diferença ECEF com o vetor normal da origem. A curvatura aparece uma vez. O ganho vertical é unitário. Uma abertura morfológica e um filtro gaussiano atenuam picos isolados de cobertura e vegetação. É um modelo de superfície filtrado, ainda sujeito a dosséis e construções. Na faixa que vai de 40 a 405 m além do contexto plano a contribuição vertical cresce suavemente de zero a um.

## Controles que ficaram fora do ajuste

![Conferência de duas datas do INPE sobre a planta](controle.svg)

- [Oito centros de edifícios](cobertura.json) entre a planta e o Overture divergem 8,12 m de mediana, 10,601 m no P95 e 10,65 m no máximo. Os códigos técnicos são B1, B2, B3, B6, B10, B12, B13 e B28. B12 tem razão entre áreas de 1,63 e interseção sobre união de 0,17. Em B28 a interseção sobre união é 0,097. Há ambiguidade de correspondência.
- [Registro das imagens](registro-wpm.csv) com máscara e limiar de correlação 0,38. O mosaico de 10 m do Sentinel é o alvo. As amostras foram divididas por posição em tabuleiro antes do ajuste. Em 2024, 46 blocos de ajuste, 45 de controle e 26 descartes. Em 2025, 9, 10 e 4. Os [resíduos retidos](registro-wpm.json) têm mediana, P95 e máximo de 1,494 / 3,268 / 3,894 m e 1,620 / 2,882 / 3,144 m, respectivamente. Os deslocamentos de leitura leste/norte são +5,167/+7,633 m e −0,326/−3,613 m. O registro altera só a amostragem da imagem.
- [Treze conjuntos de cobertura](telhados.json) foram lidos nos dois eixos em cada data. Uma borda precisa de contraste suficiente, largura dentro de 30% da planta e centros que se repitam a até 4 m em cada eixo. Sete passam nesses limites, com divergência mediana de 10,32 m, P95 de 12,79 m e máximo de 13,24 m. B10, B7, B12, B6, B3 e B1 são inconclusivos. A repetição de contraste em B28 e B13 admite confusão entre telhados próximos. A amostragem de meio metro interpola o produto de 2 m. As duas cenas usam a mesma referência Sentinel.
- [Alturas urbanas](alturas.json) em 3.340 das 3.847 células ocupadas selecionadas até 15 km, com suporte do GHSL de 100 m. A diferença absoluta na altura líquida tem mediana 2,14 m, P95 5,49 m e máximo 19,78 m. O viés é +0,58 m. A diferença temporal e as fontes comuns impedem tratar essa comparação como levantamento de campo.

Não há cota observada de cada portão nem controle GNSS independente distribuído pela cidade. Uma poligonal de campo com marcos identificados em ortofoto de data conhecida, MDT, MDS e pontos cotados nos acessos resolveria a principal lacuna. Até lá os resíduos externos são publicados sem reposicionar o núcleo comercial.

## Mancha urbana de Santa Rosa

![Mapa da ocupação no recorte do município](ocupacao.svg)

A [conferência por polígono e bairro](ocupacao.json) parte da mancha de setembro de 2022 recortada no limite municipal do IBGE. O algoritmo decodifica os centros **do pacote distribuído** e testa inclusão. Encontra 52.033 volumes no município, com 42.397 centros em 33,40336 km² de área urbanizada. Há centros regionais em 173 dos 174 polígonos. O polígono 48411 coincide com o recinto e contém os oito controles de pavilhões da planta. A exclusão de construções regionais ali evita duplicações.

A seleção inicial de edifícios pequenos até 15,5 km deixou três áreas urbanizadas sem amostra. A nova seleção chega a 18 km. O vértice mais distante da mancha está a 17.406 m. O teste de regressão procura centros decodificados em cada uma das três áreas recuperadas.

| Polígono IBGE | Distância dos vértices ao parque | Volumes no primeiro recorte | Volumes atuais | Distância P95 a um centro de telhado |
|---|---|---:|---:|---:|
| 58724 | 16.471 a 16.736 m | 0 | 28 | 31,4 m |
| 151561 | 16.940 a 17.406 m | 0 | 43 | 128,7 m |
| 152024 | 15.560 a 16.450 m | 0 | 39 | 121,1 m |

Em uma grade de 25 m, 52.687 de 53.469 amostras internas estão até 100 m de um centro regional (98,54%). A mediana, o P95 e o máximo de distância ao centro mais próximo passaram de 15,7 / 68,3 / 2.262,4 m para 15,7 / 64,5 / 422,7 m. Inclui o parque, onde os telhados são do cadastro local. Isso mede ocupação da área. Ruas, pátios e áreas livres também entram na grade. A confirmação de cada residência exigiria um cadastro predial atual ou uma ortofoto licenciada. Com o recorte de alturas estendido, o GHSL dá suporte em 3.849 de 4.477 células selecionadas até 18 km. A diferença absoluta na altura líquida é de 2,12 / 5,42 / 19,78 m.

Nas três câmeras F o rumo é o da média dos centros dentro dos bairros do IBGE. A partir do parque, Glória fica a 139,81°, o Centro a 177,44° e Timbaúva a 214,97°. As posições das sedes municipais do horizonte vêm dos pontos oficiais de referência. A média de telhados serve só à comparação das vistas F.

## Cobertura contínua

![Terreno e origem de alturas por bloco](blocos.svg)

O teste de 200 em 200 m cobre 384.765 pontos no disco de aproximadamente 15.394 km², com 384.765 amostras válidas de cor e altura. A classificação de cena exigiu substituição de 356 amostras de cor por vizinhos válidos. Elevações ortométricas filtradas de 76 a 543,01 m. O [arquivo de auditoria](cobertura.json) contém também as 12 direções de cada uma das cinco faixas, incluindo amostras insuficientes para inferência estatística. A faixa de 50 a 70 km sozinha tem 188.472 pontos.

Diferenças verticais absolutas em metros na ordem **mediana / P95 / máximo**. A primeira comparação usa Mapzen Skadi, convertido de EGM96 para EGM2008. A segunda mede a perda da malha frente ao próprio modelo filtrado, já com o ajuste da faixa de contato. Não se deve somar os dois erros ou atribuí-los à planimetria de um lote.

| Raio | n | Superfície × Skadi | Malha × superfície preparada | Cor substituída |
|---|---:|---:|---:|---:|
| 0 a 800 m | 45 | 2,791 / 7,763 / 9,148 | 0 / 0,051 / 0,058 | 0 |
| 800 m a 5 km | 1.896 | 2,645 / 6,855 / 31,132 | 0,182 / 1,224 / 4,513 | 1 |
| 5 a 15 km | 15.704 | 2,381 / 6,405 / 28,753 | 1,672 / 8,431 / 50,452 | 13 |
| 15 a 50 km | 178.648 | 2,078 / 6,790 / 31,877 | 3,438 / 17,449 / 73,138 | 103 |
| 50 a 70 km | 188.472 | 2,090 / 8,929 / 37,762 | 4,805 / 20,688 / 71,177 | 239 |

Os 88 blocos cobrem sete níveis, de ±1.152 a ±73.728 m. Há uma guarda externa até 72 km. Intervalos de 18 a 1.152 m, com adensamento junto ao rio. Nas 12.089 comparações de junções, o desnível máximo foi zero. Outros nove blocos de 36 m acompanham dois setores do vale. A cidade visível resulta da posição real das feições disponíveis. A cobertura areal do relevo não garante que cada edifício, estrada, alameda ou ilha esteja inventariado.

## Leitura do horizonte

![Cortes a cada trinta graus](perfis.svg)

O [CSV de perfis](cortes.csv) permite verificar cristas e vales. Na esfera lisa de raio 6.371 km, olhos a 1,70 m, 200 m e 385 m dariam 4,65 km, 50,48 km e 70,04 km de horizonte. O ensaio acima da origem percorre 360 azimutes de grau em grau. O rio aparece em 0, 0 e 2 dessas direções na superfície filtrada. A 655 m aparece em 6, a 1.500 m em 45 e a 2.200 m em 72. A malha simplificada estima 8, 50 e 89 nessas últimas alturas. É possível superestimar a água visível ao simplificar as cristas. O maior erro angular de crista nas seis alturas ensaiadas foi 0,034°. Os exames em altitude extrema ficam fora da interface.

As quatro orientações de produção têm alvo no parque. O perfil geométrico abaixo usa a posição deslocada da câmera em 1.366 × 768, FOV 38° e a altura efetiva do canvas. Distância é da origem até a linha internacional. A faixa da água é a espessura angular projetada em pixels, na direção central, **antes** de vegetação, painéis e rasterização. A luneta faz um recorte oblíquo da mesma vista ao repousar. A carta aérea tem escala e ponto de vista próprios.

| Direção | Divisa | Olho e inclinação | Água no centro, fonte / malha | Luneta, fonte / malha |
|---|---:|---|---|---|
| Porto Mauá 328° | 36,0 km | 656 m, 17,59° | 0 / 0,141 px | 19,114 / 19,251 px |
| Porto Vera Cruz 286° | 44,2 km | 656 m, 17,59° | 0 / 0 px | 4,532 / 4,574 px |
| Curva norte 334° | 37,2 km | 904 m, 24,64° | 2,109 / 2,136 px | 35,300 / 35,567 px |
| Curva oeste 292° | 44,8 km | 904 m, 24,64° | 0,338 / 0,351 px | 8,725 / 8,883 px |

Para ver mais água, escolha **334°**. Os pontos de melhor abertura ficam perto de **334,2°** e **291,9°**. Nas direções das cidades a crista pode ocultar o leito exatamente no eixo. A luneta aponta para uma curva aberta dentro do campo visual. A máscara de água respeita o teste de profundidade. O aumento e a altura efetiva mudam conforme a janela, o orçamento gráfico e a pose. A visão aérea mostra em que lado fica cada país mesmo quando a água é subpixel.

O recorte de água OSM tem 133,9962 km². O IBGE BC100 dá 133,0825 km². A interseção sobre união é 97,39%. Em 5.158 amostras de margem a diferença mediana foi 5,68 m e P95 de 22,304 m. O máximo de 470,385 m merece atenção. Em −54,5927149°, −27,4795112° uma ilha de 7.530 m² está representada de forma distinta. O NDWI mediano é −0,696 na ilha e +0,712 fora. Todo o eixo de fronteira amostrado na auditoria está sobre a água na referência usada. As plaquetas de país são indicações geográficas, sem valor de fronteira legal.

O [catálogo de localidades](localidades.json) contém **49 sedes brasileiras e 18 localidades censitárias argentinas**. A identidade do conjunto de sedes brasileiras coincide em BC100 RS e BC250. Distância do ponto de referência OSM à sede BC100, mediana / P95 / máximo de 210,3 / 618,2 / 843,3 m. A comparação com a BC250 dá 225,3 / 662,3 / 863,0 m. Entre centros argentinos do INDEC e o ponto OSM mais próximo do mesmo país, 57,0 / 452,6 / 624,6 m. Esses valores são diferenças de convenção para o centro. As linhas pontilhadas indicam direção e distância da localidade. O nome não atesta visibilidade de sua área construída através de uma encosta. O raio é medido até o ponto de referência, sem incluir todas as cidades cujo território municipal apenas intercepta o círculo.

Consulte o [inventário de fontes, direitos e lacunas](fontes.md) e a [receita de geração](../../../scripts/ultra-realistic/README.md).
