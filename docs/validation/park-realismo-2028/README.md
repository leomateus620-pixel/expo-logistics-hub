# Fenasoja 2028 · da vista aérea ao Pavilhão 3

**[Assistir ao mesmo passeio nas duas versões](passeio.mp4)** · [Abertura](abertura.mp4) · [Busca e navegação](consulta.mp4) · [Módulo 34 e volta ao parque](p13.mp4) · [Parque Completo](publico.mp4)

Na descida pela Rua Brasília, siga as juntas da cobertura do Pavilhão 3. Elas separam as chapas mesmo quando as nervuras ficam pequenas demais para a tela. Ao nível do passeio, observe o encontro do vidro com o caixilho e a textura do asfalto. Depois da sombra do Arvoredo, procure a torre entre as árvores da Expo Rural e a abertura azul acima do estacionamento.

![Rua Brasília, Pavilhão 3, Arvoredo e Expo Rural](percurso.webp)

[Recortes 1:1](recortes.webp) · [Vista geral nas duas rotas](rotas.webp) · [Primeira imagem útil e acabamento](etapas.webp) · [Base, materiais e luz](laboratorio.webp) · [Circulação, hachuras e cadastros](setores.webp)

As colunas seguem a ordem base e candidata. Para comparar a luz, o filme principal alinha cortes por posição de câmera, inclui movimentos de órbita nas malhas reais e intercala dois quadros fixos próximos ao chão. Essas tomadas usam limites ampliados só no laboratório. Os vídeos de busca, entrada no pavilhão e consulta pública usam as interações da aplicação, sem reposicionar a câmera por código. A abertura filmada é local. O desempenho foi medido separadamente, sem a captura de vídeo.

Na inspeção de cinco recortes com ordem aleatória e sem rótulos, as diferenças mais claras foram as juntas da chapa, o grão do asfalto e a formação de nuvens. O relevo da borda do vidro é discreto. A parede ainda parece uniforme em algumas incidências e a copa foi difícil de distinguir nessa distância. A redução de sobreposição da folhagem foi mais evidente na contagem de fragmentos. Essa leitura não substitui uma avaliação de campo pela equipe do parque.

## Quanto tempo até poder mover o parque

MacBook Air M5, macOS 26.6, Chrome 158.0.8127.108, ANGLE Metal WebGL2, tela a 60 Hz, janela de 1.366 × 768, DPR 1, perfil HIGH, Natural quente, 8 Mb/s de download, 2 Mb/s de upload e 35 ms de latência. Dados saneados, serviços locais, dez pares alternados por condição. A validação exige dados autorizados, cena saudável, controles ativos, matriz alterada, quadro novo e consulta bem-sucedida.

| Jornada | Base | Candidata | Ganho | Pares mais rápidos | Falta reduzir para 10× |
|---|---:|---:|---:|---:|---:|
| Gestão fria | 5.388,4 ms | 4.907,5 ms | 1,10× | 10/10 | 4.368,6 ms |
| Gestão quente | 2.752,6 ms | 2.245,3 ms | 1,23× | 10/10 | 1.970,0 ms |
| Parque Completo frio | 3.657,8 ms | 3.262,4 ms | 1,12× | 9/10 | 2.896,6 ms |
| Parque Completo quente | 1.554,4 ms | 1.187,4 ms | 1,31× | 10/10 | 1.032,0 ms |

**Nenhuma jornada chegou a 10×.** Na Gestão fria o usuário ganha cerca de meio segundo. O maior efeito veio de retirar a espera entre lotes de programas já ligados e envios de texturas essenciais. A etapa de envio caiu de 150,5 para 2 ms. Já a montagem sozinha levou 830,5 ms, acima dos 538,8 ms de toda a meta. A rede e os módulos da rota continuam no caminho crítico.

No público frio os bytes concluídos na liberação passaram de 1,58 MB para 1,34 MB. A liberação mais cedo muda o corte da coleta. Depois do gesto as duas versões já tinham recebido cerca de 1,58 MB, com diferença de apenas 1.672 bytes de JS. A transferência inicial da Gestão aumentou 1.708 bytes. O mapa usa uma textura opcional nova de 88.040 bytes após a interação.

Houve **80 entradas válidas em 80**, uma recuperação automática de programa na base e nenhuma perda espontânea registrada. O p95 mediano dos intervalos ficou em 16,7 ms. Não houve pausa acima de 50 ms nas janelas de movimento amostradas. A ficha continuou perto de 130 ms na Gestão fria e 61 ms no público frio. Diferenças pequenas de resposta e consulta são inconclusivas. O p90 de pressão até quadro da Gestão fria subiu de 31,2 para 35,2 ms. O de Enter até ficha pública quente foi de 66,1 para 73,5 ms. Na sonda isolada, a mediana combinada do tempo de GPU aumentou 0,35 ms em HIGH e 0,28 ms em ULTRA. Esses pontos merecem acompanhamento.

O primeiro arraste válido funcionou durante o refinamento. A tentativa sobre a tela de bloqueio anterior à liberação foi interceptada e não é reaplicada. A fila visual da Gestão fria terminou aos 13,77 s e a do público frio aos 8,64 s. Esse marco é uma aproximação do acabamento. Não garante que toda textura opcional já esteja residente na GPU.

| Evidência | Onde revisar |
|---|---|
| Abertura, P25–P75, p90, diferenças pareadas, resposta, consultas, p50/p95/p99, custo e refinamento | [Desempenho](desempenho.md) · [80 amostras com intervalos](amostras.json) |
| Dependências, quadro apresentado, P13, retenção, modos de luz, toque e projeção pública | [Controles](controles.md) · [Resultados e câmeras](controles.json) |
| Portal imediato e preparado, toque com CPU 3×, custo de árvore e sombra de LOW a ULTRA | [Ensaios isolados](sondas.md) · [Blocos de coleta](sondas.json) |
| Inspeção anterior ao código e correspondência de cada edifício, escalas, orçamento e origem | [Matriz](diagnostico.md) · [Materiais e passes](materiais.md) |
| Identificação dos builds, inventários, câmeras, scripts e comandos | [Reprodução local](reproducao.md) · [Falhas por arquivo e teste](falhas.txt) |

## Entrega e reversão

Os arquivos de produto estão em [canvas](../../../src/features/commercial-map/components/canvas) e [utils](../../../src/features/commercial-map/utils). A PR altera as superfícies fotográficas, cruzamentos e pavimento, céu e reflexo, normais e recorte de folhas, preparo de programas, janela de refinamento e normalização de busca. O único novo arquivo servido é [a amostra de asfalto](../../../public/maps/materials/park-asphalt-v1.webp). Os ensaios ficam em scripts de QA. As pranchas, vídeos e medições ficam nesta pasta, fora dos recursos do mapa.

A Gestão e a publicação usam o mesmo acabamento onde a cena é compartilhada. A publicação preserva a projeção anônima, o dia estático, a Lista e a consulta separada de detalhes. Permanecem os IDs, polígonos de seleção, dados territoriais, contratos, vendas, preços, cálculos, permissões e endereços públicos. As correções de cadastro necessárias ao ensaio de cessão estão limitadas à prévia local.

Typecheck e build de produção passaram. Os oito arquivos selecionados passaram com 88 testes. A suíte integral produziu 4.704 sucessos e 80 falhas em 46 arquivos. As 80 falhas também ocorreram na base, que tinha 81 falhas em 47 arquivos. Não há erro novo de shader ou console reproduzido no percurso normal. O teste de falha deliberada de textura é separado. Após dez ciclos públicos o heap aumentou nas duas versões. A nova coleta aponta o código compilado como maior componente de crescimento, com um canvas e contadores de GPU estáveis. A build continua com avisos de tamanho de chunk.

Permanecem sem prova física um segundo notebook, Android de entrada e Safari em iPhone. Também faltam uma ortofoto local calibrada do asfalto, comparação completa com KTX2 e com um novo pipeline de geometria, cronometragem por GPU de todas as camadas individuais e dez ciclos combinando todos os modos da Gestão. O ensaio de dez ciclos repetiu P13, ficha e Lista no público. Os demais modos foram exercitados em separado. Não houve leitura de QR físico, auditoria integral de cada árvore e cada texto em todo zoom, nem operação de produção.

Para reverter, reverta a PR inteira e publique novamente os arquivos estáticos do build anterior. Não há migração, limpeza de inventário ou restauração de contratos. A separação em commits permite investigar as superfícies independentemente do agendamento do renderer.

A revisão técnica confrontou a instalação com [cor no Three.js](https://threejs.org/manual/pages/color-management.html), [renderização sob demanda no Fiber](https://r3f.docs.pmnd.rs/advanced/scaling-performance), [práticas de WebGL](https://developer.mozilla.org/en-US/docs/Web/API/WebGL_API/WebGL_best_practices) e [inspeção de desempenho no Chrome](https://developer.chrome.com/docs/devtools/performance/reference). A validação dos pontos de inserção foi feita contra os shaders da r170 instalada.
