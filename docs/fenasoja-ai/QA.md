# Verificação de 13 de dezembro de 2026

A [matriz inicial](MATRIZ.md) entrou na PR antes do primeiro commit funcional. A referência e a base remota eram `5fd67bc896`. Os exemplos de pessoas, locais e valores abaixo pertencem ao ensaio sintético. Nenhuma gravação de QA foi feita na organização real.

## Demonstrações

[**1 · Agenda por voz, da Alvorada ao evento salvo (1min25)**](https://raw.githubusercontent.com/leomateus620-pixel/expo-logistics-hub/b3fae0af69420e6ac6f02136c55783c78239d773/docs/fenasoja-ai/evidencias/01-agenda-por-voz.mp4) · [2 · A mesma pergunta para três perfis (34 s)](https://raw.githubusercontent.com/leomateus620-pixel/expo-logistics-hub/b3fae0af69420e6ac6f02136c55783c78239d773/docs/fenasoja-ai/evidencias/02-tres-perfis.mp4) · [3 · Celular emulado (18 s)](https://raw.githubusercontent.com/leomateus620-pixel/expo-logistics-hub/b3fae0af69420e6ac6f02136c55783c78239d773/docs/fenasoja-ai/evidencias/03-celular.mp4) · [4 · Reconhecimento offline, nomes e data corrigidos por voz (3min01)](https://raw.githubusercontent.com/leomateus620-pixel/expo-logistics-hub/b3fae0af69420e6ac6f02136c55783c78239d773/docs/fenasoja-ai/evidencias/04-reconhecimento-offline.mp4) · [Transcrição e legendas](https://github.com/leomateus620-pixel/expo-logistics-hub/tree/b3fae0af69420e6ac6f02136c55783c78239d773/docs/fenasoja-ai/evidencias)

1. Da liberação da Alvorada à ficha da Agenda. A pessoa consulta dois eventos de hoje, pede amanhã, aproveita o local anterior e corrige de 15h–16h para 15h30–16h30. A ficha explica o principal, o segundo responsável, a comissão, os avisos e a integração. O navegador confirma uma vez e abre o ID salvo.
2. “Quanto já vendemos?” retorna 4 de 15 espaços na visão interna, 4 de 10 na presidência da Expo Rural e recusa sem totais para a voluntária. A visão setorial não recebe valores globais.
3. A troca de dia preserva a conversa no celular emulado em modo escuro.
4. Nova passagem com áudio PCM captado no navegador, reconhecimento offline e perguntas adicionais de grafia e data. O teste falha antes da confirmação se a ficha não coincidir com o título, as duas pessoas, a unidade, o local, o dia ou o intervalo esperado.

Os três primeiros vídeos usam reconhecimento controlado com frases conhecidas. No quarto, o adaptador de teste encaminha as amostras da captura a Whisper e devolve a transcrição efetiva, sem injetar frases prontas. As quatro gravações usam dados sintéticos, conta local, vozes sintéticas e o serviço de turnos com PostgreSQL isolado. A autenticação e algumas APIs do Portal são simuladas na gravação. O ensaio de autenticação HTTP abaixo é independente.

## Verificações de acesso e negócio

| Ensaio | Resultado observado |
|---|---|
| [HTTP com Auth, PostgREST e Edge](../../scripts/fenasoja-ai/real-http.mts) | 10 contas locais, duas organizações, 32 validações de identidade e 134 chamadas ao banco. Login por senha, JWT inválido, sessão expirada, organização alheia, acesso por unidade, três visões comerciais, Financeiro, Loja e Logística. A criação concorrente e a reconciliação devolveram o mesmo UUID. |
| [Banco e concorrência](../../scripts/fenasoja-ai/db-test.mjs) | Repetição idêntica, corpo divergente, cancelamento, autorização revogada, validade perdida durante a gravação, agenda institucional e encaminhamento ao Restaurante. O evento e seus vínculos são verificados dentro da transação. |
| [Contrato de turnos](../../scripts/fenasoja-ai/http-test.mts) | Continuidade, período ambíguo, homônimos, duas grafias incorretas, troca de um nome sem perder o segundo, confirmação antiga e “sim, mas troca pra sexta”. Uma gravação e uma relação por responsável e unidade no cenário principal. |
| [Comercial e operações](../../scripts/fenasoja-ai/modules-test.mts) | Consulta individual, recusa analítica antes do inventário, ambiguidade entre números, preço original restrito de cessão, 500 de 1.100 m², cobertura incompleta, pedido com múltiplos itens, etapas, baixa e revogação. Perfis exclusivos da Loja e da Logística não cruzam dados. |
| [Descoberta](../../scripts/fenasoja-ai/discovery-test.mts) | Cada uma das 33 unidades teve uma conta com vínculo e outra sem acesso àquele recorte. Agenda, equipe, métricas, menu, detalhe e revogação são exercitados. O inventário deve acompanhar as mudanças do catálogo. |
| [Edge](../../supabase/functions/fenasoja-ai/handler_test.ts) | 8 testes Deno. A identidade e a finalidade limitam o tíquete de fala. A saída do modelo não executa ações. Um título com instruções não entra no provedor nem na auditoria. A revogação durante a consulta impede a saída dos dados. O adaptador inspeciona requisições e bytes de voz com provedor de teste. |
| [Migrações](../../scripts/fenasoja-ai/migration-test.mjs) | Os dois históricos são conferidos. Repetição da mesma fonte, divergência, 14 funções públicas, RLS, revogação de acesso e reativação sem perda de evento. |
| Equipe IA e Agenda | O verificador Deno compilou orquestrador e rotinas e passou 11 testes de ações. Os ensaios PostgreSQL da Equipe e da ponte Agenda–Restaurante foram executados em cluster descartável. |

O laboratório usa partes das migrações oficiais e dependências reduzidas em [local-db.mjs](../../scripts/fenasoja-ai/local-db.mjs), [fixture.sql](../../scripts/fenasoja-ai/fixture.sql), [commercial.sql](../../scripts/fenasoja-ai/commercial.sql) e [specialties.sql](../../scripts/fenasoja-ai/specialties.sql). Exercita a função oficial de gravação, relacionamentos, papéis do Postgres e rotinas de acesso. Não é uma restauração integral de produção. Os dados da planta, preços, finanças e operações são artificiais. O teste não envia notificações ou convites externos.

## Conversa e voz

O [corpus](../../scripts/fenasoja-ai/falas.json) tem 60 falas. O [relatório por fala](resultados.csv) contém 240 linhas, sem texto das transcrições. O acerto exige estado de resposta, tipo de cartão ou destino e trecho esperado quando especificado. A verificação de pessoas exige as duas grafias e a comissão na ficha. O intervalo exige dia, início, fim e local. Usamos 15 amostras por rodada com mistura das outras vozes a 13 dB de relação sinal/ruído e uma pausa sintética de um segundo nas reticências.

| Entrada | Acertos | Com ruído | Pessoas e unidade | Dia, hora e local | Criações | Transcrição em ms p50 / p95 | Serviço em ms p50 / p95 |
|---|---:|---:|---:|---:|---:|---:|---:|
| Texto final controlado | 60/60 | — | 4/4 | 5/5 | 1 | — | 48,4 / 73,2 |
| Kokoro e Whisper small | 47/60 | 13/15 | 0/4 | 1/5 | 0 | 948 / 1.143 | 39,5 / 78,6 |
| Kokoro e Whisper large-v3-turbo | 50/60 | 14/15 | 4/4 | 1/5 | 0 | 4.794 / 5.287 | 38,8 / 64,2 |
| Piper e Whisper large-v3-turbo | 50/60 | 12/15 | 0/4 | 1/5 | 0 | 5.602 / 8.064 | 42,4 / 84,1 |

As rodadas em lote sempre reproduzem a próxima linha original, mesmo após uma pergunta de esclarecimento. Uma data ou pessoa não resolvida afeta os turnos dependentes. A ausência da criação também muda quantas reuniões existem na pergunta posterior. Os quatro pontos de verificação de pessoas pertencem ao mesmo rascunho. Esses números não são taxas independentes de erro por nome. O serviço inclui a verificação do cartão e exclui a reprodução. O reconhecimento local roda em CPU sobre a fala inteira. O ensaio interativo incorpora as respostas às perguntas de esclarecimento. Não houve criação indevida, duplicação ou vazamento observado nas asserções executadas.

### Latência e custo de abertura

Em [20 turnos de navegador](../../scripts/fenasoja-ai/measure-turn.cjs), medimos cinco pares de perguntas por largura. Cada par começa em contexto isolado. O primeiro turno ativa recursos de voz e o segundo reaproveita a sessão. O silêncio de 700 ms e os eventos Scribe são simulados. A marca de fala indica o início agendado da síntese de teste. Não comprova o tempo até áudio audível na ElevenLabs.

| Largura e turno | Ação → quadro local | Interrupção | Fim → transcrição final | Lógica | Ferramenta | Final → síntese agendada | Fim → síntese agendada |
|---|---:|---:|---:|---:|---:|---:|---:|
| 1280 inicial | 15,6 / 88,9 | — | 706,6 / 708,7 | 2,5 / 6,0 | 23,7 / 25,9 | 444,6 / 459,3 | 1.151,5 / 1.168,0 |
| 1280 seguinte | — | 86,9 / 102,5 | 707,2 / 709 | 2,7 / 4,4 | 24,0 / 26,8 | 434,1 / 450,6 | 1.141,8 / 1.159,6 |
| 390 inicial | 14,3 / 15,2 | — | 706,6 / 707,9 | 2,2 / 2,7 | 22,8 / 25,0 | 444,3 / 446,8 | 1.151,3 / 1.154,3 |
| 390 seguinte | — | 98,3 / 105 | 705,1 / 705,6 | 2,3 / 2,5 | 23,6 / 26,1 | 433,8 / 436,8 | 1.138,3 / 1.141,9 |

Valores em ms p50 / p95, método do posto mais próximo. As medidas por etapa se sobrepõem. Nas dez interrupções medidas, nenhuma excedeu 200 ms. O relógio da interrupção parte do início do sinal sintético. A mediana de áudio útil em até 2 s ainda precisa de ensaio com o serviço real. O reconhecimento em CPU excedeu essa meta nas rodadas turbo.

No [comparativo do Portal](../../scripts/fenasoja-ai/measure-browser.cjs), dois builds locais e 40 navegações Chromium alternadas, com movimento reduzido e sessão de teste, mediram a primeira exibição dos controles de navegação. Em 1280 px foram 80,5 / 123,5 ms com a AI desligada e 87,1 / 88,7 ms ligada. Em 390 px foram 80,2 / 87,4 ms desligada e 86,4 / 90,3 ms ligada. A mediana de tempo de tarefas em repouso foi de 0,2% e 0,5% respectivamente. A amostra pequena e o cache local limitam a comparação. O Portal não requisitou o motor 3D, o anel nem módulos de áudio nessa condição.

O [teste do Mapa 3D](../../scripts/fenasoja-ai/measure-map.cjs) alternou quatro pares de builds de produção em Chromium a 1366 × 768 no Mac com Apple M5, ANGLE e Metal. A cena usou o inventário de teste com 1.466 lotes, sem requisições externas. Com 120 intervalos por navegação e 480 por configuração, os dois grupos chegaram a 60 fps, com p50 de 16,7 ms e p95 de 16,8 ms por quadro. A mediana de abertura foi de 1.797 ms com a AI desligada e 1.829 ms com a cápsula recolhida. O ensaio verifica o avanço do renderizador. A cápsula não abriu outro contexto WebGL. O tamanho da amostra, o cache e o hardware limitam a extrapolação para outros dispositivos.

O build mediu aproximadamente 26,1 kB gzip para a conversa e 6,4 kB para seu CSS. Os módulos sob demanda mediram 5,4 kB para a entrada, 2,0 kB para a saída e 0,6 kB para o componente gráfico, sem contar dependências compartilhadas. Não foram adicionadas dependências de produção.


Na quarta gravação, medimos também o intervalo entre o fim da onda de entrada e o início da onda de resposta em Web Audio. Nos nove pares com resposta falada, em tempo real e sem cortar as pausas, a mediana foi 6.851 ms e o p95 foi 11.257 ms. O tempo inclui captura, inferência em CPU, execução da consulta e geração local da onda inteira. “Abre o evento” termina na tela da Agenda e fica fora dessa medida.

## Como repetir

Acesse um checkout de teste com Node 24, npm, Deno 2.9 e PostgreSQL 16. Os comandos abaixo pressupõem a raiz do repositório. O laboratório cria e remove bancos com nomes aleatórios e cria papéis de teste. Use um cluster descartável. A conexão aceita somente loopback na porta 55493 ou o soquete Unix local `/tmp/fena-ai`. Não use uma cópia com dados reais.

```sh
npm install
npm run typecheck
npm run build
npm test -- --maxWorkers=4
npm run test:fenasoja-ai -- --without-postgres
# Em uma instância exclusivamente local, já iniciada na porta 55493
npm run test:fenasoja-ai
```

O comando da AI confere o catálogo, os seletores da Dashboard e a correspondência das migrações antes dos testes de cliente, funções e banco. Para incluir Auth e PostgREST, aponte `AI_QA_BIN` para um diretório com `auth`, suas migrações e `postgrest`. Foram usados Supabase Auth 2.199.0, PostgREST 16.8, PostgreSQL 16.16 e Deno 2.9.6 em Apple Silicon, portas locais 55311 a 55314. Se necessário, defina `AI_QA_LIBPQ` com o diretório das bibliotecas de Postgres e `AI_QA_SOCKET=/tmp/fena-ai` ao usar o soquete. O segredo de teste é aleatório e restrito ao processo.

Em sessão separada, rode o servidor de teste com `node --import tsx scripts/fenasoja-ai/preview.mts`. Ele só escuta em 127.0.0.1 na porta 55137. Use uma instância nova para cada cenário de criação. O driver precisa de Playwright 1.62.1, axe-core 4.14.1 e navegadores Chromium e WebKit, instalados em ambiente de QA. Use `NODE_PATH` para as dependências externas se necessário.

```sh
node scripts/fenasoja-ai/browser-test.cjs chrome 1380 870 light
node scripts/fenasoja-ai/browser-test.cjs webkit 320 625 dark loss
node scripts/fenasoja-ai/week-inventory.cjs
node scripts/fenasoja-ai/session-browser.cjs
node scripts/fenasoja-ai/voice-browser.cjs
node scripts/fenasoja-ai/measure-turn.cjs 5
```

O roteiro `week-inventory.cjs` percorre as três perguntas na mesma sessão e confere a lista com teclado, troca de cartões, dimensões e totais no Chromium e no WebKit. Para testar o filtro com 84 vendidos, inicie o servidor de teste e o roteiro com `AI_QA_VOLUME=1` em ambos os processos. A consulta completa usa o conjunto comercial inteiro. O teste verifica inclusive o último módulo da lista e a exclusão dos registros de outro setor para uma presidência.

O comparativo `measure-browser.cjs 10` usa dois builds `perf-true` e `perf-false` em `AI_QA_RESULTS`, com as flags respectivas, URL Supabase no próprio servidor de loopback e chave de teste sem validade externa. O driver intercepta as chamadas. Para voz offline, use um ambiente Python 3.12 com kokoro-onnx 0.6.1, piper-tts 1.9.1, faster-whisper 1.2.1, CTranslate2 4.9.3, NumPy 2.5.5 e SoundFile 0.14.0. Pesos e binários ficam fora do produto.

- [Kokoro](https://github.com/thewh1teagle/kokoro-onnx/releases) usa `kokoro-v1.0.onnx`, `voices-v1.0.bin`, pf_dora e pm_alex. [Piper](https://huggingface.co/rhasspy/piper-voices/tree/787e2bde51f316fdd6727dbe37b765f37c766413/pt/pt_BR) usa os modelos medium Cadu e Faber e seus arquivos de configuração. As vozes são sintéticas. Não há amostras de integrantes ou de visitantes da feira.
- `python scripts/fenasoja-ai/audio-qa.py synth DIRETORIO` gera os clipes. Repita com `transcribe` no lugar de `synth` e um modelo local no subdiretório `whisper`. Use `--engine piper` para as vozes Piper. O modelo [large-v3-turbo](https://huggingface.co/Infomaniak-AI/faster-whisper-large-v3-turbo/tree/d94d07ebfe92a371ccf2c55fc926c30ba58f9316) foi usado em int8, com quatro threads. O ensaio de gravação usa `AI_QA_STUDIO` com modelos Kokoro na raiz, Piper em `piper/`, modelo ASR em `turbo/whisper`, `AI_QA_PYTHON` com o executável do ambiente e `node scripts/fenasoja-ai/offline-browser.cjs`.
- Execute `node --import tsx scripts/fenasoja-ai/corpus-test.mts` com `AI_QA_REPORT` apontando para um JSON diferente a cada rodada. A primeira usa as frases de referência. Nas demais, passe o arquivo `observations.json` como argumento. `node scripts/fenasoja-ai/report.mjs texto.json small.json turbo.json piper.json` imprime a tabela sem transcrições.

## Limites e regressão

A suíte do cliente da AI passou em 21 testes e a análise estática dos arquivos novos foi executada separadamente. A base apresentou 4.711 testes aprovados e 80 falhas. Com a mudança, foram 4.732 aprovados e as mesmas 80 falhas nos mesmos 46 arquivos. O [inventário de falhas da base](falhas-base.txt) permite comparar os identificadores ordenados. Typecheck e build passaram.

A verificação de interface cobriu Chromium claro, WebKit escuro a 320 × 625, oito estados com axe por jornada, navegação por teclado, duas abas, movimento reduzido, captura negada, eco, token renovado, logout, perda de rede, resposta de confirmação perdida e recuperação única. A redução da altura para 452 px e a densidade 2× simulam condições de celular. O [teste de zoom nativo de 200%](../../scripts/fenasoja-ai/zoom-browser.cjs) no Chromium reduziu a área útil de 640 × 904 para 320 × 452. Passaram a inspeção da árvore de acessibilidade, o campo visível sem rolagem horizontal, a troca de dia e o descarte pelo teclado. Ficaram de fora testes humanos com leitor de tela, Android físico e Safari em iPhone. A voz regional, as pronúncias locais e a qualidade em ambiente de feira dependem de escuta com pessoas da organização. As métricas não estimam custo nem latência do fornecedor.

O repositório não oferece um feed validado de novidades por perfil e último acesso, nem um limite oficial de reposição da Loja. A assistente sinaliza essas lacunas. As rotas em estruturação oferecem agenda e dados institucionais quando autorizados. As perguntas específicas sem fonte operacional retornam indisponibilidade ou o menu correspondente. Consulte [cobertura por unidade](UNIDADES.md) antes de ampliar os adaptadores.
