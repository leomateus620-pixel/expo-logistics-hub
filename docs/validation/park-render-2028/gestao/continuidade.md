# Gestão · continuidade e recuperação

A validação abre a rota normal `/mapa-comercial` em um build Vite de produção. A sessão, a organização e as respostas PostgREST são locais e sintéticas. O inventário tem UUIDs determinísticos e vínculos de pavilhão, módulo, lote e geometria. A rede comercial real e as credenciais da operação ficam fora deste ensaio.

## Abertura com inventário persistido

No Chrome 158 do Mac com Apple M5, a sonda associou os três programas aposentados antes da primeira apresentação aos materiais das instâncias `pavilion-progress-body`, `pavilion-progress-face` e `pavilion-progress-beam`. Na revisão anterior à correção, o início automático do amanhecer desmontava os marcadores durante a preparação. A primeira tentativa capturava 125 programas. A segunda capturava 122. A fixture com IDs `reference:` exclui os indicadores de venda dos pavilhões e não reproduz esse caminho.

A mudança em `8cbfefe1` conserva os três recursos e pausa projeção e animação enquanto o grupo está oculto. O teste de componente com Three real verificou ocultação, retomada dos marcadores com os mesmos UUIDs e descarte dos três materiais ao desmontar a camada. O teste de navegador identifica os donos dos programas durante a submissão e observa a visibilidade do grupo no ciclo do amanhecer.

## Resultado na candidata `7932a2c3`

Em Chrome 158 no Mac com Apple M5, passaram os 16 casos desktop. Em três casos de reprodução de falhas e na navegação anônima, a Gestão também conservou o escopo e o acesso à Lista. As fichas usadas no ensaio são sintéticas. [Desktop](desktop.json) · [Lista, inventário e autenticação](fallback.json)

| Ação | Observação no navegador |
| --- | --- |
| Amanhecer | Os três materiais foram submetidos uma vez no primeiro conjunto observado, permaneceram vivos durante a ocultação e reapareceram com os mesmos identificadores. Zero programas aposentados na sonda. |
| Atualização de disponibilidade | A ficha de Q-D-01 mostrou R$ 1.000,00. Depois da alteração no servidor de fixture, a verificação de revisão provocou nova leitura das três páginas de lotes. A ficha passou a Venda em aberto e o atributo de 36 vértices mudou para a hachura de venda aberta. A geometria, a cena, a câmera e a pose conservaram identidade. O próximo resultado abriu Q-D-02. |
| Busca, seleção de módulo e retorno | Foram 11 ciclos em oito pavilhões. P7 (57 módulos), P12 (257) e P13 (104) foram visitados duas vezes. Após abrir e fechar a ficha pelo Canvas, o controle de voltar permaneceu disponível dentro do pavilhão. Ao sair, a distância entre poses externas foi zero tanto para a posição quanto para o alvo nos 11 ciclos. [Vídeo do módulo 34 no Pavilhão 13](pavilhao-13.webm) |
| Perda de contexto | O navegador disparou `webglcontextlost` e `webglcontextrestored`. A cena voltou a apresentar quadros com saúde `ready`, uma perda registrada, sem erro e com a mesma cena. |
| Entrada anônima e falhas de leitura | A entrada anônima redirecionou a `/login` sem consulta de inventário. Uma resposta 503 recuperou na segunda leitura. Uma 403 fez uma leitura e manteve o inventário oculto. WebGL indisponível ofereceu Lista e ficha de Q-D-01 com zero Canvas WebGL. |

Em uma sessão separada, o navegador reteve o módulo do Canvas. Com a leitura autorizada concluída, o carregador ofereceu **Abrir lista**. A Lista exibiu Q-D-01 antes de o renderer terminar a importação. A ação **Ver no mapa** e a liberação do módulo levaram à ficha do mesmo lote e a um quadro apresentado com saúde `ready`. [Módulo atrasado e desktop de 1024 px](slow-import.json)

Nos dois navegadores móveis emulados, a rotação para 844 × 390 preservou a cena. O Chromium recebeu dois contatos via CDP e a pinça aproximou a câmera em torno do mesmo alvo. O WebKit recebeu um toque por Playwright. Ambos abriram a ficha, atualizaram o estado através do inventário e concluíram a entrada no pavilhão, seleção de módulo e retorno. São quatro casos por navegador, executados no Mac M5. A pinça no WebKit e os gestos em aparelho físico ficam sem cobertura. [Chromium 158](touch.json) · [WebKit 26.5](webkit.json)

| Viewport em pixels CSS | Canvas com painel recolhido | Área de cena livre, recolhido | Painel aberto | Área de cena livre, aberto |
| --- | --- | ---: | --- | ---: |
| 1366 × 768, Chromium | 1366 × 704 | 959.728 px² | 274 × 704, ao lado | 768.768 px² |
| 1024 × 768, Chromium | 1024 × 704 | 718.960 px² | 274 × 704, ao lado | 528.000 px² |
| 390 × 844, Chromium emulado | 390 × 756 | 273.780 px² | 390 × 658,31, sobre a cena | 38.098 px² |
| 390 × 844, WebKit emulado | 390 × 755,98 | 273.774 px² | 390 × 658,31, sobre a cena | 38.092 px² |

As áreas descontam a interseção do painel com o Canvas. O controle recolhido ocupa 44 × 44 px no desktop. O painel inferior recolhido ocupa 54 px de altura nos dois navegadores móveis. Abrir o painel no desktop estreito deixa 750 px de largura para o mapa. No celular, restam cerca de 98 px verticais de cena acima do painel aberto.

O JSON registra as contagens de texturas, geometrias e programas após cada retorno. A sonda de compilação conserva referências ao primeiro conjunto de materiais durante a sessão para verificar seus donos. As contagens indicam recursos registrados no renderer. A medição de heap e coleta de lixo exige uma sessão dedicada.

Na base `4b971b9a`, o primeiro voo externo do P13 já havia terminado 677 ms antes da entrada. Na saída, o quadro externo voltou ao mesmo tamanho. Uma notificação do painel iniciou `panel-layout` durante o voo `interior-return`, antes dos 529 ms previstos para concluir. A posição final ficou a 1,554 unidade de mundo da inicial e o alvo a 0,309. A correção `fb53d26e` atualiza a projeção da lente durante a volta e deixa o controlador concluir o percurso até a pose guardada. [Diagnóstico de câmera e shaders](diagnostico.json)

O par 03 da série fria definitiva também registrou uma recuperação automática. O primeiro conjunto tinha 755 materiais e 125 programas. A nova coleta, cerca de 1 ms após detectar a aposentadoria, teve 756 materiais e 125 programas e chegou à prontidão. A série principal coleta contagens agregadas e a sonda de propriedade roda em sessão separada. O material responsável nesse evento residual permanece sem identificação.

## Reprodução

Use a mesma fixture de UUIDs da série de abertura. Execute na raiz do repositório, com o servidor de QA na porta local informada. `PLAYWRIGHT_MODULE` admite uma instalação externa do Playwright. A captura de programas e o vídeo são opcionais e acrescentam custo ao percurso funcional.

```sh
npx tsx scripts/commercial-map-performance/review-inventory.ts /tmp/park-inventory.json
MAP_REVIEW_PROGRAMS=1 MAP_REVIEW_VIDEO=1 node scripts/commercial-map-performance/management-continuity.cjs 4525 /tmp/park-inventory.json /tmp/park-functional desktop
node scripts/commercial-map-performance/management-continuity.cjs 4525 /tmp/park-inventory.json /tmp/park-functional touch
node scripts/commercial-map-performance/management-continuity.cjs 4525 /tmp/park-inventory.json /tmp/park-functional webkit
node scripts/commercial-map-performance/management-continuity.cjs 4525 /tmp/park-inventory.json /tmp/park-functional fallback
node scripts/commercial-map-performance/management-continuity.cjs 4525 /tmp/park-inventory.json /tmp/park-functional slow-import
npm test -- pavilionSalesProgressLifecycle.test pavilionSalesProgress.test
```

O modo `fallback` desativa WebGL antes de a página iniciar. A verificação de permissão injeta 403 e a de recuperação injeta 503 somente na primeira leitura do projeto. O modo desktop aciona `WEBGL_lose_context` no Canvas apresentado. O percurso de disponibilidade altera o servidor de fixture e dispara o evento de foco que a aplicação usa para revalidar a assinatura. A comparação observa a ficha, atributos de hachura, câmera e os lotes de geometria instalados no renderer.
