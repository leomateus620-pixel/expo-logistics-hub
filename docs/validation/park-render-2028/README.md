# Mapa Comercial Fenasoja 2028

Comparação entre `4b971b9a` e a candidata `7932a2c3`, em builds Vite de produção. As duas entradas usam o mesmo renderer. A Gestão percorreu a rota autenticada com sessão e inventário locais. O Parque Completo percorreu a rota anônima com a projeção pública da mesma planta. A integração adicional com a publicação vigente usa seus RPCs anônimos reais. A revisão de QA posterior acrescenta fases comerciais ao simulador dos testes.

## O que muda para quem usa o mapa

1. **Abrir e navegar.** Na Gestão, a primeira rotação visível chegou em 5,46 s, ante 5,54 s. A montagem da cena caiu 26%. No Parque Completo, a rotação fria passou de 4,28 para 3,62 s. Depois de uma visita anterior, passou de 2,30 para 1,56 s. A Gestão libera a consulta pela Lista assim que recebe os dados autorizados.
2. **Reconhecer uma quadra.** A pastagem preserva a variação de 48 m e reduz as manchas em escala aérea. Na Gestão, o contraste do recorte de pasto caiu de 26 para 15 níveis, e o salto de cor na linha do horizonte caiu de 71,8 para 1,3/255. A luz volta a distinguir as famílias de árvores antes quase pretas. O recorte dos lotes conservou exatamente os 4.218 pixels azuis e 2.057 dourados do controle. [Comparações das três escalas](aparencia.md)
3. **Entrar e voltar.** Na base, a reabertura do painel interrompia o voo de volta do pavilhão. Nos 11 percursos da Gestão, pelos oito pavilhões, o deslocamento final de posição e alvo foi zero. O Parque Completo preservou posição, alvo e zoom ao sair do P13. A atualização de Disponível para Venda em aberto mudou a ficha e a hachura no mesmo lote, com o mesmo buffer geométrico e a mesma câmera. [Percurso da Gestão](gestao/pavilhao-13.webm) · [Percurso público](public/percurso-publico.webm)

## Desempenho no navegador

MacBook Air com Apple M5 e 16 GB, Chrome 158.0.8127.108, GPU Metal via ANGLE, janela de 1.366 × 768 px CSS e DPR 1. Rede emulada de 8 Mb/s para receber, 2 Mb/s para enviar e 35 ms de latência configurada. A série da Gestão fixou HIGH e Natural quente. O público usou a política própria da rota. Cada revisão teve dez aberturas frias com a ordem invertida a cada par. O público também teve dez recargas quentes por revisão. Os caches do SO e do driver permaneceram ativos.

Os valores abaixo são medianas. Entre colchetes está P25–P75 da série da Gestão. O primeiro gesto só é contado depois de a câmera mudar e o navegador observar um novo quadro. A ficha da Gestão precisa resolver o identificador do lote e passar por dois callbacks de animação. A ficha pública exige consulta individual após seleção. Cada rota é comparada com a sua própria base.

| Gestão, abertura fria | Base | Candidata |
| --- | ---: | ---: |
| Primeira interface (s) | 1,05 [1,04–1,11] | 1,15 [1,12–1,23] |
| Dados prontos → primeira montagem da estrutura (s) | 1,56 [1,54–1,57] | 1,27 [1,25–1,36] |
| Montagem essencial (s) | 1,14 [1,13–1,15] | 0,84 [0,83–0,94] |
| Maior tarefa da thread principal até o gesto (ms) | 1242 [1229–1248] | 942 [929–1052] |
| Primeiro desenho registrado (s) | 5,44 [5,40–5,48] | 5,37 [5,25–5,64] |
| Saída do carregador (s) | 5,47 [5,42–5,52] | 5,40 [5,29–5,68] |
| Navegação → primeiro gesto visível (s) | 5,54 [5,51–5,59] | 5,46 [5,35–5,75] |
| Gesto → quadro de resposta (ms) | 30,8 [30,2–31,4] | 30,5 [29,8–30,7] |
| Clique → ficha identificada (ms) | 129 [129–131] | 130 [129–140] |
| Clique → preço observado (ms) | 180 [178–196] | 180 [179–195] |
| Saída do carregador → fim do refinamento (s) | 9,75 [9,41–10,61] | 9,24 [8,52–9,72] |
| p95 dos intervalos na órbita de 90 quadros (ms) | 16,8 [16,7–16,8] | 16,7 [16,7–16,8] |

A montagem foi mais rápida em **9 dos 10 pares**, com diferença pareada mediana de 296 ms. O primeiro gesto da Gestão chegou antes em 7 pares. A diferença entre as medianas foi de apenas 75 ms. Os intervalos interquartis se sobrepõem e a candidata teve P75 maior nesse indicador. O maior valor observado caiu de 6,24 para 5,97 s. Na janela desktop do M5, o público atingiu o alvo de 3–5 s a frio. A Gestão ficou acima da marca de 5 s. A primeira interface da Gestão apareceu aproximadamente 99 ms mais tarde na mediana. O pedido do chunk principal do aplicativo começou 94 ms mais tarde. Cada revisão transferiu cerca de 191 kB gzip para esse chunk.

A recuperação automática de preparação ocorreu nas dez aberturas da base e em uma da candidata. A sonda isolada identificou e corrigiu o descarte dos três programas de indicadores no amanhecer. A ocorrência residual, que terminou com sucesso, manteve 125 programas. O primeiro intervalo de compilação da base pode terminar em cancelamento, razão pela qual ele não é comparável isoladamente à compilação bem-sucedida da candidata.

Na série pública, o intervalo mediano entre a prontidão do renderer e a liberação dos controles caiu de 422 para 5 ms a frio e de 481 para 5 ms a quente. O primeiro arraste continuou em cerca de 28 ms a frio, e a seleção pública pelo teclado chegou à ficha em 59 ms na base e 58 ms na candidata. Os intervalos rAF, o timer da GPU e os eventos do Chrome medem partes diferentes da jornada. [Série pública, dispersão e condições](public/README.md) · [Série fria da Gestão e diferenças pareadas](gestao/serie-fria.json)

No Parque Completo, a emulação de 390 × 844 com CPU limitada a 3× e GPU Metal do Mac registrou **6,40 → 5,32 s** até a primeira pinça respondida a frio e **4,02 → 3,10 s** a quente. A abertura fria ficou 0,32 s acima do alvo de 5 s. Em três pares por condição, as 12 seleções por toque abriram o lote esperado na primeira tentativa. O toque até a ficha mediu 98 → 87 ms a frio e 73 → 85 ms a quente, com sobreposição das faixas a quente. [Amostras da emulação móvel](public/mobile-cpu.json)

A recarga da Gestão no mesmo navegador chegou ao gesto em **3,00 → 2,72 s**, com três pares e intervalos de 2,96–3,08 s na base e 2,71–2,74 s na candidata. No Portal, o par com preparo ocioso completo chegou ao gesto em 2,25 → 1,99 s após o clique. Com economia de dados e clique imediato, foram 6,10 → 5,99 s. O preparo transferiu 5,74 MB nas duas revisões até o clique, com zero canvas do mapa criado no Portal. [Tempos do Portal, recarga e retorno na mesma sessão](gestao/portal.md)

![Cronologia de sessão, importação, dados, GPU, primeiro gesto e ficha na Gestão](gestao/cronologia.svg)

[Diagnóstico do caminho crítico](diagnostico.md) · [Portal e reabertura](gestao/portal.md) · [Reprodução dos ensaios](reproduzir.md)

## Revisão visual

| Escala | Gestão, base e candidata | Parque Completo, base e candidata |
| --- | --- | --- |
| Parque inteiro | [Perímetro e quadras](gestao/01-geral.webp) | [Perímetro e quadras](public/01-geral.webp) |
| Vista oblíqua baixa | [Acessos e horizonte](gestao/03-horizonte.webp) | [Acessos e horizonte](public/03-horizonte.webp) |
| Aproximação | [Pavilhões, vias e lotes](gestao/05-pavilhoes.webp) | [Pavilhões, vias e lotes](public/05-pavilhoes.webp) |

[Gestão e público nas mesmas câmeras](paridade-rotas.webp) · [Seis setores na base e na candidata](setores.webp) · [Recortes da Gestão em resolução original](recortes-management.webp) · [Recortes do público em resolução original](recortes-public.webp) · [Área útil, rótulos e seleção de sanitário](gestao/legibilidade.md)

## Orçamento, cobertura e reversão

- **Orçamento gráfico.** O controlador existente continua responsável pelo DPR, sombras e política de renderização. Em uma pose diagnóstica integral, a base e a candidata fizeram 490 chamadas e desenharam 450.669 triângulos. Na pose com hachuras, ambas fizeram 493 chamadas e desenharam 455.527 triângulos. A textura de ruído passou de quatro canais a um, economizando 262.143 bytes teóricos com mipmaps. [Isolamento por efeito](aparencia.md) · [20 alternâncias de qualidade](gestao/qualidade.json) · [Clássico nos quatro tiers com as fases comerciais](gestao/classico.json) · [Dia, chuva, hidrologia e amanhecer](gestao/clima.json) · [Modo Visita de dia e à noite, primeira e terceira pessoa](gestao/visita.json)
- **Integração comercial.** Gestão com preço individual, autenticação negada, recuperação de inventário transitório, falha persistente, Lista sem WebGL, mudança de disponibilidade e perda/restauração real de contexto. Parque Completo com sete interiores aprovados na fixture, 11 links dedicados, QR, revogação de publicação, recuperação, atualização de disponibilidade e detalhe autorizado. [Matriz de continuidade](gestao/continuidade.md) · [Matriz pública](public/README.md)
- **Publicação.** A candidata local obteve HTTP 200 para manifesto, inventário, geometria e ficha nos RPCs anônimos reais. A versão já publicada mostrou 277 espaços externos e 104 módulos no P13. Seu arquivo de entrada era `index-D3QXaAcC.js`. O HTML publicado não informa um SHA Git. A PR entrega a candidata para revisão. A implantação depende do fluxo do projeto. [Observações anônimas](public/README.md)
- **Cobertura física.** Chrome usa o hardware do Mac. Os ensaios móveis no Chrome e no WebKit usam emulação. iPhone e Android físicos e o notebook de entrada da operação seguem pendentes. Uma abertura fria por revisão com SwiftShader em 800 × 600 retornou o primeiro gesto em 29,73 → 29,37 s desde a navegação. O arrasto até o quadro levou 2,78 → 2,84 s, uma limitação importante da renderização por software. [Ensaio SwiftShader](public/software-smoke.json)
- **Dados da operação.** O primeiro gesto em Gestão real com credenciais da operação e os tempos do banco publicado também ficam fora do laboratório. O heap JS do público ainda cresceu cerca de 4 MB entre o segundo e o quinto ciclo de interior, com DOM e listeners estáveis nesse intervalo.
- **Homologação e reversão.** O typecheck e o build Vite distribuível passaram. Na execução integral final do Vitest com um worker, **4.696 de 4.776 testes passaram** em 575 arquivos. Os 80 casos que falharam são exatamente os 80 reproduzidos na base, comparando caminho e nome completo do teste. A mudança se limita ao cliente e aos instrumentos de QA. Para reverter após integração, reverta o merge ou squash desta PR e publique o build anterior pelo fluxo habitual. Inventário, tabelas, autorizações e contratos persistidos usam o mesmo esquema. [Regressões e comparação com a base](regressoes.md) · [Fronteira da rota no manifest do build](gestao/bundle.json)

Na Gestão já hidratada, as medianas observadas foram 865 → 867 chamadas, 807.868 → 807.862 triângulos, 623 → 623 geometrias, 282 → 286 programas e 139 → 140 texturas. São contagens do renderer na pose e no instante amostrados. Os indicadores de progresso agora conservam os recursos ao atravessar o amanhecer. A soma de `transferSize` até o gesto foi de 2.509.252 → 2.507.859 bytes, em 172 → 173 registros de Resource Timing concluídos.
