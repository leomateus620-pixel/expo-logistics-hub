# Parque e redes da Infraestrutura

## Como conferir pelo mapa

No cabeçalho, **Elétrica** destaca postes, transformadores e vãos indicativos. **Hidráulica** destaca os pontos e diferencia distribuição de água e alimentação dos hidrantes. Os dois controles funcionam em conjunto e preservam o enquadramento do parque.

Ao entrar no Portal ou na comissão, quem tem permissão de consulta já inicia o preparo da cena e das três plantas em segundo plano. Ao trocar de menu, o mapa pausa a renderização e os controles, mantendo a câmera e as camadas. A cena permanece na memória desta aba durante a navegação na Infraestrutura e no Portal e por mais 30 minutos após sair dessas áreas. Voltar renova a janela. Recarregar a página ou sair da conta encerra essa sessão.

O retorno exige nova confirmação de acesso. Mudanças de usuário, organização, edição e permissões separam as cenas. As plantas privadas ficam fora da persistência em disco do portal. Uma mudança de montagem atualiza a elétrica. A abertura de uma demanda atualiza os marcadores operacionais e preserva as plantas. A revisão da base é consultada separadamente.

Em **Água e hidrantes** ou em **Energia e pontos → Rede elétrica**, a prévia exibe a planta sobre os contornos do parque. Use **Expandir planta** para aproximar e percorrer o desenho. **Ver mapa** abre a mesma rede na cena 3D. Na hidráulica, **A0** e **A2** permitem consultar separadamente as duas fontes.

Use **Camadas** para trocar de perfil ou mostrar só os elementos necessários. **Somente base** isola a geometria para conferência. A busca aceita um código técnico, nome de local, protocolo, identificação de quadra ou lote. A seleção de um grupo abre a escolha dos itens. O botão de retorno leva à posição anterior da lista. Na ficha da obra, confira responsável, última medida, checklist, trechos e evidências. **Enquadrar** abrange o conjunto de geometrias. Fechar a ficha preserva a câmera.

Para registrar uma intervenção, escolha **Marcar no mapa**, o tipo geométrico e os vértices. Confira o traçado e seu vínculo antes de salvar. A ação de mover cria uma versão. A revisão oficial da planta permanece sob gestão da origem. Se ela mudar, confira a referência e a linhagem antes de reassociar uma marcação. A ferramenta de desenho e a revisão elétrica têm autorizações diferentes.

### Obras no parque

1. Selecione a estrutura ou o lote e toque em **Criar obra aqui**. Outra entrada é **Obras → Nova obra**. Procure o local pelo nome, quadra ou lote. Confira o nome da planta antes de escolher a modalidade.
2. Preencha setor, disciplina e responsável. A lista usa os vínculos ativos da comissão. **Adicionar nome** registra um responsável local na obra. Para operar o sistema, a pessoa precisa de conta e vínculo próprios.
3. Em **Checklist por etapas**, ajuste as sugestões ou digite uma descrição por etapa. Enter avança para a próxima linha. Cada etapa vale uma fração igual. Os métodos por quantidade, peso ou medição direta continuam disponíveis.
4. O ícone flutuante identifica a modalidade por uma barreira, um edifício ou um ciclo. O símbolo menor indica a situação. Abra a ficha pelo ícone, pela porcentagem ou pela lista **Obras**. Em locais compartilhados, o agrupamento permite escolher a obra.
5. A coordenação ou o responsável vinculado confirma a data de cada etapa. O primeiro aceite verifica a autorização de início. O último encerra a execução. Obras permanentes exigem foto e as provisórias mantêm o controle de recolhimento. Adicionar uma etapa durante a execução recalcula o percentual e conserva os aceites anteriores.
6. Use o clipe da etapa para anexar ou consultar fotos e PDFs. **Fotos e anexos** reúne os arquivos da obra. **Anexos** na barra do parque abre o acervo da edição. Selecione **Ver obra no mapa** para voltar à ficha. A carteira e o acervo lateral consultam os mesmos registros privados.

Para reproduzir o ensaio no ambiente local de [validação](ENSAIOS.md), use `node scripts/infraestrutura/acceptance.mjs banco work-checklist` e `node scripts/infraestrutura/acceptance.mjs parque map-checklist map-checklist-mobile`. A validação usa o inventário e a planta privados, PostgreSQL e PostgREST locais e identidades de teste. As imagens geradas pelo ensaio ficam fora do repositório.

### Fontes e limites

| Elemento | Referência | Como interpretar |
| --- | --- | --- |
| Parque, lotes, pavilhões e interiores | Projeto autorizado na consulta `park` | A mesma malha, câmera, materiais, modelos, vegetação e iluminação do renderizador comercial. Preços, compradores, contratos e carrinho ficam fora dessa consulta. |
| Distribuição, hidrantes e pontos | A0 de infraestrutura com revisão de 17/11/2026 | Traçados e símbolos vetoriais registrados no plano local XZ. As árvores impressas foram ignoradas. |
| Diâmetros, nós e conexões da planta complementar | Camada A2 | A referência permanece separada. A proximidade entre duas linhas de datas distintas não basta para transferir o diâmetro ou o estado de conservação. |
| Postes | Símbolos laranja do A0 | A haste é exibida no centro do símbolo A0, registrado no plano local XZ. A conferência de divisas e vias usa essa mesma posição. |
| Equipamentos e vãos da rede elétrica | Postes do A0, identificação da comissão nos símbolos A3 e montagem fotografada na Exporural | A ficha distingue a identificação do equipamento, a representação do suporte e o vínculo técnico aprovado. Os vãos seguem alinhamentos de postes e têm caráter indicativo. |
| Atendimento, obras, equipamentos revisados e suprimentos | Camadas do próprio contexto da Infraestrutura | Cada ficha usa o mesmo ID da operação. Uma atualização da fila invalida a camada dinâmica, sem alterar o desenho do parque. |

A referência `2026.4` identifica a planta. A edição do atendimento é outra dimensão. Use os hashes abaixo para escolher a folha na reextração. Os nomes de dois PDFs no Drive começam por “A3”, mas seus títulos internos e conteúdos são distintos.

| Arquivo de origem | Identificação interna e uso | SHA-256 |
| --- | --- | --- |
| `A0 - FENASOJA - Paque-Parque Completo - Infra.pdf` | Parque Completo, 17/11/2026. Base de infraestrutura da edição. | `b0e22da1324aeb8e236e4b17ed50a527c4ebd84392fab0d2ee4f3e82861a5f98` |
| `A3 - Fenasoja - Indicação dos Postes.pdf` | A3, 19/03/2026. Símbolos de postes e marcas verdes. | `bbe9603392feb499fd0f2bc604f61e79dbf2a841504b92848253f9f9b9f679ce` |
| `A3 - Fenasoja - Indicação dos Postes - Sem imagem.pdf` | A2, 30/04/2026, 07:23:59. Título impresso “Planta Hidráulica”, escala 1:1500. | `8f99aeb3ed0eacaf690555ab418ba018696a7ffd2d1e626830cf88792323f538` |
| `A2-Fenasoja - Parque - Rede Hidro sem imagem.pdf` | A2, 30/04/2026, 07:25:22. Extração dos traçados e registros da folha complementar. | `a526bac188a7f7af6e7549dfe41c0539859c1a37fc892d29379454b774af49f1` |
| `A2-Fenasoja - Parque - Rede Hidro com imagem.pdf` | Variante com imagem para conferência visual. | `edcfbc828c0c62de640c850ebbbe2d7cf423f49b8383c2fa93c3dc670237b64c` |

## Registro da folha A0

A extração em [atlas/extract.py](../../scripts/infraestrutura/atlas/extract.py) usa o vetor do PDF e a rotação da página. Lê círculos por camada, elimina contornos repetidos do mesmo símbolo e recupera o eixo dos traços largos a partir dos pares de triângulos exportados pelo CAD. Preserva o índice de desenho e as posições da folha em `uv`.

A primeira transformação afim usa referências recorrentes. Para alinhar limites locais, o processo poligoniza a malha exterior, reconcilia 277 geometrias cadastrais e confere os números dos 276 lotes codificados por quadra. A revisão da Exporural entra no ensaio pelo histórico aprovado do projeto. A interpolação local por triângulos usa 385 controles e 738 faces com orientação preservada. Os traçados são divididos nos limites desses triângulos antes de projetar. O resultado contém 603 segmentos para 35 traçados. A unidade de desenho XZ não representa latitude, longitude nem distância física sem calibração.

| Verificação da revisão | Resultado no conjunto de ensaio |
| --- | --- |
| Distribuição | 29 trajetos e 118 trechos de origem. O conjunto de lotes com interseção geométrica contém 98 IDs. |
| Alimentação dos hidrantes | 6 trajetos e 27 trechos de origem. O conjunto de lotes com interseção geométrica contém 36 IDs. |
| Símbolos de água | 16 hidrantes, 21 pontos de irrigação, 4 poços, 9 reservatórios, 1 entrada e 3 símbolos sem classificação adicional. |
| Postes | 406 posições no A0. Foram reconhecidos 404 marcadores da base anterior. Há dois identificadores próprios da folha. Quatro referências anteriores sem equivalente ficam fora da montagem A0. |
| Limites | A extração associa 141 dos 406 postes a lotes exteriores. No cadastro de ensaio, 114 desses centros estão no polígono do lote associado. Dos 406 centros, 27 tocam polígonos de via. |

Na consulta PostGIS ao cadastro servido em 2028, revisão `2026.4`, os totais foram os mesmos. Dos 27 centros que tocavam vias, nenhum interceptava um lote nessa base. O mapa preserva os centros da folha A0, inclusive quando há divergência com a divisa cadastrada. A posição física e a precisão em campo exigem levantamento próprio.

Há duas tangências de fim de tubo na borda compartilhada de Q-P-03 e Q-U-01. Em XZ, só o ponto final é ajustado à borda já tocada na folha. A origem fica disponível. Seis postes e um símbolo de irrigação junto à borda têm um lote de referência identificado na extração. A associação por lote preserva a posição vetorial do símbolo. A conferência compara conjuntos de IDs e preserva toques nas bordas, múltiplos polígonos e vazios internos. Somar os dois totais de lotes pode contar o mesmo local duas vezes.

## Montagem elétrica

A A3 contém 408 centros de postes e 20 marcas verdes. A comissão identificou os 13 símbolos quadrangulares como transformadores em locais que a planta hidráulica também identifica como hidrantes. Os sete símbolos circulares correspondem a caixas d’água. As categorias são independentes. Ao alternar da elétrica para a hidráulica, o mesmo local pode mostrar equipamentos diferentes.

| Sufixos dos códigos `transformer-ref-` da origem | Interpretação operacional | Referência de montagem |
| --- | --- | --- |
| 002 a 007, 013 a 017 | 11 transformadores nos locais dos hidrantes | O algoritmo anterior sugeriu o poste mais próximo dentro do limite de derivações e descartou ligações bloqueadas. A ficha técnica registra o vínculo físico conferido. |
| 019 e 020 | 2 transformadores nos locais dos hidrantes | A identificação se apoia na indicação da comissão. A origem não individualiza o poste. |
| 001, 008 a 012 e 018 | 7 caixas d’água | Preservar o símbolo hidráulico e o histórico da marca A3. Esses códigos ficam fora da contagem elétrica da planta. |

Na montagem anterior, 15 marcas usavam uma derivação inferida e cinco usavam suportes locais de apresentação. Das quinze, quatro eram caixas d’água. Das cinco, três eram caixas d’água. Nos onze equipamentos com um poste sugerido, a posição de origem do equipamento, a posição A0 do poste e o vínculo validado em campo têm procedências distintas. Um vínculo técnico de montagem em poste contém o ID do poste, a altura, a orientação e o afastamento. O ícone, os terminais e a área de seleção acompanham a montagem resolvida. Uma revisão de campo também pode estabelecer montagem em base ou fachada. Se houver instalação elétrica comprovada no local de uma caixa d’água, a ficha revisada fornece a evidência elétrica independente do símbolo hidráulico.

A Exporural tem um conjunto adicional documentado em Q-R-34. As fotos `WhatsApp Image 2026-10-25 at 01.31.28.jpeg` e `WhatsApp Image 2026-10-25 at 01.31.41.jpeg` mostram o transformador sobre plataforma entre dois postes. Seus SHA-256 são `11dd8792c85d1022578f7b328469ecb899e53ece1440b3e88706505ea1b1be0a` e `fdfe049fddce77e782cb26f30452ff3d4064bebe7a2bbea887e7988b469091e8`. A representação depende da geometria vigente desse lote. As fotos documentam a disposição dos apoios. As dimensões do modelo são proporcionais. A pasta de plantas consultada não trouxe fotos identificadas dos transformadores em frente aos pavilhões. [Registro da implantação da Exporural](../exporural/2026-10-25-soy/permanent-placement.md).

Em C1, inclusive junto à fachada e à Rua Uruguai, as hastes 321 e 322 seguem os centros da folha A0. A posição da fachada pode ser comparada no mapa quando houver divergência cadastral.

## Comparação das plantas hidráulicas

As duas exportações CAD de 30/04/2026 têm as mesmas palavras, nas mesmas posições. Coincidem exatamente 1.977 operações de desenho da camada hidráulica geral, 413 da CORSAN, 45 de caixas e hidrantes, uma da extensão de automóveis e 184 de edificações. A folha A2 detalha 21 registros, 87 torneiras e 246 trechos, dos quais 220 são de distribuição e 26 alimentam hidrantes. O A0 traz o traçado da edição. Os diâmetros e os registros do A2 são consultados na própria folha.

A diferença gráfica aparece em `INFRA-HIDRÁULICA-CONHECIDA`. Das operações nessa camada, 2.155 têm exatamente o mesmo desenho. A exportação das 07:23 divide duas operações contínuas da folha das 07:25 em 113 comandos. Ao emparelhar os triângulos pelas arestas, os comandos produzem 110 partes de um tracejado e cinco pequenos fechos de faixa. Os centros do tracejado acompanham dez eixos contínuos da segunda folha. A maior distância dos extremos de cada parte ao eixo correspondente ficou abaixo de 0,022 ponto de PDF. É uma medida de concordância gráfica entre arquivos.

Os dez eixos já estão representados pelos trechos `hydro-distribution-` 007, 011, 012, 013, 057, 058, 087, 088, 108 e 109. Ambas as folhas mostram o trecho 109 tocando um contorno de edificação perto de um registro e da indicação “Ban. Fem.”. O contato ocorre a menos de 0,3 ponto da extremidade. A comparação preserva o trajeto e os símbolos. Para deslocar um trecho no parque, registre a correção técnica e sua origem.

## Interferência e aviso

Na base de ensaio, a comparação com 26 polígonos cadastrados de pavilhões, edifícios, restaurantes, sanitários e administração identificou 5 dos 35 trajetos A0 tocando 3 estruturas. Na A2 foram 15 dos 246 trechos tocando 7 estruturas. São conjuntos com cobertura e segmentação diferentes. Essa conferência de projeção horizontal não determina profundidade, percurso executado ou falha de instalação.

A avaliação por lote consulta os polígonos vigentes, usa limites espaciais e confere a interseção exata no servidor. O mapa indica o que pode ser verificado na planta. Sem calibração e margem aprovadas, **Conferir em campo** continua no documento. Uma consulta sem cruzamento detectado não autoriza escavar ou cravar. O recorte contém apenas o lote solicitado e os trechos pertinentes. O aviso depende de texto aprovado, conferência do ocupante e versão. Troca do ocupante ou alteração da referência bloqueia o envio anterior.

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

| Série na última execução completa | Vista aérea | Pavilhões | Exporural | Gastronomia | Interior |
| --- | ---: | ---: | ---: | ---: | ---: |
| Gestão e Infraestrutura, só a base | 0 | 0 | 0 | 0 | 0 |
| Gestão anterior e atual, só a base | 0 | 0 | 0 | 0 | 0 |
| Gestão anterior e atual, com as placas | 0 | 0 | 0 | 0 | 0 |

A tabela conta pixels RGB diferentes, sem tolerância. Num ensaio anterior da mesma árvore, o interior na primeira série teve 87.108 pixels distintos, diferença absoluta média de 0,0684 por canal na escala de 0 a 255, nenhum canal com variação superior a 10. A câmera, os 5.126 triângulos e as 21 chamadas de desenho coincidiram. A diferença não reapareceu na repetição integral. Não foi aplicado retoque, recorte ou ajuste de tolerância. A causa da variação pontual permanece indeterminada.

Para conferir a classificação elétrica e o comportamento da seleção, use o ensaio do mapa e o das plantas nos menus de rede. Confira a origem do objeto, o tipo de montagem e o retorno à seleção em cada vista. [Mapa 3D](../../scripts/infraestrutura/map-network-highlights.mjs) e [plantas expandidas](../../scripts/infraestrutura/network-sheets.mjs).
