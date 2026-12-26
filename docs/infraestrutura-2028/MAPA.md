# Parque e redes da Infraestrutura

## Como conferir pelo mapa

No cabeçalho, **Elétrica** destaca postes, transformadores e vãos indicativos. **Hidráulica** destaca os pontos e diferencia distribuição de água e alimentação dos hidrantes. Os dois controles funcionam em conjunto e preservam o enquadramento do parque.

Em **Água e hidrantes** ou em **Energia e pontos → Rede elétrica**, a prévia exibe a planta sobre os contornos do parque. Use **Expandir planta** para aproximar e percorrer o desenho. **Ver mapa** abre a mesma rede na cena 3D. Na hidráulica, **A0** e **A2** permitem consultar separadamente as duas fontes.

Use **Camadas** para trocar de perfil ou mostrar só os elementos necessários. **Somente base** isola a geometria para conferência. A busca aceita um código técnico, nome de local, protocolo, identificação de quadra ou lote. A seleção de um grupo abre a escolha dos itens. O botão de retorno leva à posição anterior da lista. Na ficha da obra, confira responsável, última medida, checklist, trechos e evidências. **Enquadrar** abrange o conjunto de geometrias. Fechar a ficha preserva a câmera.

Para registrar uma intervenção, escolha **Marcar no mapa**, o tipo geométrico e os vértices. Confira o traçado e seu vínculo antes de salvar. A ação de mover cria uma versão. A revisão oficial da planta permanece sob gestão da origem. Se ela mudar, confira a referência e a linhagem antes de reassociar uma marcação. A ferramenta de desenho e a revisão elétrica têm autorizações diferentes.

### Fontes e limites

| Elemento | Referência | Como interpretar |
| --- | --- | --- |
| Parque, lotes, pavilhões e interiores | Projeto autorizado na consulta `park` | A mesma malha, câmera, materiais, modelos, vegetação e iluminação do renderizador comercial. Preços, compradores, contratos e carrinho ficam fora dessa consulta. |
| Distribuição, hidrantes e pontos | A0 de infraestrutura com revisão de 17/11/2026 | Traçados e símbolos vetoriais registrados no plano local XZ. As árvores impressas foram ignoradas. |
| Diâmetros, nós e conexões da planta complementar | Camada A2 | A referência permanece separada. A proximidade entre duas linhas de datas distintas não basta para transferir o diâmetro ou o estado de conservação. |
| Postes | Símbolos laranja do A0 | A coordenada da folha fica preservada. A posição exibida pode ter ajuste visual para manter a haste fora da via ou de uma fachada. |
| Equipamentos e vãos da rede elétrica | Conjuntos anteriores da A3, modelo com foto da ExpoRural e revisões da comissão | Vãos estimados e suportes de apresentação. O A0 não estabelece o inventário técnico de transformadores nem o encaminhamento dos cabos. |
| Atendimento, obras, equipamentos revisados e suprimentos | Camadas do próprio contexto da Infraestrutura | Cada ficha usa o mesmo ID da operação. Uma atualização da fila invalida a camada dinâmica, sem alterar o desenho do parque. |

A referência `2026.4` identifica a planta. A edição do atendimento é outra dimensão. O arquivo de origem tem SHA-256 `b0e22da1324aeb8e236e4b17ed50a527c4ebd84392fab0d2ee4f3e82861a5f98`. Para a mesma revisão, a reprodução exige os mesmos vetores, identificadores e coordenadas.

## Registro da folha A0

A extração em [atlas/extract.py](../../scripts/infraestrutura/atlas/extract.py) usa o vetor do PDF e a rotação da página. Lê círculos por camada, elimina contornos repetidos do mesmo símbolo e recupera o eixo dos traços largos a partir dos pares de triângulos exportados pelo CAD. Preserva o índice de desenho e as posições da folha em `uv`.

A primeira transformação afim usa referências recorrentes. Para alinhar limites locais, o processo poligoniza a malha exterior, reconcilia 277 geometrias cadastrais e confere os números dos 276 lotes codificados por quadra. A revisão da ExpoRural entra no ensaio pelo histórico aprovado do projeto. A interpolação local por triângulos usa 385 controles e 738 faces com orientação preservada. Os traçados são divididos nos limites desses triângulos antes de projetar. O resultado contém 603 segmentos para 35 traçados. A unidade de desenho XZ não representa latitude, longitude nem distância física sem calibração.

| Verificação da revisão | Resultado no conjunto de ensaio |
| --- | --- |
| Distribuição | 29 trajetos e 118 trechos de origem. O conjunto de lotes com interseção geométrica contém 98 IDs. |
| Alimentação dos hidrantes | 6 trajetos e 27 trechos de origem. O conjunto de lotes com interseção geométrica contém 36 IDs. |
| Símbolos de água | 16 hidrantes, 21 pontos de irrigação, 4 poços, 9 reservatórios, 1 entrada e 3 símbolos sem classificação adicional. |
| Postes | 406 posições no A0. Foram reconhecidos 404 marcadores da base anterior. Há dois identificadores próprios da folha. Quatro referências anteriores sem equivalente ficam fora da montagem A0. |
| Limites | Nos 141 postes associados a um lote exterior, o ponto de apresentação ficou dentro do respectivo lote. Os 406 ficaram fora dos polígonos de via avaliados. Os demais postes não receberam número de lote inventado. |

Há duas tangências de fim de tubo na borda compartilhada de Q-P-03 e Q-U-01. Em XZ, só o ponto final é ajustado à borda já tocada na folha. A origem fica disponível. Seis postes e um símbolo de irrigação na borda possuem referências explícitas de apresentação. O ajuste de folga do renderizador fica fora da análise hidráulica. A conferência compara conjuntos de IDs e preserva toques nas bordas, múltiplos polígonos e vazios internos. Somar os dois totais de lotes pode contar o mesmo local duas vezes.

## Montagem elétrica

As 20 referências rotuladas como transformadores na representação anterior coincidem em outra folha com 13 hidrantes e 7 reservatórios. A divergência diz respeito à identificação dos marcadores. Ela não comprova a posição física de um equipamento de energia. O parque continua mostrando os 20 conjuntos sobre suportes. A origem hidráulica permanece em sua camada independente. A apresentação não cria chamadas de manutenção, verificações em nome de alguém ou alterações na planta comercial.

* Em 15 conjuntos, o trecho elétrico de derivação já identifica o suporte no desenho. As caixas 009 e 010 usam faces opostas do apoio de apresentação 213.
* Para cinco conjuntos sem relação com um poste identificado, o próprio modelo incorpora um suporte local na posição anterior. Esses suportes não aumentam o número de postes cadastrados. Uma vinculação física futura requer confirmação técnica. A distância até o poste vizinho não é prova de vínculo.
* A montagem específica da ExpoRural tem referência fotográfica própria. O posicionamento da frente dos pavilhões e o conjunto da ExpoRural são conferidos separadamente.
* Ao revisar um equipamento, o registro do profissional define o tipo de montagem. No poste entram ID, altura, orientação e afastamento. O modelo, os terminais, os fios, o ícone e a área de seleção usam a mesma transformação local. A referência visual cede lugar ao registro confirmado. Base, fachada e outras disposições continuam possíveis.
* Em C1, a folga entre a fachada e a Rua Uruguai foi calculada a partir das geometrias da cena. A acomodação das hastes 321 e 322 é visual. Nenhuma correção desta rotina grava em `map_entities`, geometria de origem ou cadastro comercial.

## Interferência e aviso

A avaliação consulta os polígonos vigentes, usa limites espaciais e confere a interseção exata no servidor. O mapa indica o que pode ser verificado na planta. Sem calibração e margem aprovadas, **Conferir em campo** continua no documento. Uma consulta sem cruzamento detectado não autoriza escavar ou cravar. O recorte contém apenas o lote solicitado e os trechos pertinentes. O aviso depende de texto aprovado, conferência do ocupante e versão. Troca do ocupante ou alteração da referência bloqueia o envio anterior.

Para revisão, compare [a migração das redes](../../drizzle/migrations/0065_infra_networks.sql), [a projeção física e espacial](../../drizzle/migrations/0067_infra_park.sql) e [a transformação de cena](../../src/features/infraestrutura/map/grid.ts). O cliente recebe os vetores sob autorização, sem importar a folha A0 no painel ou nos formulários.

## Reprodução

Em pasta temporária própria e com as dependências de teste instaladas, defina `T` e `PDF` como a pasta e o arquivo original de infraestrutura. O PDF fornecido e as consultas de diagnóstico do banco da organização ficam fora do repositório.

```sh
bun scripts/commercial-map-performance/review-inventory.ts "$T/inventory.json"
umask 077
export INFRA_PRIVATE_PLAN="$T/private-input"
python3.12 -m venv "$T/extractor"
"$T/extractor/bin/python" -m pip install -r scripts/infraestrutura/atlas/requirements.txt
"$T/extractor/bin/python" scripts/infraestrutura/atlas/prepare.py "$PDF" "$INFRA_PRIVATE_PLAN"
node scripts/infraestrutura/registered-inventory.mjs "$T/inventory.json" "$T/registered.json"
node scripts/infraestrutura/map-plan.mjs "$T/inventory.json" "$T/canvas.json"
bun scripts/infraestrutura/atlas/layout.ts "$T/canvas.json"
```

O [preparador](../../scripts/infraestrutura/atlas/prepare.py) produz `registration.json` e `park-vectors.json` em uma pasta com modo 0700 fora do repositório. O segundo arquivo contém os dados geométricos em texto UTF-8. Não o inclua em commits, no bundle, em logs de integração ou na galeria pública. Para aplicar, consulte a [importação privada](MIGRACOES.md#importação-privada-da-planta). Mudanças futuras da folha exigem nova revisão e migração incremental. Preserve as versões instaladas, a projeção anterior e os vínculos associados.

A comparação visual usa o mesmo navegador, enquadramento e qualidade por par. A visualização neutra desliga identificadores e indicadores de venda antes da renderização. A cópia da Gestão com indicadores também está disponível para inspeção. Cada imagem é exportada completa, sem recorte, máscara ou retoque de divergências. As capturas da maquete de ensaio constituem uma verificação da base nessas condições. Não constituem levantamento topográfico, registro de campo ou comprovação de desempenho em aparelho físico.

## Conferência visual da entrega

O teste comparou as cinco vistas na revisão `ef5ea952` e na árvore entregue, com a mesma planta de ensaio, posição, rotação, câmera, qualidade, iluminação de abertura e relógio fixo. O ambiente foi Chrome 159, 1.366 × 768, sRGB. Cada série cobre 5.245.440 pixels. O ensaio registra a imagem da Gestão com indicadores antes de desligar as placas de venda para a comparação da base. [Como reproduzir e abrir as imagens](ENSAIOS.md).

| Série na última execução completa | Vista aérea | Pavilhões | ExpoRural | Gastronomia | Interior |
| --- | ---: | ---: | ---: | ---: | ---: |
| Gestão e Infraestrutura, só a base | 0 | 0 | 0 | 0 | 0 |
| Gestão anterior e atual, só a base | 0 | 0 | 0 | 0 | 0 |
| Gestão anterior e atual, com as placas | 0 | 0 | 0 | 0 | 0 |

A tabela conta pixels RGB diferentes, sem tolerância. Num ensaio anterior da mesma árvore, o interior na primeira série teve 87.108 pixels distintos, diferença absoluta média de 0,0684 por canal na escala de 0 a 255, nenhum canal com variação superior a 10. A câmera, os 5.126 triângulos e as 21 chamadas de desenho coincidiram. A diferença não reapareceu na repetição integral. Não foi aplicado retoque, recorte ou ajuste de tolerância. A causa da variação pontual permanece indeterminada.

No perfil elétrico, tocar o símbolo agrupado abriu os dois registros corretos no navegador. A escolha de **Transformador 015** abriu sua própria ficha e **Voltar** recuperou o grupo com o **Poste 348**. O ensaio confirma a interação e o posicionamento relativo da representação. A montagem em campo continua dependendo do cadastro técnico.
