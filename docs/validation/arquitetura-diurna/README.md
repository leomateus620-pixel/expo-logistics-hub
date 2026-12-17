# FenaSoja 2028 · O parque à luz do dia

O portão do chalé ocre na Q2 é um bom lugar para começar a revisão. Antes, uma janela cruzava a folha de aço e o acesso terminava no jardim. Agora dá para seguir a passagem da guia até a garagem e a porta. Na frente do P5, a dobra da testeira projeta sombra sobre as venezianas. Na Arena, os apoios em V deixam ver o espaço sob a cobertura. No Arvoredo, a sombra atravessa a calçada.

Comparação entre `ea5b10ff` e o código do mapa em `5df83c05`. Os dois builds usam o mesmo inventário sintético. Os commits seguintes reúnem a instrumentação e as evidências. A revisão limita-se ao desenho, à iluminação e às verificações. Permanecem os lotes, módulos, numeração, preços, permissões, regras de venda e rotas. Não há migração de banco ou nova dependência de execução.

[Critérios de revisão](criterios.md) · [Fontes e limites fotográficos](referencias.md) · [Como repetir](reproduzir.md) · [Tentativas e pontos em aberto](../../../IMPOSSIBLE.md)

## Visita em dez paradas

Cada linha repete pose, lente e resolução no perfil Detalhe. As miniaturas em WebP vêm do próprio canvas. Abra uma imagem para ver o detalhe. As medições usam a captura original antes da conversão.

| Vista | Base | Proposta |
|---|---|---|
| Abertura e ocupação do parque | ![Abertura inicial](imagens/abertura-base.webp) | ![Abertura diurna](imagens/abertura-proposta.webp) |
| Q2 · encontro da varanda com o portão | ![Chalé original](imagens/Q2-base.webp) | ![Chalé e portão livres](imagens/Q2-proposta.webp) |
| Q3 · entrada social e jardim | ![Q3 antes](imagens/Q3-base.webp) | ![Q3 com acessos separados](imagens/Q3-proposta.webp) |
| P5 · lateral e testeira da entrada | ![P5 antes](imagens/P5-base.webp) | ![P5 depois](imagens/P5-proposta.webp) |
| P8 · marquise sobre a Rua Argentina | ![P8 antes](imagens/C-frente-b4-base.webp) | ![P8 depois](imagens/C-frente-b4-proposta.webp) |
| P7 · portão e passeio | ![P7 antes](imagens/P7-base.webp) | ![P7 depois](imagens/P7-proposta.webp) |
| Arena · sob a cobertura | ![Passagem inicial](imagens/arena-interna-base.webp) | ![Treliças e apoios](imagens/arena-interna-proposta.webp) |
| Arena · relação entre vão e rua | ![Rua da Arena antes](imagens/trelica-base.webp) | ![Rua da Arena depois](imagens/trelica-proposta.webp) |
| Etnias · varanda da Casa Italiana | ![Escada antes](imagens/italia-escada-base.webp) | ![Escada depois](imagens/italia-escada-proposta.webp) |
| Arvoredo · saída da sombra | ![Arvoredo antes](imagens/arvoredo-sombra-base.webp) | ![Arvoredo depois](imagens/arvoredo-sombra-proposta.webp) |

## Decisões por setor

Os caminhos a seguir são relativos a [commercial-map](../../../src/features/commercial-map). A [lista de 105 referências](parque.csv) distingue 37 representações especializadas, 11 acessos cadastrados, áreas, volumes integrados e outras referências. Os 44 elementos temporários retirados da cena permanecem ausentes. A lista registra o tratamento de cada referência e indica a tomada correspondente.

### Avenida e vizinhança

- [49 parcelas](quadras.csv) com 43 usos residenciais, três comerciais e três terrenos livres. Os 46 imóveis conservam entrada social. Há 37 acessos com portão e nove com caminho compartilhado. Os ajustes preservam os volumes implantados, a posição das piscinas e as distinções entre o que é visível e o que foi inferido.
- [99 interferências antes, zero ao final](vaos.csv). O teste nos eixos próprios das peças reproduziu os 41 pares do kit, em 30 endereços. A verificação estendida incluiu 22 conflitos de peitoril e 36 de porta. A tolerância de penetração é 1 mm. O ensaio cobre essas classes de vãos. Não constitui um teste de colisão de todo o parque.
- `utils/residentialFacade.ts` calcula os trechos expostos de cada parede. `utils/lateralResidentialGeometry.ts` reserva a faixa da ala, do acesso e dos portões antes de distribuir as 445 janelas. Dez portões precisaram mudar de centro. Os caminhos chegam à guia, 88 pilares apoiam-se em 44 patamares e os encontros das águas recebem cumeeiras e espigões.
- `utils/lateralResidentialAssets.ts`, `utils/residentialFrontageFinish.ts` e `components/canvas/LateralResidentialDistrict.tsx` compartilham geometrias, acabamentos e dados por instância. Os frisos do aço e da madeira acompanham a orientação da fachada. O conjunto detalhado passou de 2.038 para 4.487 peças instanciadas. O total de grupos continua em 67 de peças mais cinco de piso, até 72 chamadas de cor se todas as células estiverem ativas. O limite de chamadas não elimina o trabalho adicional de vértices e sombras.
- O [inventário do entorno](entorno.csv) separa 50 receitas de desenho das 22 implantações que usam 13 delas. Os quatro [GLBs de estudo](estudos.csv) orientaram a leitura do chalé e da marquise. Não são solicitados pelo mapa.

### Rua Argentina e pavilhões

- `utils/pavilion5Architecture.ts`, `utils/pavilionArchitectureLayout.ts` e `utils/pavilionEntranceTrim.ts` tratam as dobras e venezianas de P5, as tesouras, apoios e empenas de P8 e P13. As faixas ao longo das soleiras de P12, P8 e P13 ficam no mesmo grupo da plataforma. A mudança para Ultra mantém o piso e o passeio contíguos.
- `components/canvas/pavilions/pavilionSurfaceBatches.ts` agrupa as peças por acabamento. P1, P12, P8, P13, P3 e P5 usam respectivamente 192, 176, 306, 201, 222 e 368 caixas. O maior número de materiais por edifício é dez. O conjunto soma 50 chamadas de cor pelo contador de arquitetura. Os limites do projeto são 600 caixas e 12 grupos por pavilhão. O contador não inclui a planta interna, sombras nem todas as outras camadas da cena.
- `utils/miranteStreetEdge.ts` e `components/canvas/CommercialPavilion.tsx` tratam as aproximações a P7 e P14 pelos vãos da planta. Os acessos e o fundo das edificações ainda dependem de conferência em campo.

### Arena, Etnias, Casa FenaSoja e Arvoredo

- `utils/arenaAccessStructure.ts`, `components/canvas/ArenaAccessStructure.tsx`, `arenaSurface.ts` e `arenaRails.ts` definem a malha dos apoios, as diagonais, as bordas, os guarda-corpos e os paraciclos. A via central fica livre. Piso e faixa tátil compartilham uma base. A estrutura usa cinco chamadas de cor e 5.840 triângulos em detalhe.
- `utils/italianVeranda.ts` e `components/canvas/StrategicLandmarks.tsx` conectam os 14 degraus ao patamar, à varanda e aos apoios. `utils/recessedGlass.ts` compartilha a resposta do vidro recuado. No Arvoredo, `utils/internalTreeVisuals.ts` e `components/canvas/vegetationPilotMaterial.ts` alargam a base dos troncos dentro do raio de plantio e filtram a casca à distância.
- Em `components/canvas/headquarters`, a sede refinada e os visitantes acompanham a luz vigente. A projeção solar fixa e os dois arquivos auxiliares de iluminação saíram desse carregamento. A versão leve continua disponível durante a preparação do ativo.

### Luz, sombra e escala

A elevação do sol diurno passou de 24° para 50°. O azimute escolhido é 34° a partir de −Z, no sentido horário no plano do mapa. É uma direção de apresentação compartilhada por Gestão e Parque Completo. Não se conhece a orientação solar exata das fotos. O relógio mantém suas demais fases.

Em `data/commercialMapEnvironment.ts`, `components/canvas/CommercialMapEnvironment.tsx`, `daylightShadowWindow.ts` e `parkTwilight.ts`, a direção e o alvo da sombra são tratados em conjunto. Perto do solo, o recorte acompanha a câmera em passos com histerese. O atlas preserva o limite de resolução. A navegação mantém o controlador de DPR do mapa.

- [Haste de 3 m](haste.csv) na luz do renderizador. A sombra inicial mede 6,734 m contra 6,738 m previstos. Na proposta mede 2,490 m contra 2,517 m. O erro fica abaixo de dois pixels. O teste inclui mais dois ângulos e a inversão do azimute.
- [Luminância](luz.csv) em dois quadrados de 30 × 30 pixels no Arvoredo. A razão entre os pontos destinados ao sol e à sombra mede 0,96 na base e 3,43 na proposta. F25 mede 5,89 em duas regiões da fotografia com seu perfil de cor aplicado. Não há pixels recortados nas amostras. A foto tem outra exposição e serve como comparação visual.
- [Escala no buffer do piloto](piloto/modulos.csv) em duas coberturas de 5,33 m e 11,75 m e ângulos de 0° e 30°. Antes a largura aparente de uma telha mudava de 22 para 49 cm conforme a casa. As duas águas agora usam 25 × 34 cm. Os painéis de controle separam o módulo do tijolo, os frisos da chapa e as juntas de 1,50 m do piso.
- [Seis vistas fotográficas](ajuste.csv) com [marcos de ajuste e de controle](marcos.csv). F06, F08, F17 e F21 têm mediana de controle dentro de 3%. **F07 chega a 4,54% e F11 a 3,72%.** Na Arena, o ajuste da própria câmera ultrapassa 3% nas duas tomadas. F21 tem apenas dois pontos de controle. Preservamos o traçado da via. As [notas de referência](referencias.md) registram as hipóteses, as mudanças entre tentativas e as fotos necessárias para reduzir a incerteza.

## Resultados na revisão entregue

No Mac com Apple M5 e 16 GB, Chrome 159 em WebGL2 com ANGLE Metal, comparei dois builds locais de produção com diagnóstico. As [120 aberturas da Gestão](gestao.csv) incluem dez pares para cada combinação de qualidade e cache com ordem alternada. A mediana até o primeiro gesto inclui a navegação. O tempo de realce começa no clique e termina no desenho da seleção de Q-D-01. Com dez amostras, o P95 pelo posto superior é o máximo observado.

| Perfil | Cache | Base → proposta em ms | Variação | P95 do realce da proposta |
|---|---|---|---|---|
| Automático | Frio | 2.309,2 → 2.290,6 | −0,81% | 39,0 ms |
| Automático | Quente | 1.831,3 → 1.832,2 | +0,05% | 13,8 ms |
| Detalhe | Frio | 2.300,9 → 2.296,8 | −0,18% | 35,0 ms |
| Detalhe | Quente | 1.832,3 → 1.836,6 | +0,23% | 14,0 ms |
| Fluidez | Frio | 2.303,0 → 2.337,0 | +1,48% | 37,0 ms |
| Fluidez | Quente | 1.828,8 → 1.844,8 | +0,87% | 13,7 ms |

- Nenhum pedido de modelo de aproximação ou de ativo exclusivo do Ultra identificado até o gesto. O JavaScript compartilhado entra na contagem de bytes. Os tempos de ficha e preço incluem a apresentação de dados simulados.
- [84 pares de câmeras e 46 entradas adicionais](poses.csv). Os pares têm a mesma posição, alvo, orientação, lente, projeção, resolução e DPR. Os contadores são instantâneos. O custo de materiais é uma estimativa das texturas acessíveis. Não representa a memória total do driver.
- Build de produção com diagnóstico, verificação de tipos e **98 testes focados em dez arquivos** passaram na revisão do mapa. Os 54 pontos de contato examinados nas soleiras de P8, P12 e P13 em Detalhe e Ultra apresentaram uma superfície por ponto. A seleção de Q-D-01 por toque em janela simulada funcionou em quatro alturas.
- A [série piloto](piloto/) inclui ensaios anteriores a ajustes finais de geometria. Os arquivos de desempenho sem sufixo correspondem à etapa de recorte de sombra. Os de sufixo `-f79de04c` incluem a otimização de amostras do Ultra. A suíte integral passou com 1.147 testes em uma revisão anterior. A [receita de reprodução](reproduzir.md) também descreve verificações opcionais.
- A coleta complementar foi encerrada antes de repetir o percurso longo, a suíte integral, os ciclos de recuperação e a série pública completa na revisão final. Nenhuma medição em celular físico. A máquina esteve na bateria durante parte da série. Os números dependem do equipamento e da carga local.

## Reversão seletiva

Use uma branch de correção limpa sobre a revisão a corrigir. Os identificadores abaixo são da história da PR antes de um eventual squash. Para uma regressão isolada no recorte de sombra, por exemplo, reaplique o inverso de apenas essa alteração, confira o diff e valide o mapa nas duas rotas.

```bash
git revert --no-commit 6d36c4bc
git diff --cached --check
git diff --cached --stat
npm run typecheck
npm test -- --maxWorkers=3 --testTimeout=60000
npm run build
```

Para os conjuntos com vários commits, aplique na ordem indicada, do mais recente para o mais antigo. O ensaio de reversibilidade usou `git apply -R --cached --3way` em índices descartáveis apontando para `5df83c05`. Ele verificou o encaixe dos patches. Não compilou uma versão para cada reversão.

| Parte | Ordem dos commits ou arquivos | Atenção na revisão |
|---|---|---|
| Recorte de sombra da câmera baixa | `6d36c4bc` | Conserva o novo ângulo do sol. Rever a calçada, o retorno à órbita e a passagem pelo entardecer. |
| Sede refinada e visitantes | `4434868d` | Os arquivos antigos permanecem disponíveis. Conferir a carga de B12, o grupo de visitantes e o descarte do recurso anterior. |
| Espigões e cumeeiras | `2288bdc1` | Preserva as UVs métricas. Repetir o ensaio das duas águas. |
| Acabamento das entradas | `ddaa4a4e` | Reverte o desenho dos frisos e das juntas. Conserva os acessos e as reservas de vãos. |
| Patamares | `ad9e9cfa` | Verificar os 88 pés das colunas. A revisão anterior pode reintroduzir colunas sem apoio. |
| Pavilhões | `5df83c05`, `7e1b9ea1`, `cdb4c248`, `9f87c7e3`, `9ca31724` | Reavaliar os oito interiores, o piso e o caminho do Ultra. As alterações de uma única frente podem ser limitadas ao gerador dela. |
| Arena | `25c0d4ee`, `f62e8890`, `e827a838`, `9600d2e9`, `fb7ffe85` | A versão final de `commercialMapDaylightInventory.test.ts` também cobre a vegetação. Preservar os casos que ainda se aplicam. |
| Direção e intensidade do dia | Após o recorte, `b96f1625` | Manter os testes posteriores de vidro e de Ultra em `commercialMapDaylight.test.ts`. Refazer a prova da haste. |
| Filtro do Ultra | `f79de04c` | O teste de vidro no mesmo arquivo surgiu depois. Repetir o percurso com o perfil ativo. |
| Vegetação, vidro e Etnias | `dccee0dc`, `fbf7a364` e `401176f1` identificam as três mudanças distintas | Escolher só o trecho da família afetada. Há sobreposição em `finishes.ts`, `lateralResidentialAssets.ts` e `StrategicLandmarks.tsx`. Evitar substituir os arquivos inteiros. |
| Geometria residencial | `23b0b2ef`, `1ee6b2c9` e `055a66ea` são a origem dos caminhos, telhas e vãos | Retirar primeiro os acabamentos que usam esses dados. Preservar o tratamento compartilhado de vidro. Recontar as obstruções e as passagens antes de aceitar qualquer retorno. |

Em caso de squash, recupere a referência original da PR para consultar os commits, ou use a diferença entre a revisão integrada e seu pai nos arquivos correspondentes. Os grupos com arquivos compartilhados exigem seleção de trechos e reconciliação de testes. Nenhuma dessas mudanças pede reversão de dados comerciais.
