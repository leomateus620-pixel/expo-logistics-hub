# O que aconteceu antes e depois do gesto

## Dependências da Gestão

Abaixo estão medianas de instantes desde a navegação fria em ms. Os intervalos de recursos usam o início e o fim observados em Resource Timing. A primeira solicitação do chunk do renderer é usada porque há outra marca de solicitação no encaixe do componente. A autorização é sintética. [Instantes individuais](caminho.json) · [traço da base](trace-base.json.gz) · [traço da candidata](trace-candidata.json.gz).

| Marco | Base | Candidata | O que ainda falta |
|---|---:|---:|---|
| JS inicial solicitado / primeiro CSS pronto | 46 / 174 | 46 / 177 | Aplicação e sessão |
| JS principal recebido / papéis recebidos | 1.002 / 1.147 | 1.003 / 1.137 | Módulo da rota |
| Pedido da rota / módulo pronto | 1.151 / 2.174 | 1.142 / 2.160 | Dados e renderer em paralelo |
| Início dos dados / fim das páginas e transformação | 2.178 / 3.242 | 2.164 / 3.222 | Renderer ainda em trânsito |
| Pedido do canvas / renderer pronto | 2.233 / 3.638 | 2.217 / 3.625 | Montagem essencial |
| Início / fim da montagem | 3.656 / 4.505 | 3.644 / 4.473 | Programas e primeiro desenho |
| Submissão / links prontos | 4.561 / 4.725 | 4.550 / 4.715 | Resolução de atributos e uniformes em lotes |
| Fim da primeira introspecção | 5.074 | 4.754 | Upload das texturas essenciais |
| Início / fim do envio | 5.085 / 5.235 | 4.759 / 4.761 | Desenho no canvas |
| Primeiro desenho / controle ativo | 5.285 / 5.317 | 4.794 / 4.826 | Receber uma ação |
| Pressão / gesto visível / ficha | 5.358 / 5.388 / 5.555 | 4.878 / 4.907 / 5.079 | Refinamento concorrente |
| Pós preparado / fila secundária completa | 9.681 / 14.885 | 8.782 / 13.769 | Ativos opcionais podem chegar separadamente |

Na observação inicial a barra em 23% já incluía os dados, mas faltava a montagem. Essa porcentagem é ponderada. O peso não prevê o tempo restante. O preparo da Casa Fenasoja em worker coincide com outras cargas. Somar as durações da rede, worker, compilação e desenho superestimaria a espera.

A 8 Mb/s há aproximadamente 538.800 bytes teóricos em 538,8 ms. Somente CommercialMapCanvas e maps-three transferiram 436.096 e 371.802 bytes na candidata fria. O par precisa de pelo menos 808 ms de largura de banda nominal antes de latência e execução. O cliente ainda transfere autenticação simulada, estilos, aplicação e cadastro. O teste não antecipa uma consulta privada. A física aparece no fim do refinamento. O orçamento de 10× também é inferior ao tempo de montagem com cache quente.

## O que valeu a mudança

- O ganho mais consistente veio de liberar o navegador entre pequenos lotes sem esperar os temporizadores aninhados ou uma janela ociosa no preparo obrigatório. O navegador continua podendo processar entrada. A extensão KHR_parallel_shader_compile já estava disponível. Programas ainda pendentes continuam sendo consultados com intervalo. O fallback preserva temporizadores, cancelamento, suspensão quando oculto e recuperação de identificador descartado.
- O primeiro giro usou a mesma quantidade de programas preparados. A introspecção fria trabalhou em 63 lotes na mediana. O envio de 109 texturas em dez lotes passou de 150,5 para 2 ms decorridos, cerca de 75× **nessa etapa**. A chamada síncrona passou de 4,25 para 1,4 ms. O cronômetro de CPU não mede a conclusão na GPU. O tempo de link até o primeiro desenho inclui parte desses intervalos.
- A primeira execução fria da base registrou um programa retirado, seguido de recuperação automática bem-sucedida. A medição inteira ficou na série. Todos os demais preparos iniciais da Gestão terminaram na primeira tentativa. O teste público de tempos verifica a saúde da cena e o detalhe autorizado. Não coleta o histórico completo de tentativas de link.
- A geração procedural de texturas ainda leva cerca de 51 ms. O tempo síncrono da geometria instrumentada é uma pequena parcela da montagem. Não há evidência suficiente para atribuir toda a maior tarefa a uma textura ou justificar outro worker. Não se mediu uma versão completa com serialização alternativa, KTX2 ou nova partição dos módulos. Os dados não isolam a contribuição individual de cada modificação de código.
- No refinamento, o agendamento tenta uma janela ociosa após 32 ms e continua protegendo os gestos recentes. A massa do asfalto está presente desde o início. O agregado opcional ficou disponível aos 10.061 ms na mediana fria, com 4,1 ms de decodificação e 4,55 ms de submissão. Uma visita muito rápida pode chegar à rua antes do detalhe fino. O modo de repouso, o controlador de DPR e as permissões da publicação permanecem iguais.

## Qual quadro conta

A tentativa precoce na Gestão atingiu uma DIV do carregador. O enquadramento de abertura moveu a matriz por conta própria. Esse movimento não validou uma amostra e o produto não guarda um arraste iniciado sobre o bloqueio. Após a liberação o primeiro arraste atingiu o canvas, mudou a câmera com o inventário resolvido e foi seguido da ficha do lote conhecido enquanto o refinamento continuava.

Na captura de controle da candidata o primeiro evento de exibição ocorreu 1,624 ms após a pressão, antes do desenho com matriz nova. A marca da matriz desenhada veio aos 7,910 ms. O próximo DrawFrame apareceu aos 18,758 ms e Display::FrameDisplayed aos 19,254 ms. O callback de confirmação veio aos 26,336 ms. Essa sequência é uma conferência temporal do indicador da série. Não mede a tela com instrumento externo. Os traços têm somente categorias, nomes, fase, tempos e IDs de processo e thread.

## Continuidade comercial e consulta

![Cessões, alimentação e projeção pública](toque.webp)

[Dados de controles, câmeras, contadores e resultados por ação](controles.json) · [Comparação de setores](setores.webp) · [Máscara](hachuras.webp) · [Limiares e divergências](hachuras.json).

- A troca local de Q-D-01 de Disponível para Venda em aberto acrescentou 36 vértices da hachura correspondente. A ficha acompanhou o mesmo lote. Deslocamento de câmera igual a zero. O cadastro misto também exercita Vendido e Bloqueado. A revisão do manifesto público conservou canvas, geometria dos números e quantidade de pedidos de geometria.
- Ao retirar unicamente as hachuras de cada imagem, o limiar de 8 níveis RGB deu 5.682 pixels comuns numa união de 5.687. A coincidência foi 99,91%. O p95 da diferença foi um nível de 255. Cinco pixels ficaram de lados distintos do limiar. O fundo das bordas muda com luz e piso. Isso limita a comparação pixel a pixel. Não houve divergência de alvo no percurso.
- O cenário específico de cessões conferiu os quatro marcadores Q-R-69 a Q-R-72 do Palco Semear com Uso Fenasoja, e o ícone e o valor original de Q-S-25 da Emater/Ascar, inclusive por toque. Os valores exibidos são de QA. O antigo simulador misturava polígonos anteriores ao reparcelamento com o Palco. Isso sobrepunha o alvo do R72. Só a massa local de QA foi alinhada ao cadastro de outubro. A prova do banco usou um cluster descartável. Nenhuma venda real foi registrada.
- Os oito pontos de alimentação abriram o alvo esperado em 16 ações de clique e toque. Os três do parque de diversões mantiveram a ficha agrupada sem acionar o efeito do parque. Os roteiros antigos de cessões e alimentação falharam inicialmente com a sessão e os alvos desatualizados. A repetição de mapa passou após a atualização das ferramentas.
- Na Gestão houve 11 entradas em pavilhões, incluindo P1, P3, P5, P7, P8, P12, P13 e P14. No P13 foi consultado o módulo 34. Fechar a ficha manteve o interior. A saída restaurou posição e alvo, também na rota anônima. O ensaio de continuidade incluiu filtro, gestos, importação atrasada, ausência de WebGL, Gestão anônima, respostas 403 e 503 e perda induzida de contexto. No público, a recuperação registrou uma perda e voltou a ready no mesmo canvas. Lista funcionou com WebGL2 indisponível. Retirada da publicação, corrida de solicitações e falha de rede foram exercitadas.
- WebKit 26.5 no M5, em 390 × 844 e 844 × 390, confirmou toque externo, entrada, toque interno e volta. Bloquear warm-metal-v1.webp gerou quatro erros de recurso deliberados. A cena permaneceu utilizável. A construção final sem diagnóstico abriu nas duas rotas com um canvas, gesto efetivo e sem erros. Os testes não usaram aparelho físico móvel.

## Interior e retenção

| Entrada e retorno do P13 | Base, ms | Candidata, ms | Condição |
|---|---:|---:|---|
| Gestão, abrir / voltar | 290 / 634 | 185 / 787 | Uma visita gravada, ordens anteriores distintas |
| Público, abrir / voltar | 1.054 / 2.801 | 867 / 1.337 | Medianas de dez ciclos com coleta de memória |

Esses tempos incluem esperas de interface. Os ciclos funcionais ocorreram com cargas concorrentes diferentes. O retorno na Gestão foi mais demorado nessa observação. Não se atribui ganho ou regressão a esses números. A reabertura interna em SPA foi conferida separadamente na candidata com um gesto apresentado. O perfil da série quente principal é uma segunda navegação no mesmo contexto.

No Parque Completo cada ciclo abre P13, consulta por Enter, fecha a ficha, volta ao parque, entra na Lista, verifica a desmontagem, volta ao Mapa, espera o fim da hidratação e mais 1,2 s e solicita coleta de lixo. Um primeiro roteiro esperava lotes no diretório de pavilhões e expirou. O roteiro corrigido verifica as entradas de edifícios e o escopo de retorno.

| Ciclos 2 → 10 | Base | Candidata |
|---|---:|---:|
| Heap JS, MiB | 56,09 → 59,21 | 56,00 → 59,38 |
| Armazenamento externo, MiB | 37,09 → 37,09 | 37,09 → 37,09 |
| Nós do DOM | 603 → 602 | 605 → 605 |
| Listeners | 289 → 289 | 289 → 289 |
| Saldo de buffers do contexto ativo | 2.659 → 2.659 | 2.662 → 2.662 |
| Geometrias / programas | 604 / 150 | 604 / 150 |
| Texturas | 112 → 112 | 113 → 113 |
| Canvas / perdas espontâneas | 1 / 0 | 1 / 0 |

A textura adicional é o asfalto. O saldo de buffers é contado por contexto WebGL e não inclui alocações internas do driver. As séries não mostram acúmulo de cenas no DOM nem crescimento desses contadores após o segundo ciclo. A memória JS ainda cresce nas duas versões.

Em uma segunda execução de dez ciclos na candidata, a inspeção do V8 apontou o maior crescimento em código compilado. Nos ciclos 2, 5 e 10 os tamanhos próprios de nós do tipo `code` foram 20,10, 23,27 e 24,95 MiB. Os arrays diminuíram de 11,29 para 9,58 MiB, objetos passaram de 11,71 para 11,80 MiB e closures permaneceram em 0,87 MiB. O heap após GC foi de 55,96 para 59,53 MiB. A evolução é compatível com aquecimento do motor. Dez ciclos não demonstram estabilização indefinida. A [coleta agregada por tipo](sondas.json) evita armazenar o conteúdo dos snapshots.

## Condições de luz e cobertura

![Amanhecer, chuva, água, monumento e noite](clima.webp)

Amanhecer, chuva com retorno a seco, hidrologia, alternância de perfil, vegetação oculta, monumento da Árvore Lunar e noite foram verificados em cenários independentes da Gestão. Primeira e terceira pessoa produziram quadros ativos. O público continuou com luz diurna estática. O mapa mantém a atribuição do OpenStreetMap.

O diagnóstico da Expo Rural projetou oito malhas de folhas. A soma de fragmentos potenciais caiu de 1.181.714 para 917.570, 22,35% a menos. A área coberta mais de uma vez passou de 166.348 para 151.874 pixels. A multiplicidade máxima caiu de 68 para 54. É uma medida geométrica anterior ao descarte por alfa e profundidade. A imagem sem rótulos mostrou pouca diferença de volume nessa tomada. O recorte das bordas vazias manteve a leitura da massa de folhas. [Custo observado por qualidade e condição de sombra](sondas.md).
