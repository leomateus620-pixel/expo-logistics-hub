# Como verificar a operação

Os [44 casos](MATRIZ.md) usam dados de ensaio. A preparação cria os contratos de leitura das demais áreas com a mesma estrutura consumida pela Infraestrutura, carrega a geometria sem compradores e executa as migrações da comissão em PostgreSQL. O navegador usa PostgREST local para o contexto, as leituras, os comandos e as ações públicas. As sessões de autenticação do portal e as respostas externas à comissão são controladas pelo [servidor de ensaio](../../scripts/infraestrutura/browser-db.mjs). Isso não testa o OAuth do Google, a entrega de notificações ou o WhatsApp de produção.

## Ambiente descartável

Trabalhe em checkout isolado. Use Node 24, Bun, PostgreSQL 17.6, PostgREST e Google Chrome. O projeto é instalado com o `bun.lock`. Mantenha as ferramentas exclusivas de automação fora do pacote da aplicação. Siga o [procedimento D06](MIGRACOES.md#ensaio-d06-local) até iniciar o PostgreSQL no socket privado. Não configure um banco remoto.

```sh
bun install --frozen-lockfile
export T="$ROOT_INFRA_TEST"
export INFRA_TEST_PORT=4562
export INFRA_EVIDENCE="$T/ensaio"
export POSTGREST_BIN="$(command -v postgrest)"
mkdir -p "$T/ferramentas" "$INFRA_EVIDENCE"
npm install --prefix "$T/ferramentas" playwright@1.66.1 pngjs@7 jsqr@1 axe-core@4 sharp @guidepup/virtual-screen-reader@0.33.0
export NODE_PATH="$T/ferramentas/node_modules"
"$T/ferramentas/node_modules/.bin/playwright" install webkit
bun scripts/commercial-map-performance/review-inventory.ts "$T/inventory.json"
node scripts/infraestrutura/registered-inventory.mjs "$T/inventory.json" "$T/registered.json"
# PDF aponta para o arquivo original autorizado, mantido fora do checkout.
export INFRA_PRIVATE_PLAN="$T/private-input"
python3.12 -m venv "$T/extractor"
"$T/extractor/bin/python" -m pip install -r scripts/infraestrutura/atlas/requirements.txt
"$T/extractor/bin/python" scripts/infraestrutura/atlas/prepare.py "$PDF" "$INFRA_PRIVATE_PLAN"
node scripts/infraestrutura/acceptance.mjs banco
```

Em um segundo terminal na raiz, inicie `bun run dev --host 127.0.0.1 --port 4562 --strictPort`. Para medir desempenho use o [build otimizado](DESEMPENHO.md). Se o PostgREST instalado no macOS precisar de bibliotecas fora do sistema, indique o diretório de libpq em `PQ_LIB`.

## Percursos

Execute a partir da raiz no primeiro terminal, sem editar código durante os ensaios. Cada série cria sua pasta. O processo retorna falha se qualquer caso terminar com código diferente de zero. Os arquivos `resultados.json` contêm os nomes dos scripts, tempos, códigos e hashes das migrações da Infraestrutura. Uma repetição parcial grava `selecao.json`.

```sh
node scripts/infraestrutura/acceptance.mjs operacao
node scripts/infraestrutura/acceptance.mjs navegacao
node scripts/infraestrutura/acceptance.mjs parque
node scripts/infraestrutura/acceptance.mjs webkit
```

- O cenário do caminhão está em `operacao/journey`. A persistência, o acesso individual, a concorrência e a medição de tempos têm provas complementares em `banco/service`, `banco/times` e `operacao/experience-flows`.
- A preparação da pintura está em `operacao/painting`. Compare os totais com `banco/works`, as entradas de estoque com `banco/stock-flow` e a retirada com `operacao/stock-pickup-browser`.
- Para rever a interface, abra as imagens de `navegacao/menus`. Os arquivos com prefixo `m-` são os celulares. A série exercita a busca, o seletor de edição e os controles de Agenda. Em `navegacao/experience-reader`, o [leitor virtual Guidepup](https://github.com/guidepup/virtual-screen-reader) percorre o menu, os filtros e as equipes no DOM do navegador. A biblioteca é carregada somente no teste. Os testes WebKit e as dimensões de celular são emulações. A verificação automatizada de acessibilidade não substitui uma leitura orientada por usuário.
- Em `parque/parity/Comparar.html` alterne os cinco enquadramentos. Leia o [procedimento de paridade e registro da planta](MAPA.md). A comparação trata a base renderizada separadamente da sobreposição operacional.
- Para repetir somente um fluxo use, por exemplo, `node scripts/infraestrutura/acceptance.mjs operacao journey painting`. O ensaio abre bases novas. Perfis de UI não dependem das bases criadas por outra série.

Não versionar diretórios de banco, dados de terceiros, sessões, links privados ou registros brutos do navegador. Guardar somente as evidências de homologação revisadas. Ao terminar, interrompa os processos locais e use `pg_ctl -D "$T/data" -m fast -w stop` para parar apenas o cluster criado neste procedimento.

### Referência anterior do Comercial

Para a comparação de três cenas, inicie o Vite de um checkout limpo da revisão de origem em uma porta local separada. O endereço de operação continua na porta 4562. Use o mesmo arquivo de inventário nos dois projetos. O próprio ensaio fornece uma sessão e uma ocupação de teste, sem chamadas externas de venda.

```sh
git worktree add --detach "$T/parity-origin" ef5ea952d743760fcb0f23293f96abc0432f7963
cd "$T/parity-origin"
bun install --frozen-lockfile
git status --short
bun run dev --host 127.0.0.1 --port 4727 --strictPort
```

No terminal do checkout da Infraestrutura, execute a série com a referência adicional. Para rodar apenas a comparação, acrescente `parity compare-map` ao comando.

```sh
INFRA_REFERENCE_PORT=4727 INFRA_REFERENCE_COMMIT="$(git -C "$T/parity-origin" rev-parse HEAD)" \
  node scripts/infraestrutura/acceptance.mjs parque
```

Em `parque/parity/Comparar.html`, selecione a comparação, o enquadramento e o modo de leitura. A imagem da Gestão com placas é capturada antes de ocultá-las. A comparação usa os três canais de cor de cada pixel. A origem tem a mesma maquete da Infraestrutura com intervenções desligadas. O teste também compara a Gestão das duas revisões sem as placas e depois com elas. As três verificações exigem zero diferenças. Sem as variáveis de referência, só se compara a base das duas rotas do checkout corrente.

### Redes e equipes de campo

Com o banco isolado, o pacote A0 privado e o servidor local preparados, execute os percursos específicos.

```sh
node scripts/infraestrutura/acceptance.mjs banco field-roster
node scripts/infraestrutura/acceptance.mjs operacao field-roster-browser network-sheets
node scripts/infraestrutura/acceptance.mjs parque map-network-highlights map-atlas-recovery
```

O último percurso começa com as migrações aplicadas e a planta ausente. Ele instala o pacote privado enquanto o mapa está aberto e confere a recuperação da mesma cena. No ambiente liberado, o bloco de projeção dos cards em [CONFERENCIA.sql](CONFERENCIA.sql) informa a revisão, os pontos, os traçados hidráulicos e os contornos efetivamente retornados em cada folha.

### Identificar os arquivos testados

Cada resultado completo traz a assinatura das migrações da Infraestrutura no journal, do pacote da planta e da listagem Git dos diretórios executados. A confirmação da árvore exige que os arquivos monitorados estejam limpos antes e depois da série. A assinatura é independente do histórico de commits, da pasta local e de edições na documentação. Para recalcular em um checkout limpo, use `git ls-tree HEAD -- src drizzle/migrations scripts/infraestrutura package.json bun.lock | shasum -a 256`.

## Retomada do mapa e das redes

Com o ambiente local acima, rode `node scripts/infraestrutura/acceptance.mjs operacao network-sheet-cache` e `node scripts/infraestrutura/acceptance.mjs parque map-isolation`. O primeiro abre o Portal, observa o primeiro quadro oculto e as três plantas e repete a navegação a partir do painel. Inclui a abertura de uma demanda, uma revisão elétrica externa, troca da base e revogação de acesso. O segundo confere identidade do canvas, câmera, controles e pausa de quadros, inclusive entre módulos. Os testes `retention.test.tsx` e `networkSheetQuery.test.ts` usam relógio simulado para verificar os 30 minutos e a liberação após inatividade.
