# Relógio de luz do Mapa Comercial · Fenasoja 2028

[Ver o ciclo no mapa em 12 segundos](ciclo.mp4) · [Seis vistas nos quatro ambientes](parque.webp) · [Celular em retrato](retrato.webp) · [Fichas da Quadra D](fichas.webp)

Na vista da torre, a manhã abre uma faixa de luz de mel por entre fios claros de nuvem. Na mesma direção, o fim da tarde deixa o céu frio. Vire para o estacionamento posterior e o cobre aparece do outro lado. Na Rua Brasília, a luz muda de face nas coberturas do Pavilhão 3. O último trecho do vídeo mostra o operador arrastando o mapa durante a troca.

![Estudo com nuvens densas à esquerda e a solução final com nuvens altas à direita](nuvens.webp)

O estudo à esquerda dava a cada nuvem uma borda escura e concentrava massa demais ao redor do sol. A versão escolhida usa uma distribuição de nuvens altas, aberturas irregulares e transparência nas pontas. A faixa baixa recebe a cor do horizonte. Os recortes têm a mesma câmera, luz direta e exposição. O estudo é uma iteração interna desta PR. A `main` anterior não tinha esses dois ambientes estáveis.

![Torre em direções opostas e cobertura do P3, nas mesmas poses pela manhã e à tarde](luz.webp)

## O que o operador encontra

| Depois de | Luz fixa | Ação anunciada pelo relógio |
|---|---|---|
| Abrir uma visita | Padrão | Amanhecer |
| 1 clique | Amanhecer | Padrão |
| 2 cliques | Padrão | Entardecer |
| 3 cliques | Entardecer | Noite ou Amanhecer se a conta desabilitou a Noite |
| 4 cliques com Noite habilitada | Noite | Amanhecer |

O relógio da Gestão mantém duas posições para o mesmo Padrão. A seleção existe durante a visita e começa de novo ao trocar de usuário. Os acionamentos rápidos avançam na ordem de entrada. Uma única transição parte da combinação visível para o destino mais recente. O componente de visita que permite alternar dia e noite usa o mesmo estado.

O anel de SVG tem foco visível, texto do estado e do próximo clique, ícone distinto para cada ambiente, aviso em região viva e alvo de 44 × 44 px no celular. A troca do motivo dura 190 ms. O filete percorre o contorno uma vez em 600 ms. A técnica de traço é própria e tem como referência o [Border Beam do Libraries.dev](https://github.com/Jakubantalik/Libraries.dev/tree/main/packages/border-beam). Com movimento reduzido, a luz troca diretamente e o aviso de toque permanece legível.

## Como a luz chega ao parque

- **Orientação.** A planta usa −Z como referência, com giro positivo em direção a +X. As direções locais escolhidas são +52° com elevação de 10,5° e −128° com elevação de 7,5°. São lados opostos do parque sem pretensão de indicar o norte ou uma hora solar de Santa Rosa. O Padrão preserva a direção da base. A interpolação angular evita uma direção nula. As margens de sombra acompanham a projeção dos limites do parque sobre a câmera da luz.
- **Iluminação.** Os presets ajustam luz direta, preenchimento do céu e do chão, neblina, reflexão, disco e halo. A energia solar vai de 3,35 de manhã para 2,68 à tarde. O mesmo vetor orienta luz, disco e recorte de nuvem. A maior distância entre os vetores normalizados do céu, do disco e da luz nas capturas foi inferior a 2 × 10⁻¹⁶. A reflexão existente gira com o sol. A cena usa mistura em espaço linear e preserva a saída de cor dos caminhos direto e com pós-processamento, seguindo o [gerenciamento de cor do Three.js](https://threejs.org/manual/pages/color-management.html).
- **Nuvens.** A forma foi orientada pelos filamentos de [Cirrus fibratus do Atlas Internacional de Nuvens](https://cloudatlas.wmo.int/species-cirrus-ci.html) e pela relação entre céu e luz nas quatro referências do pedido. Um único campo de densidade original foi criado com ImageGen para a cena. As fotos não fazem parte dos arquivos distribuídos. No shader, a direção do raio determina a posição no céu. A mesma densidade regula a passagem do sol pelo véu. A segunda amostra ao longo da direção solar ilumina a borda. Gradientes explícitos mantêm a filtragem no fechamento de 360°. É uma aproximação de espalhamento em uma camada angular, sem simulação volumétrica.
- **Custo do material.** `public/maps/materials/park-cloud-density-v1.webp` tem 2.172 × 724 px, 67.650 bytes e SHA-256 `33dbdc707965412aa9ba37ede5ed13f1dacca26666c1b7f543c1325a7f4f00a1`. O canal vermelho contém dados sem conversão de cor. A estimativa para RGBA8 com mipmaps é 8,0 MiB. A textura é opcional e compartilhada por renderer. A abertura em Padrão fez zero solicitações desse recurso. O ciclo inteiro fez uma. A versão analítica clara permanece durante o carregamento ou se a decodificação falhar.
- **Continuidade.** Os materiais e as luzes recebem valores no mesmo canvas. A luz do relógio dura nominalmente 680 ms. A Noite mantém a rede e as curvas anteriores com avanço de tempo acelerado em 4,4× na troca pelo relógio. Ao sair da Noite, a direção é preparada no escuro. O letreiro do portão usa uma variante única de material. As luzes estáticas da atração podem ficar acesas à noite sem iniciar a física dos brinquedos. A chuva suprime o disco e reduz a luz direta. A Rede Hidrológica recupera a luz técnica e devolve a seleção ao sair. A iluminação local da atração e os interiores têm precedência temporária. O relógio não adiciona temporizador de passagem de horas.

## Conferência no mapa de produção local

- A Gestão recebeu dados sintéticos. Houve arraste, zoom, troca por Enter e Espaço, cinco acionamentos rápidos, toque e teste com Noite desativada e movimento reduzido. A câmera e a ficha permaneceram durante as trocas. Os cinco estados foram lidos em Amanhecer, Padrão e Entardecer. O ensaio de continuidade acompanhou uma mudança de situação na cópia de teste. [Resultados dos fluxos](fluxos.json).
- O modo Vendas, a chuva, a hidrologia e a atração devolveram Entardecer. A passagem do P1 ao P3 usou saída e busca, pois o P1 não oferecia atalho direto para o P3. Também foi exercitado o atalho interno P13 → P3. No retorno dos três percursos, as diferenças de posição e alvo foram zero. Houve consulta aos módulos 125 do P1 e 90 do P3 em ensaio separado.
- O [teste anônimo do Parque Completo](publico.json) percorreu sete pavilhões autorizados na projeção de teste e três setores em desktop e retrato. Verificou Lista sem WebGL2, retirada de publicação, resposta de rede indisponível e recuperação no mesmo canvas após perda de contexto provocada. A compilação sem diagnóstico confirmou um relógio na Gestão e nenhum no público, sem camada de iluminação noturna no Parque Completo. O teste passou a esperar o título definitivo do lote depois de encontrar o título provisório da ficha.
- **Comparação de pixels.** Antes de comprimir as pranchas, as imagens de Padrão nos perfis Clássico e Natural quente coincidiram com a base em 100% do recorte de 1.366 × 282 px abaixo dos emblemas na Rua Brasília. Ao voltar de Amanhecer, o mesmo recorte reteve pelo menos 99,9849% de pixels idênticos. O maior desvio foi 4 em 255 em um canal. Na área maior de 1.366 × 578, com emblemas e elementos animados, até 0,474% dos pixels de Padrão e 1,959% de Noite diferiram da base em mais de três níveis. Há diferenças residuais de animação, do portão e dos brinquedos em Noite. [Câmeras e diferenças por vista](imagem.json).

## Abertura e navegação

MacBook Air M5, macOS 26.6, Chrome 158.0.8127.108, WebGL2 via ANGLE Metal no Apple M5. Janela de 1.366 × 768, buffer de 1.366 × 704, DPR 1, exposição 0,93 e aparência Natural quente. Cinco pares frios por perfil em ordem alternada, total de 20 aberturas diretas na Gestão. A rede emulada foi de 8/2 Mb/s e 35 ms. Nenhuma falha nas 20 aberturas ou perda de contexto espontânea.

| Métrica | Fluidez na main | Fluidez na PR | Detalhe na main | Detalhe na PR |
|---|---:|---:|---:|---:|
| Navegação → primeiro gesto visível, mediana em ms | 4.833,5 | 4.852,2 | 4.838,0 | 4.849,2 |
| Abertura P25–P75 em ms | 4.803,9–4.840,7 | 4.804,4–4.858,0 | 4.814,6–4.956,6 | 4.820,1–4.854,4 |
| Abertura p90 em ms | 4.859,6 | 4.946,4 | 5.130,4 | 4.862,7 |
| Primeiro gesto → quadro em ms | 28,8 | 30,0 | 30,9 | 29,9 |
| Clique → ficha correta em ms | 130,3 | 130,5 | 129,7 | 130,7 |
| Órbita, mediana do p95 em ms | 16,755 | 16,755 | 16,755 | 16,700 |
| Órbita, chamadas de desenho por quadro | 552 | 552 | 571 | 571 |
| Programas no fim da jornada de abertura | 275 | 275 | 284 | 284 |
| Bytes de recursos locais concluídos até o gesto | 2.509.961 | 2.514.923 | 2.509.955 | 2.514.917 |

A variação entre medianas foi de +0,39% em Fluidez e +0,23% em Detalhe. A mediana das diferenças pareadas foi +48,3 ms e +11,2 ms, respectivamente. As distribuições se sobrepõem. O relógio ficou dentro da margem de 5% de Fluidez. A implementação acrescentou 4.962 bytes ao conjunto de recursos locais observado, sem requisitar o WebP de nuvens antes do gesto. O valor soma `transferSize` dos recursos locais concluídos e exclui o documento HTML. Esta PR mantém a abertura próxima à da [PR anterior do parque](../park-realismo-2028/README.md). A meta histórica de 10× continua fora do resultado medido.

O primeiro gesto exige mudança da matriz da câmera, avanço de quadro, cena essencial pronta, controles ativos e saúde `ready`. O script registra o próximo callback do navegador e verifica a ficha do lote conhecido. A órbita usa 90 intervalos por execução, só quando o renderer avançou. Não houve pausas acima de 50 ms nas órbitas. Esses intervalos incluem o agendamento do navegador e não isolam tempo de GPU. [Dados individuais, quartis e diferenças pareadas](tempos.json).

## Custo de mudar a hora

Na Rua Brasília, o ensaio percorreu o ciclo duas vezes por perfil com a câmera parada, em oito cliques por perfil. A referência anterior só oferecia a troca manual entre dia e Noite como estados fixos. Medimos essa ida e volta nos dois perfis para controle. A instrumentação de `linkProgram` estava ligada apenas nesse ensaio.

| Indicador | Fluidez · LOW, direto | Detalhe · HIGH, compositor |
|---|---:|---:|
| Base, Padrão → Noite em ms | 2.995,5 | 2.995,5 |
| Base, Noite → Padrão em ms | 2.264,8 | 2.264,6 |
| PR, primeiro Amanhecer em ms | 727,9 | 729,7 |
| PR, Padrão → Entardecer em ms | 679,4 e 680,5 | 681,4 e 690,9 |
| PR, Entardecer → Noite em ms | 650,7 e 679,0 | 682,5 e 691,2 |
| PR, Noite → Amanhecer em ms | 513,2 | 514,2 |
| PR, clique → primeiro avanço do renderer em ms | 30,6–48,3 | 33,2–50,1 |
| PR, maior p95 dentro da troca em ms | 16,80 | 16,77 |
| Chamadas na câmera inicial, base e PR | 496 | 515 |
| Chamadas durante mudança de direção do sol, mediana por troca | 837 | 859 |
| Chamadas na entrada em Noite, base e PR | 506 | 525 |
| Resolução do mapa de sombras | 1.024² | 2.048² |
| Programas antes do clique, base e PR | 276 | 285 |
| Novos programas, base → PR | 1 → 0 | 0 → 0 |
| Texturas antes → depois do ciclo na PR | 115 → 116 | 142 → 143 |

A maior diferença de custo durante a troca vem da atualização das sombras com o sol em movimento. A cena volta a reutilizá-las quando a luz se fixa. Nos 16 cliques, o mesmo canvas, renderer, câmera, céu, luz, textura de ambiente, alvo de sombra, DPR e buffer foram mantidos. A contagem de dois contextos WebGL2 inclui a sondagem inicial de capacidade e o canvas do mapa. Nenhum contexto foi criado durante as trocas. Não houve intervalo superior a 50 ms entre quadros ativos. O maior atraso do clique até o primeiro avanço do renderer foi de 50,1 ms.

**Repouso.** A primeira sonda misturava os últimos 150 ms de observação com os quadros da transição. Em Detalhe apareciam intervalos próximos de 50 ms depois de a luz estabilizar. Repetimos os controles encerrando a medida quando os valores do céu atingem o destino. O campo `afterSettlingMs` conserva a cauda separadamente. A contagem em repouso usa `scene.onBeforeRender`, pois um quadro do compositor pode avançar o contador do renderer várias vezes.

Na vista da torre sem emblemas visíveis, passaram zero ou um quadro do parque em cada janela de 1,25 s após estabilização, nos dois perfis. Na Rua Brasília, com cinco emblemas, a animação existente dos indicadores gerou 25 a 27 quadros em Detalhe, inclusive no Padrão. Em Fluidez foram zero ou um. O relógio devolve a cena à [renderização sob demanda do R3F](https://r3f.docs.pmnd.rs/advanced/scaling-performance). O parque pode continuar desenhando por outras atividades visíveis.

## Entrega e publicação

- [Reprodução completa](reproducao.md) e [arquivos tocados](arquivos.txt). O estado e a sessão ficam em `lightClock.ts`, `useCommercialMapStore.ts` e `ManagedMapPreferences.tsx`. O controle vive em `MapLightClock.tsx`, `FenasojaMapIcons.tsx` e `map-light-clock.css`. O ajuste visual se concentra em `commercialMapEnvironment.ts`, `CommercialMapEnvironment.tsx`, `parkTwilight.ts` e `clockClouds.ts`. O cache, a rede noturna, os letreiros e a atração acompanham a mesma seleção.
- Typecheck e build de produção passaram. Os 154 testes focados e o teste adicional de compartilhamento da textura passaram. A suíte limpa da candidata terminou com 4.711 sucessos e [80 falhas já presentes na base](falhas-base.txt), em 46 arquivos. A base teve 4.704 sucessos. A comparação por caminho e nome completo deu diferença zero nas falhas. Uma execução concorrente anterior registrou também `window is not defined` em um timer do Sonner após o encerramento de `CustomersPage.test.tsx`. O arquivo isolado passou nas duas revisões, e a execução integral isolada terminou sem o erro extra.
- **Limites.** O retrato foi exercitado em Chrome com toque simulado e WebKit 26.5 de desktop, em 390 × 844, DPR 1. Faltam iPhone com Safari e Android de entrada físicos. A prova comercial é local. A seleção não grava preferências nem altera dados em produção. Não houve validação desta revisão no domínio publicado.
- **Lovable.** Projeto [Fenasoja Log](https://lovable.dev/projects/756eeb64-0d44-4171-b445-f8a60f0492c0). Na preparação, a revisão indicada no editor era `d137aa810`. Depois da aprovação do Léo e do merge, conferir que o editor importou a revisão de integração da `main`, abrir a prévia, validar o ciclo e a ficha na Gestão e confirmar a ausência do relógio no Parque Completo em janela anônima. Publicar a atualização do projeto existente pelo fluxo autorizado. Registrar a revisão implantada e a assinatura do arquivo de entrada entregue pelo domínio. Repetir os testes de leitura antes de declarar a versão no ar.
- **Reversão.** Reverter a PR no GitHub e republicar o build anterior pelo mesmo fluxo. Não há migração, preferência de conta ou dado comercial a desfazer.
