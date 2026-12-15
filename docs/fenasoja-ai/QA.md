# Validação da Fenasoja AI por texto

## Cobertura

- A [jornada diária](DAILY.md) abre o cartão, pergunta sobre amanhã, troca de dispositivo e simula o próximo dia antes de abrir o evento correto. O cenário lento espera a autorização sem repetir o consumo.
- O [monitor de navegador](../../scripts/fenasoja-ai/text-browser.cjs) detecta pedidos de microfone, reprodução, síntese local e conexões ao antigo provedor. Os roteiros da recepção e da sessão verificam também a ausência de controles de áudio e comandos de voz. O navegador começa com preferências antigas de áudio gravadas.
- O [teste HTTP da Edge](../../supabase/functions/fenasoja-ai/handler_test.ts) exige rejeição dos comandos de áudio nas versões 1 e 2 antes de qualquer consulta. Respostas v2 não carregam projeções de fala. A v1 conserva apenas campos de compatibilidade inertes.
- As [60 consultas](../../scripts/fenasoja-ai/consultas.json) usam um banco descartável para conferir intenção, pessoas, data, hora, local, recusas e uma única criação confirmada. O [relatório](resultados.csv) contém chaves sintéticas e tempos locais em milissegundos. Para gerá-lo, execute os dois comandos abaixo com o laboratório instalado.

```sh
AI_QA_REPORT=/tmp/consultas.json node --import tsx scripts/fenasoja-ai/corpus-test.mts
node scripts/fenasoja-ai/report.mjs /tmp/consultas.json > docs/fenasoja-ai/resultados.csv
```

## Laboratório

Acesse um checkout de teste com Node 24, npm, Deno 2.9 e PostgreSQL 16. Os comandos abaixo pressupõem a raiz do repositório. O laboratório cria e remove bancos com nomes aleatórios e cria papéis de teste. Use um cluster descartável. A conexão aceita somente loopback na porta 55493 ou o soquete Unix local `/tmp/fena-ai`. Não use uma cópia com dados reais.

```sh
bun install
npm run typecheck
npm run build
npm test -- --maxWorkers=1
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
```

O roteiro `week-inventory.cjs` percorre as três perguntas na mesma sessão e confere a lista com teclado, troca de cartões, dimensões e totais no Chromium e no WebKit. Para testar o filtro com 84 vendidos, inicie o servidor de teste e o roteiro com `AI_QA_VOLUME=1` em ambos os processos. A consulta completa usa o conjunto comercial inteiro. O teste verifica inclusive o último módulo da lista e a exclusão dos registros de outro setor para uma presidência.

O comparativo `measure-browser.cjs 10` usa dois builds `perf-true` e `perf-false` em `AI_QA_RESULTS`, com as flags respectivas, URL Supabase no próprio servidor de loopback e chave de teste sem validade externa. O driver intercepta as chamadas.
