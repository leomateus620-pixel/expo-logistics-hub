# Fenasoja Meeting, Parque Completo, linha do tempo e ícones

Comparação do preview local com a main em `09fa5ae5`. Os registros nas imagens são dados de validação. O frontend usa os componentes, os controles de acesso e os contratos de dados da aplicação. Nenhum serviço novo ou pacote de animação.

| Frente | Antes e depois | Exercício em navegador |
| --- | --- | --- |
| Meeting · Agenda de Eventos | [Evento e relatório](meeting.jpg) · [Gravação e processamento](captura.jpg) | Evento, consentimento, uma abertura do microfone virtual, gravação, pausa, saída para o evento, retomada, perda/retorno de rede, finalização, envio de dois WAV, processamento e PDF da versão. Consulta sem permissão de revisão. |
| Parque Completo | [Mapa e pavilhão](parque.jpg) · [Lista e ficha](ficha.jpg) | Três setores externos e sete pavilhões publicados no cenário. Toque, teclado, retorno de foco, cessões, lote vendido, preço de disponível, navegação rápida, indisponibilidade de rede e fallback sem WebGL. Link dedicado e parque em 320 px. |
| Linha do tempo comercial | [Data e operação selecionada](linha-do-tempo.jpg) | Em desktop e celular, posicionar a barra, pausar, inspecionar a operação, conservar a seleção, retomar do mesmo dia e voltar o foco. Teste de agrupamento com dois pedidos da mesma empresa. |
| Identidade | [Emblema do portal](icones.jpg) | Desktop e celular. O preenchimento do emblema de Restaurante e Arena passou do laranja da versão anterior para o dourado da identidade, com variantes de traço adequadas a superfícies claras e escuras. |

O teste de captura rodou em Chromium 153 com dispositivo virtual e a implementação WAV compatível do próprio gravador. As respostas do servidor do Meeting foram reproduzidas em loopback. O PDF de teste foi renderizado pelo exportador do projeto. A transcrição por serviço externo, o armazenamento remoto de áudio e a geração real por IA ficam fora dessa medição. A interação móvel do Meeting e do parque foi conferida em WebKit 26.0 com viewport de iPhone. A linha do tempo usou Chrome com viewport e toque móveis.

## Desempenho do parque

Medianas de três entradas frias e três retornos com cache por navegador e versão, alternando base e candidata. Build de produção, inventário idêntico, HTTP local, viewport de 1440 × 900 ou 390 × 844. O tempo de navegação vai do clique à presença da nova visualização. O arrasto mede o intervalo entre quadros com requestAnimationFrame. Os resultados incluem a variação do escalonador da máquina de teste.

| Perfil | Mapa pronto, frio | Mapa pronto, cache | Setor → lista, cache | Intervalo p95 dos quadros no arrasto, cache |
| --- | ---: | ---: | ---: | ---: |
| Chrome desktop, base → candidata | 2701 → 2703 ms | 2614 → 2142 ms | 24 → 26 ms | 16,7 → 16,7 ms |
| WebKit móvel, base → candidata | 3263 → 2921 ms | 2643 → 2710 ms | 33 → 54 ms | 18 → 19 ms |

A entrada direta na Lista do parque e a abertura sem WebGL dispensaram o módulo 3D. Com o 3D ativo, o JavaScript comprimido em cache frio passou de 1157 para 1158 KiB. A navegação por área conservou o documento do navegador.

## Verificação local

- `npm run typecheck` e `npm run build` passaram.
- 114 testes focados passaram em 14 arquivos de captura, integração do Meeting, mapa público, linha do tempo e marca.
- `npm test -- --config vitest.config.ts --maxWorkers=3` encontrou os mesmos 86 testes com falha nos mesmos 49 arquivos da main e da candidata. Passaram 4622 testes na main e 4623 na candidata. O ESLint nos arquivos TypeScript modificados reproduziu os mesmos 46 erros e nove avisos preexistentes.
- O roteiro integrado do parque usou o build separado de diagnóstico documentado em `scripts/public-park`, incluindo troca de disponibilidade somente no inventário local.
