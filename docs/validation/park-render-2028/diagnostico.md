# Diagnóstico da abertura

A base local reproduzida foi `4b971b9a`, revisão de `origin/main` consultada no início do ensaio. As cinco capturas de referência orientaram as poses e a escolha das regiões de interesse. A atribuição de custo vem dos builds Vite de produção, do perfil da thread principal e dos ensaios de isolamento. As capturas originais incluem a área de trabalho do operador e ficaram fora dos artefatos públicos.

## O que acontece aos 23%

O carregador da Gestão atribui 23 pontos aos dados essenciais. O próximo avanço depende da montagem da cena. O tempo nessa faixa inclui a parte ainda pendente do módulo do renderer, a criação do WebGL, a construção de geometrias e materiais e o commit da árvore da cena. Depois ainda ocorrem a submissão dos programas, o preparo das texturas, os desenhos válidos da tentativa e a ativação dos controles. O observador do ensaio acompanha o fechamento do carregador, arrasta a câmera com o mouse e espera mudança de orientação, um novo frame de render e um callback adicional de animação.

Uma execução representativa da candidata intermediária `8cbc9248` na Gestão ilustra a sobreposição. São tempos de relógio do navegador desde a navegação direta, em segundos. A rede emulada aplicou 8 Mb/s de download, 2 Mb/s de upload e 35 ms de latência ao código e à API sintética. A tabela usa a execução 03, identificada nos [resultados desta etapa](gestao/serie-intermediaria.json).

| Trabalho | Início | Fim | Dependência e evidência |
| --- | ---: | ---: | --- |
| Verificar sessão e ler papel/organização | 0,97 | 1,06 | Sessão sintética presente no armazenamento. Sessão verificada antes das leituras de acesso |
| Importar a rota e preparar B12 | 1,06 | 2,05 | Worker do edifício concluiu a 1,91 s, em paralelo ao JS da rota |
| Projeto, revisão, leituras paginadas, transformação | 2,06 | 3,12 | Entidades, lotes, geometria, preços e calibração começaram juntos após a primeira revisão. Transformação final de 9 ms |
| Transferir Three e o Canvas | 2,11 | 3,47 | Observado em Resource Timing durante a leitura de inventário. A promise do módulo resolveu a 3,52 s |
| Criar contexto e montar a cena essencial | 3,52 | 4,39 | Contexto em 3 ms. Término da primeira montagem derivado do primeiro par de marcos recolhido pelo diagnóstico |
| Aposentar três programas e repetir a preparação | 4,61 | 5,24 | O amanhecer retirou três indicadores de pavilhão na candidata intermediária. A análise do defeito e sua correção estão na [continuidade da Gestão](gestao/continuidade.md) |
| Preparar texturas e apresentar | 5,25 | 5,44 | Upload até 5,38 s. Primeiro desenho a 5,42 s e controles prontos a 5,44 s |
| Observar o gesto e abrir a ficha | 5,49 | 5,75 | Resposta de câmera a 5,55 s. Clique a 5,61 s e ficha resolvida após mais dois callbacks de animação |
| Concluir os recursos adiados | 6,09 | 18,34 | Compositor, materiais próximos, chuva, hidrologia, noite, programas de interior e física. A ficha e o gesto já ocorreram |

O relógio de apresentação usa evidência do renderer e do navegador. A latência física até o painel do Mac exigiria instrumentação do display. Alguns marcos recebem o mesmo nome em tentativas sucessivas. A série conserva o primeiro intervalo da montagem e os marcos da última tentativa.

## Custos investigados

| Classificação | Local e gatilho | Evidência e decisão |
| --- | --- | --- |
| Confirmado | Vegetação de solo e clareiras, `vegetationPilot.ts`, `commercialSiteEnvironment.ts` | O perfil de CPU apontou varreduras espaciais repetidas no primeiro commit. O ensaio isolado alterna a base e a candidata e compara o hash das 14.338 âncoras. A candidata restringe o conjunto de polígonos candidatos e mantém a decisão geométrica exata. [Amostras](layout-cpu.json) |
| Confirmado | Malha de Exporural, `exporuralLandscape.ts` | A geração recalculava cotas vizinhas no mesmo grid. O cache de alturas conserva posições, normais e índices, comparados byte a byte. [Amostras](layout-cpu.json) |
| Confirmado | Números e rótulos do Parque Completo | A projeção de âncoras repetia a distância assinada ao contorno. A ordenação natural recriava o comparador. Layout, geometria e disponibilidade passaram a ter dependências próprias. A atualização de venda é exercitada na entrada pública. [Comparação pública](public/README.md) |
| Confirmado | Indicadores de avanço de vendas de pavilhões | Com UUIDs sintéticos persistidos o amanhecer desmontava três materiais já submetidos antes da apresentação. IDs de referência pulavam esse conteúdo. O grupo agora pausa enquanto está oculto, preservando os programas. [Sonda e regressão](gestao/continuidade.md) |
| Confirmado | Telha e tijolo, `PavilionArchitectureMaterials.ts` | Quatro texturas têm o mesmo hash de pixels, após reaproveitar o cálculo por eixo. A preparação caiu de 10,43 para 3,95 ms no ensaio Node de 12 pares. [Amostras](pavilion-materials-cpu.json) |
| Confirmado | Paleta das árvores e detalhe do solo | A geometria instanciada de uma família recebia multiplicação por um atributo RGB ausente. No terreno, a intensidade dos tufos competia com o limite do parque. As três poses e as máscaras dos estados fundamentaram a calibração. [Recortes e contraste](aparencia.md) |
| Confirmado | Referência administrativa, `commercialMapService.ts` | A rota importava o dataset de referência antes de saber se precisava do fallback. A construção agora pertence à ação de importação ou ao retorno de referência autorizado. O teste do manifest inspeciona a fronteira leve da consulta |
| Descartado para a abertura medida | Maiores arquivos de mídia, raster de referência e texturas de detalhe B12 | O MP4 de 85.426.078 bytes, o de 30.707.326 bytes e os GLBs de outros módulos não aparecem entre as transferências da Gestão direta medida. O worker de B12, a marca do edifício e sua geometria preparada aparecem no caminho. A microtextura de grama e o sub-bosque chegam após o gesto. A análise conserva esses consumidores e a política de distância |
| Sem evidência para alteração comercial | Projeção de consultas, índices e revisões | A série com API controlada permite atribuir custo de navegador e transferência. Tempos de execução SQL em produção exigem um trace próprio. O escopo, os preços, o versionamento, os RPCs e a igualdade de conjuntos seguem o contrato vigente |
| Monitorar | Retenção durante ciclos de interior, custo em GPU de entrada e Safari no iPhone | O ensaio público estabilizou DOM e listeners após o aquecimento. A estimativa do heap JS ainda cresceu em cinco ciclos. A cadência do M5 e o WebKit emulado delimitam o alcance da comparação. [Memória](public/memoria.json) |

### Edifício-sede B12

Nas 20 aberturas frias da Gestão, o navegador solicitou o worker da geometria da sede em todas as execuções. Houve zero transferências com o caminho `/maps/headquarters-b12/` no percurso medido. O diretório do modelo refinado ocupa 11.321.780 bytes no repositório. Seu glTF referencia 25 imagens e três arquivos binários externos, que somam 10.699.030 bytes em disco. A versão nativa da sede aparece na vista geral. O consumidor do modelo refinado inicia a carga abaixo de 11 unidades de distância da sede nas condições de apresentação elegíveis e mantém a versão refinada até 13 unidades ao se afastar. As duas distâncias evitam alternância contínua no limite. Isso preserva o detalhe arquitetônico próximo e explica a ausência dos arquivos grandes na transferência de abertura. [Condição de aproximação](../../../src/features/commercial-map/components/canvas/FenasojaHeadquarters.tsx) · [Carregamento dos recursos](../../../src/features/commercial-map/components/canvas/headquarters/refinedAsset.ts)

## Fronteira da rota

Na Gestão, a fronteira anterior à consulta contém shell, permissão e lógica de inventário. O relatório do manifest verifica a ausência de Three, física e exportador PDF como dependências estáticas dessa entrada. Após a admissão, o renderer e a consulta podem trabalhar em paralelo. Dashboard, editor, lista e ficha carregam seus chunks pelas ações correspondentes. A ficha e a consulta de preço estão incluídas na medição do primeiro clique. Na revalidação, a revisão do recorte continua sendo a autoridade do inventário.

No Parque Completo, o manifesto autoriza o recorte. Inventário e geometria compõem a cena compartilhada e a ficha consulta o detalhe sob demanda. O parque pode apresentar a arquitetura ao redor de áreas selecionáveis. Sua projeção pública, o filtro dos lotes, os links dedicados e as regras de retirada continuam no ponto de entrada público. A Gestão mantém os marcadores privados de progresso dos pavilhões e seus efeitos exclusivos.

## React, compositor e diagnóstico WebGL

O build separado de profiling registrou 31 commits de `CommercialMapScene` e 11 de `CommercialMapCanvas` na abertura e primeira seleção. O maior foi o mount da cena. O ensaio usou React DOM e reconciler com profiling e coincidiu com verificações funcionais no Mac. Ele serve para identificar o componente responsável e a sequência dos commits. Os números de latência publicados na comparação vêm das séries sem profiler. O trace do Chrome contém 9.647 eventos de agendamento, avaliação, layout, desenho e marcas da aplicação, com os argumentos dos eventos removidos. [Commits React](gestao/react-profile.json) · [Trace CDP compactado](gestao/chrome-trace.json.gz) · [Perfil de CPU da base](gestao/base.cpuprofile.gz)

Quando os dados autorizados chegam, a Gestão já oferece **Abrir lista** durante a preparação do 3D. O carregador identifica a montagem de terreno, vias e lotes e a etapa de texturas pelas marcas da tentativa. A liberação da navegação continua condicionada aos controles e aos quadros apresentados. No público, a página escuta esse instante no canvas do próprio parque. O timer de contingência continua disponível durante a recuperação.

O ensaio opt-in de prontidão também capturou a tela depois de observar a cena essencial, o estado saudável e os controles ativos. A captura usa a rota de QA interna, com viewport de 1.440 × 900 e inventário de referência. O registro do renderer naquele instante indicava um frame apresentado no caminho direto. [Cena na saída do carregador](gestao/quadro-pronto.webp) · [Estado observado](gestao/qualidade.json)
