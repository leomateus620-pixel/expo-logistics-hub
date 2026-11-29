# Fluidez do Mapa Comercial nas atualizações de inventário

## Episódio no site publicado

Em 28/11/2026, das 22h42min55s às 22h43min16s de Brasília, o buffer de quadros longos da aba autenticada registrou 25 quadros de 692 a 783 ms. Em 17 havia eventos de entrada. O buffer de recursos mostrou 25 entradas do script de preparação hídrica no intervalo. A coincidência motivou o teste local. A amostragem curta de navegação depois do episódio ficou perto de 16,7 ms com o replay fechado, pausado e em reprodução. Às 23h17 a conta autorizada abriu a linha do tempo e navegou até Hoje. O painel informou histórico incompleto e ausência de divergências nas comparações disponíveis. Esta checagem usou o site já publicado. A medição da correção usou builds locais.

## Reprodução e correção

O ensaio usa a planta de referência e a página do mapa com a permissão sintética `map.view`. A atualização troca a situação de um único lote no cache do React Query. O caminho passa pelo enriquecimento do inventário, pelos seletores da página e pelo mesmo Canvas do aplicativo. Todos os dados e a RPC do replay vêm da fixture de loopback.

Na base, quatro atualizações enquanto a câmera girava no Mac iniciaram 20 workers hídricos adicionais. O perfil de amostragem do Chrome, com os source maps do build, mostrou o React reconstruindo as âncoras da vegetação, as bordas das vias e o posicionamento da rede elétrica. O trabalho apareceu no mapa com o replay fechado.

A cena agora reutiliza as listas imutáveis que determinam quais objetos compõem essas camadas. A preparação hídrica reconhece uma entrada equivalente mesmo após uma nova tentativa do React, encerra o trabalho substituído e mantém as coordenadas em precisão dupla. A contingência de CPU divide a preparação em fatias com orçamento de 5 ms. O índice de pesquisa reutiliza uma entrada apenas enquanto o lote, a entidade, o segmento e a estrutura de origem permanecem equivalentes.

## Comparação local

Builds de produção da base `b0b453f1` e da correção `a6eb2558`, no mesmo Apple M5 com Chrome 158 e aceleração Metal. O perfil Retina usa 1440 × 900 e DPR 2. Os outros dois usam limitação de CPU de 4× no Chrome, com desktop de 1280 × 720 e celular emulado de 390 × 844 com gestos táteis. O computador e a GPU são os mesmos nos três perfis.

Cada célula mostra a base → correção. P99 é o intervalo abaixo do qual ficaram 99% das amostras de animação durante o gesto. A coluna seguinte mostra a maior pausa individual. As contagens de workers incluem a entrada ou a saída da fase e excluem a preparação inicial da página.

| Perfil | Navegação | P99 (ms) | Maior intervalo (ms) | Intervalos > 250 ms | Workers hídricos |
| --- | --- | ---: | ---: | ---: | ---: |
| Mac Retina | Mapa | 466,6 → 50 | 500,1 → 66,7 | 20 → 0 | 20 → 0 |
| Mac Retina | Replay pausado | 466,6 → 16,8 | 499,9 → 33,5 | 31 → 0 | 30 → 0 |
| Mac Retina | Retorno ao mapa | 483,3 → 16,8 | 533,3 → 33,4 | 27 → 0 | 29 → 0 |
| Desktop, CPU 4× | Mapa | 2033,3 → 50,1 | 2166,5 → 83,4 | 20 → 0 | 12 → 0 |
| Desktop, CPU 4× | Replay pausado | 1866,6 → 50 | 1983,2 → 83,3 | 16 → 0 | 8 → 0 |
| Desktop, CPU 4× | Retorno ao mapa | 1949,9 → 50,1 | 1983,3 → 83,4 | 18 → 0 | 10 → 0 |
| Toque, CPU 4× | Mapa | 2616,6 → 66,7 | 2816,5 → 150 | 16 → 0 | 10 → 0 |
| Toque, CPU 4× | Replay pausado | 2400 → 66,6 | 2466,6 → 83,4 | 18 → 0 | 14 → 0 |
| Toque, CPU 4× | Retorno ao mapa | 2449,8 → 83,2 | 2466,5 → 133,3 | 18 → 0 | 27 → 0 |

O navegador preservou o canvas nas três fases e respondeu ao movimento da câmera. A rede hídrica abriu e fechou em cada perfil. Os percentis, a maior sequência de intervalos longos e os dados de viewport estão nos [resultados por execução](measurements.json).

## Evidência visual

Os vídeos acompanham a mesma sequência de navegação com mudanças de inventário sintético. O navegador desenha o parque, as cores dos lotes e as camadas da aplicação. A captura usa uma janela de medição menor do que o ensaio quantitativo. [Antes da correção](baseline.webm) · [Com a correção](candidate.webm)

O roteiro completo passou em desktop e celular emulado nesta revisão. Interrompeu o voo da câmera durante o play, manteve o Dia 10 ao explorar e retomou até Hoje com a câmera fixa. As oito capturas refeitas nesta execução mostram a abertura, o Dia 10 pausado, quatro lotes selecionados e a chegada a Hoje no [relatório do replay em desktop e celular](../commercial-timeline/README.md).

## Testes de regressão

- Passaram o typecheck, o build de produção e 62 testes focados de recursos da cena, rede hídrica, replay e mapa público. As regressões cobrem tentativas repetidas do React, alteração de geometria, cancelamento do worker e equivalência das coordenadas no caminho alternativo de CPU.
- A RPC passou no PostgreSQL descartável com permissões, recorte de setores, versões de planta, datas e reconciliação. O ensaio do mapa verificou também movimento reduzido, navegação pela barra e retorno aos modos Lista e Vendas com o carrinho preservado.
- A suíte completa apresentou 4.557 aprovações e 98 falhas. A comparação por nome identificou as mesmas 87 falhas registradas na árvore da base. Os 11 casos adicionais passaram numa execução isolada em um único worker. Os números da suíte integral são os da execução original.

## Reproduzir o ensaio

Usar Node com as dependências do projeto e Playwright com Chrome. Para testar outra revisão, usar o mesmo arquivo de entrada sintético e o mesmo roteiro de navegação nos dois builds. Na raiz de cada revisão, executar os comandos abaixo trocando o diretório de saída e a porta.

```sh
export VITE_SUPABASE_URL=http://127.0.0.1:54329
export VITE_SUPABASE_PUBLISHABLE_KEY=fixture
node --input-type=module -e "import {build} from 'vite'; await build({build:{outDir:'/tmp/mapa-fps',rollupOptions:{input:'scripts/commercial-timeline/index.html'}}})"
npx vite preview --host 127.0.0.1 --port 4392 --strictPort --outDir /tmp/mapa-fps
```

Em outro terminal, rodar o roteiro separadamente para `retina`, `constrained` e `touch`. Cada perfil percorre três fases de pelo menos 30 segundos, com quatro atualizações em cada uma. Para exigir zero workers hídricos adicionais e nenhuma sequência de dois intervalos superiores a 250 ms, definir `MAP_EXPECT_STABLE=1` no build corrigido. O roteiro registra os intervalos de `requestAnimationFrame` da aba visível, a movimentação efetiva da câmera, o número de atualizações executadas e os workers hídricos criados. O pior caso e as sequências consecutivas preservam os bloqueios que desaparecem na mediana. O tempo do botão da rede hídrica mede a resposta do controle. A comparação de coordenadas, abrangência e seleção é feita nos testes do renderizador.

```sh
node scripts/commercial-map-performance/inventory-navigation.cjs 4392 retina /tmp/retina.json
```

Os vídeos usam execuções separadas da medição. Com Playwright 1.65, definir `MAP_VIDEO=/tmp/mapa.webm MAP_SAMPLE_MS=7000` para gravar a primeira fase. O script apenas se conecta a 127.0.0.1.
