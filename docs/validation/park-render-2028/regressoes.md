# Regressões de abertura e continuidade

## Resultado integral da candidata final

Na revisão `33ec5375`, o Vitest executou **4.776 testes em 575 arquivos** com um worker no Mac M5. Foram 4.696 aprovações e 80 falhas em 46 arquivos. A execução durou 262 segundos e ocorreu depois da homologação gráfica, com a CPU reservada para a suíte. O caso que abre a Lista autorizada assim que o inventário está pronto, durante a preparação da cena, passou na execução integral. [Resultado da mesma ação no navegador](gestao/slow-import.json)

A base `4b971b9a` também apresentou essas 80 falhas na reexecução dos arquivos identificados anteriormente. O Vitest coletou 47 arquivos nesse recorte, com 313 aprovações e 80 falhas em 393 testes. A comparação ordenou pares de **caminho relativo e nome completo** e conferiu também a quantidade de ocorrências de cada par. Os conjuntos de falhas coincidiram integralmente. A cobertura da base se limita aos arquivos reexecutados. [80 falhas comuns nas duas revisões, com seus identificadores](vitest-falhas-comuns.csv)

O comando abaixo reproduz a execução completa da candidata.

```sh
npm test -- --maxWorkers=1 --reporter=json --outputFile=/tmp/vitest-final-serial.json
```

## Validações intermediárias por jornada

Candidata `3a47ff87`, base `4b971b9a`. Execução local com Vitest, um worker, no Apple M5. As suítes usam fixtures, o estado da aplicação e renderers de teste. Os tempos de navegador e a inspeção das imagens são ensaios separados.

| Jornada | Arquivos | Passaram / executados | O que foi exercitado |
| --- | ---: | ---: | --- |
| Abertura, retomada e shaders | 13 | 103 / 103 | Prewarm, três desenhos válidos da tentativa atual, controles instalados, falha de dados, estado degradado, tentativa de recuperação, fallback para Lista, descarte e shaders de seleção/interior |
| Câmera, interiores e seleção | 9 | 66 / 67 | Transições de câmera, distinção entre arraste e clique, enquadramento público e retorno, painel, renderização de módulos e perda simulada de contexto |
| Qualidade, materiais e estados | 6 | 70 / 70 | DPR adaptativo, política de navegação, hachuras, contorno da parcela e atributos de status |
| Permissões, vendas e publicação | 11 | 80 / 82 | Escopo de comissão, consulta de revisão, venda pendente, recuperação de tentativa, taxas, carrinho, ficha pública e QR |
| Solo, vegetação e Exporural | 5 | 45 / 48 | Posições, máscaras de circulação, sobreposição, folgas de plantio, talude e malha de terraço |

**364 de 370 testes passaram.** Os seis casos que falharam também falharam ao reexecutar seus arquivos em `4b971b9a`. Três comparam texto-fonte de implementação (atlas de pavilhão, consulta de comissão e plano de ambiente industrial). Dois esperam uma contagem desatualizada (111 lotes contra 108; um recorte de piso de serviço contra três). O sexto detecta sobreposição de aproximadamente 0,0231443 entre Q-S-22 e B37 na proposta cartográfica existente.

Ao alternar a preferência de hidrologia depois da prontidão, a fila antiga perdia tanto a preparação do interior já agendada quanto a preparação de pós-processamento enfileirada em seguida. O novo teste reproduziu a fila vazia antes da correção. Com a mudança, observa a execução dos dois trabalhos na ordem de prioridade e a conclusão da hidratação. A contagem de quadros de apresentação continua vinculada à tentativa de renderização vigente.

### Reprodução

Na raiz do checkout, execute o comando a seguir para o mesmo recorte, inclusive os testes cartográficos de comparação.

```sh
npm test -- --maxWorkers=1 \
  commercialMapInteractiveBoot.test commercialMapProgressiveBoot.test commercialMapRendererHealth.test \
  commercialMapPreparationRecovery.test commercialMapOpeningRecovery.test commercialMapPrewarm.test \
  commercialMapPortalPrewarm.test commercialMapSceneShaderWarmup.test \
  commercialMapSelectionShaderWarmup.test commercialMapInteriorShaderWarmup.test \
  commercialMapDeferredResources.test commercialMapRouteDataObservation.test \
  commercialMapMaterialPreparation.test commercialMapCameraTransition.test commercialMapVisitCameras.test \
  commercialMapInteraction.test commercialMapPanelSelection.test publicCameraFraming.test \
  publicMapInteractionScope.test commercialMapPavilionOperationalRenderer.test \
  commercialMapPavilionRendering.test commercialMapSoyHarvestContextLoss.test \
  commercialMapAdaptiveQualityController.test commercialMapAdaptiveQualityRuntime.test \
  externalLotRendering.test externalLotStatusMaterial.test externalLotFrameGeometry.test \
  externalLotPresentation.test currentOrgRouteStability.test commissionMapPortals.test \
  commissionMapMigration.contract.test commercialMapRevisionRefresh.test commercialPackageCheckout.test \
  saleAttemptRecovery.test salesCheckoutFees.test soldLotCartRefresh.test publicParkQr.test \
  publicMapRecovery.test commercialDashboardScopes.test commercialMapSiteEnvironment.test \
  commercialMapVegetationPilot.test commercialMapQuadrasABLactalis.test \
  commercialMapExporuralLandscape.test exporural2028Revision.test
```

### Suíte Vitest completa e comparação das falhas

A suíte completa na candidata `6fa4ac99` executou 4.772 testes em 574 arquivos. Passaram 4.692 testes e falharam 80. Os 46 arquivos que continham falhas foram reexecutados em `4b971b9a`, na mesma máquina e com as mesmas dependências. Na base esse recorte executou 393 testes, com 313 aprovações e 80 falhas. O conjunto de pares **caminho relativo do arquivo e nome completo do teste** foi idêntico nas duas revisões. A execução integral precede o ajuste final de cor das instâncias. O recorte de 46 arquivos define a cobertura da reexecução na base.

Para repetir, execute `npm test -- --reporter=json --outputFile=/tmp/fenasoja-tests.json` na candidata. No checkout da base, passe ao mesmo comando os caminhos de `testResults` com algum `assertionResults[].status === "failed"`. Compare esses caminhos relativos e `fullName` das asserções com falha.

### Segunda execução integral sob concorrência

Uma segunda execução integral começou às 21h46 de 7 de dezembro enquanto também rodavam navegadores e suítes gráficas. Houve 4.676 aprovações e 99 falhas entre 4.775 testes em 575 arquivos. As 80 falhas da primeira execução estão incluídas. As 19 adicionais se concentraram em seis arquivos. A árvore de trabalho recebeu ajustes durante essa execução, que antecedeu o build usado para homologar o retorno ao parque.

A reexecução dos seis arquivos com um worker registrou 52 aprovações entre 55 testes. Dentre as 19 falhas adicionais da execução integral, apenas a consulta de preço de Exporural na presidência voltou a falhar. Duas consultas irmãs (ICS e Automóvel) falharam nessa reexecução depois de passar na execução integral. Na base, a reexecução isolada do arquivo de presidência passou em oito de nove casos e reproduziu o timeout de Exporural. A mensagem nas três consultas aguardava o diálogo enquanto o DOM ainda exibia “Verificando o acesso à planta comercial…”. As três consultas passaram na primeira execução integral da candidata. A variação entre execuções impede atribuir essa diferença à mudança de renderização.
