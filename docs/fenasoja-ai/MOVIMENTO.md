# Recepção diária e movimento

A cápsula, a recepção e a conversa partilham a mesma esfera. O painel fixa-se à margem inferior do Portal, com área segura e altura limitada à janela visível. A chegada não move o foco. Quem entrar no painel pelo teclado pode interromper a fala ou recolher com Escape. A projeção de fala e o cartão têm funções diferentes. A locução inicial curta não lê o relatório. A leitura dos dados é uma ação explícita, sujeita à nova verificação de acesso.

## Decisões por referência

| Referência | Decisão para o Portal |
| --- | --- |
| [01 · affectUI](https://www.affectui.com/guides/show-what-ai-agent-is-doing) | Mostrar o estado atual pela ação disponível. Durante a preparação já é possível interromper. Se o navegador bloquear o áudio, oferecer Ouvir. |
| [02 · Motion](https://motion.dev/docs/animate) | Usar `motion/mini` e a animação nativa do navegador na passagem entre cápsula e cartão. Cancelar a transição ao trocar de modo e respeitar movimento reduzido. |
| [03 · Anime.js](https://animejs.com/documentation/timeline/) | Sobrepor a chegada do título e o assentamento do cartão. O dado e o botão ficam disponíveis desde o primeiro quadro. |
| [04 · Remotion Skills](https://github.com/remotion-dev/skills) | Dividir o ensaio em cenas reproduzíveis, da primeira recepção à segunda entrada, com retorno em outra data. Usar o relógio do laboratório e dados sintéticos. |
| [05 · Lottie Web](https://github.com/airbnb/lottie-web) | Dois traços de vapor em SVG e CSS fazem o gesto curto do café. O servidor indica a ocasião. Não há arquivo de animação externo. |
| [06 · Manim](https://docs.manim.community/en/stable/reference/manim.mobject.graphing.probability.BarChart.html) | Calcular cada fração na mesma escala da barra. Identificar os valores em texto, inclusive quando a liderança é compartilhada. |
| [07 · Motion Canvas](https://motioncanvas.io/docs/time-events/) | Usar o início real da reprodução para acender o horizonte. Nenhum atraso de rede ou de áudio retém a informação. |
| [08 · Konva](https://konvajs.org/docs/performance/Layer_Management.html) | Redesenhar só o canvas decorativo da esfera. Textos, dados, foco e controles continuam no DOM. |
| [09 · Two.js](https://two.js.org/docs/path/) | Aplicar curvas de Bézier às folhas e ao reflexo dourado. O desenho reutiliza o contexto 2D da cápsula. |
| [10 · gifenc](https://github.com/mattdesl/gifenc) | Reservar a captura e codificação de prévias para o laboratório. Nenhum pixel da tela de produção é lido para gerar evidência. |
| [11 · Shifty](https://github.com/jeremyckahn/shifty) | Reutilizar a desaceleração do Portal para a expansão e os pequenos deslocamentos. O recolhimento é mais breve. |
| [12 · LUME](https://github.com/lume/lume) | Dar volume à esfera por luz radial, borda e sobreposição de curvas, preservando o orçamento gráfico do Portal. |
| [13 · TweenJS](https://createjs.com/docs/tweenjs/classes/Tween.html) | Cada transição tem um único responsável. Cancelar a anterior quando a pessoa interage ou sai da tela. |
| [14 · Libraries.dev](https://libraries.dev/voice) | Modular o brilho com energia de saída já medida pelo reprodutor. A saudação não abre o microfone. |

## Dependências e revisão

A única biblioteca de movimento usada nesta mudança é [Motion](https://github.com/motiondivision/motion), versão 14.3.0 já declarada pelo projeto, com licença MIT conferida em `node_modules/motion/LICENSE.md`. O carregamento acompanha o módulo sob demanda da assistente. Os demais exemplos serviram para comparação e planejamento. Nenhum componente, gravação ou outro ativo externo foi copiado.

Na revisão, observar os dois extremos da animação em 320 px e no desktop, com contraste claro e escuro. Repetir com movimento reduzido, modo texto, áudio bloqueado, Zoom 200% e teclado. Conferir se ambos os totais continuam visíveis nas opções Comercial e Agenda, se o foco tem contorno e se só a seção selecionada oferece o destino. No mês vazio, o cartão não mostra líderes. Recolher antes de terminar a fala deve interromper o áudio sem deslocar o Portal.

## Como reproduzir a demonstração executiva

O [ensaio visual](../../scripts/fenasoja-ai/daily-visual.cjs) usa os componentes da aplicação, uma fonte sintética e o reprodutor PCM local de 24 kHz. O cenário de computador reproduz a voz sintética de teste Kokoro `pf_dora`. A versão móvel usa tema escuro, modo texto e movimento reduzido. Não há conta, microfone, clonagem, uso da ElevenLabs ou consulta à organização real.

1. Instale as dependências locais e prepare o [laboratório de voz](QA.md). Exponha Playwright com Chromium e seu gravador de vídeo, FFmpeg com H.264 e os pesos locais de Kokoro.
2. Defina `AI_QA_STUDIO` como a pasta de `kokoro-v1.0.onnx` e `voices-v1.0.bin`, `AI_QA_PYTHON` como o intérprete do laboratório e `AI_QA_RESULTS` como uma pasta de saída exclusiva. Se necessário, use `AI_QA_CHROMIUM` e `AI_QA_FFMPEG` para indicar os executáveis.
3. Na raiz do projeto, rode `node scripts/fenasoja-ai/daily-visual.cjs`. A saída inclui `desktop.mp4`, `mobile.mp4`, a locução de laboratório e três capturas por tela, referentes ao Comercial, à Agenda e ao acesso parcial.

O teste alterna as seções pelo teclado e confere que o botão do mês solicita a segunda seção. A navegação termina na emissão desse comando. Os fluxos integrados e as permissões precisam dos ensaios HTTP e de navegador com o banco descartável. O acervo gráfico reutiliza a marca e a imagem de fundo do próprio Portal.
