# FENASOJA · Portão 3, Quadra A e acesso pela Tuparendi

## Matriz de evidências antes da intervenção

A revisão de partida é `0a557635`. As referências de montagem e aéreas foram consultadas no acervo da organização. As proporções abaixo servem à apresentação do mapa. A planta cadastral continua sendo a referência dos vínculos comerciais.

| Local | Modelo e referência anteriores | Evidência nova | Decisão de apresentação | Confiança |
|---|---|---|---|---|
| A3, frente | Painel superior do anexo 4, duas guaritas, barras em três vãos, cobertura azul e faixa amarela. A fachada olhava no sentido da chegada, de costas para a avenida. | `2H5A2651.jpg` de frente. `2H5A2658.jpg` explicita o número 3 ao lado do caminhão. `2H5A2661.jpg` confirma a saída lateral. | Três corpos claros com alvenaria pintada e caixilhos brancos, dois vãos cobertos livres, sala grafite à esquerda com guichê horizontal. Passagem descoberta à direita. Virar a frente para a Benvenuto. | Identidade e modulação confirmadas. Medidas absolutas estimadas. |
| A3, laterais e fundo | Prisma único sem recuo no eixo da via. | `DJI_0503.jpg` ampliada, `DJI_0712.jpg` e `DJI_0710.jpg` situam a torre clara, a passagem externa, a laje vista de cima e a proximidade de B11. | Borda inclinada sobre laje rasa, apoio contínuo, esquadrias traseiras e aberturas laterais. Retirar o painel publicitário da edição, as lonas e os veículos. | Topo e fundo visíveis em parte. Portas e acabamentos laterais inferidos. A permanência do painel superior é incerta. |
| A3, interferências | A âncora [3935, 4219] também centralizava a cobertura de 31,8 m. O poste `pole-ref-397` em [3932,74, 4314,88] cai sob a ponta. A restrição elétrica via apenas o losango pequeno do cadastro. | `DJI_0503.jpg` mostra os postes junto à lateral livre. A Rua Brasília começa em X 3940. | Preservar o ponto cadastral e o nó da rede. Recuar o corpo na direção de B11 para liberar a rua interna. Fazer a restrição elétrica cobrir todo o novo telhado, inclusive o beiral, com a mesma transformação usada na cena. | Colisão anterior reproduzida geometricamente. Recuo e folgas estimados a partir do cadastro. |
| Quadra A | Faixa verde entre a Rua Brasília (X 3988) e a quadra (X 4020). | `DJI_0490.jpg`, `DJI_0495.jpg` e `DJI_0710.jpg` mostram a via, bordas claras e recortes de acesso. As copas ocultam parte da faixa. | Passeio elevado com juntas e guia, rebaixos nas aproximações, gramado livre na linha de postes. Respeitar B11, B42-02, B14 e B30, inclusive onde a camada atual não os monta. | Limites de planta confirmados. Larguras úteis e rebaixos inferidos, sem medição de campo. |
| Tuparendi | Anel ajustado às vias OSM e à referência IMG_0956, canteiro vazio. | `DJI_0622.jpg` vertical, `2H5A2644.jpg` e `2H5A2648.jpg` de frente, `2H5A2646.jpg` pela lateral. | Manter centro e ligações, realçar separadores, travessias, pintura de borda e meio-fio amarelo. Letras brancas em relevo sobre longarina estreita voltadas para a chegada pela Tuparendi. | Forma e orientação confirmadas. A largura do letreiro é aproximadamente 42% do diâmetro da ilha na foto. O ponto médio está deslocado para a aproximação em cerca de 0,36 raio. |
| Marco atrás do letreiro | Ausente. | `2H5A2648.jpg` ampliada mostra chapa dourada afilada, desenho de vagens, sol e grãos. `DJI_0622.jpg` situa o eixo atrás das letras. | Reproduzir a silhueta, a cor e uma interpretação simplificada dos motivos vegetais. Omitir a faixa periférica de logos, a tenda e os demais adereços de feira. | Presença confirmada na montagem e durante a feira. Permanência provável pela implantação e suporte, sujeita a confirmação da organização. |

## Critérios de comparação

- Conferir a partir da avenida se as janelas ladeiam duas passagens livres e se o tráfego externo pode contornar o extremo direito.
- Verificar se a projeção do beiral não cruza a Rua Brasília nem o poste, sem modificar a rede. Verificar o passeio em relação ao cadastro e à linha dos postes.
- Conferir a leitura de FENASOJA pela aproximação oeste. Conservar a geometria territorial do anel, a mini-rotatória do Portão 1 e o recorte da visão isolada da Exporural.
- A base da infraestrutura conjunta gera 13 chamadas primárias e 3 de sombra estimadas. Inclui 4.985 triângulos em qualidade reduzida e 6.083 em detalhada na função `buildParkAccessRenderModel`.

## Resultado e conferência

A âncora de A3 permanece em [3935, 4219]. A cobertura está centrada em [3914, 4215], com largura de 16,2 m, profundidade de 5 m e altura de 3,5 m na escala de trabalho. As medidas são estimativas visuais. O limite posterior da projeção fica antes do início da Rua Brasília. O passeio ocupa a faixa entre X 3988,01 e X 4004,99. Juntas, guia e rampas acompanham a superfície usada pelo visitante.

O teste geométrico recoloca o poste 397 sob o telhado anterior e verifica todos os cantos dos novos volumes, inclusive as abas inclinadas, nos dois níveis de detalhe. Não houve deslocamento do nó 397. A menor folga entre qualquer fuste e o novo envelope mede 0,930 unidade do mapa. Entre fustes e passeio, mede 0,159 unidade. Os valores são do modelo, sem equivalência topográfica verificada.

Na Tuparendi, as novas travessias respeitam o asfalto e os dois separadores. A leitura frontal de FENASOJA foi conferida pela aproximação oeste. As letras, o suporte e o marco têm volume próprio e bloqueio físico na visita. A geometria é consolidada com os fechamentos de cobertura, sem fontes externas ou texturas adicionais. O relevo do marco é uma simplificação visual do recorte da chapa.

Na comparação visual da avenida e das vistas de topo, foram corrigidos o término das faixas antes das guaritas e o apoio da pintura nas mudanças de direção da via. O ajuste das seis estações da Benvenuto passa a integrar a geometria comum, inclusive em qualidade reduzida. A camada Ultra reutiliza essa malha. A simplificação de trechos retilíneos ocorre após o cálculo de apoios e inclinações. Guias fechadas compartilham as seções de canto e as vidraças usam somente as duas faces expostas.

| Infraestrutura dos acessos | Base | Revisão |
|---|---:|---:|
| Triângulos em qualidade reduzida | 4.985 | 4.974 |
| Triângulos em qualidade detalhada | 6.083 | 6.026 |
| Chamadas primárias estimadas | 13 | 13 |
| Chamadas de sombra estimadas | 3 | 3 |

As contagens são do modelo de infraestrutura isolado. O tempo de quadro depende da cena completa e do equipamento. A validação conjunta de `commercialMapParkAccessReconstruction.test.ts` e `commercialMapLateralResidentialArchitecture.test.ts` passou em 19 testes, incluindo os três trajetos livres em A3, o perfil das rampas, a proteção do beiral, a posição das travessias e a ausência do letreiro no recorte isolado da Exporural.
