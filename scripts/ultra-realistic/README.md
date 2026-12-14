# Gerar a paisagem de Santa Rosa

O checkout já traz um pacote [publicado](../../public/maps/ultra-realistic) e o [ponteiro com hash SHA-256](../../src/features/commercial-map/ultra-realistic/package.generated.ts). Os scripts abaixo são para reproduzir ou substituir esse conjunto, fora da abertura da aplicação. O build do Vite e os testes do produto funcionam sem Python e sem acesso aos provedores.

## Reproduzir

Use Node com as dependências do lockfile do projeto e Python 3.12. A coleta aceita retomada por arquivo. Reserve espaço fora do repositório para os recortes, metadados e saídas. O DuckDB precisa da extensão oficial `httpfs` e os servidores de COG e TIFF precisam responder a HTTP Range. Não há credencial de banco, sessão de produção, token de mapa ou chave de provedor nos comandos.

Execute na raiz, com uma pasta nova para cada edição de fonte.

```sh
set -eu
P=scripts/ultra-realistic
R=$(mktemp -d)
echo "$R"
mkdir -p "$R/raw" "$R/relatorio"
python3.12 -m venv "$R/venv"
. "$R/venv/bin/activate"
python -m pip install -r "$P/requirements.txt"
node node_modules/tsx/dist/cli.mjs "$P/reference.ts" "$R/raw"
node node_modules/tsx/dist/cli.mjs scripts/commercial-map-performance/review-inventory.ts "$R/inventario.json"
python "$P/acquire.py" "$R/raw"
python "$P/materials.py" "$R/raw"
python "$P/validation_sources.py" "$R/raw"
python "$P/bake.py" "$R/raw" "$R/pacote" "$R/relatorio"
python "$P/publish.py" "$R/pacote"
```

O último comando verifica todos os tamanhos, nomes e SHA-256, recusa sobras e compara o resultado com o que está distribuído. O ensaio de 14/12/2026 com os recortes guardados e a seleção de colunas refeita reproduziu os 53 arquivos da versão 6 e os 15 relatórios derivados. O SHA-256 do manifesto foi `a779d9f9bfc74a4f5f7c244ad2c62a1661f40830c63add614c53a57fa01d66a4`. Isso testa a transformação local. O conteúdo publicado nas URLs, as versões de codec, a disponibilidade do catálogo histórico e a ordem dos registros de um WFS externo podem mudar.

## Conferência fora do produto

```sh
D="$R/relatorio"
python "$P/urban_check.py" "$R/raw" "$D/alturas.json"
python "$P/checkpoints.py" "$R/raw" "$R/inventario.json" "$D"
python "$P/audit.py" "$R/raw" "$R/inventario.json" "$R"/pacote/manifest.*.json "$D"
python "$P/settlement.py" "$R/raw" "$R"/pacote/manifest.*.json "$D/ocupacao.json"
python "$P/plots.py" "$R/raw" "$D"
python "$P/catalogue.py" "$R/raw" "$D/fontes.json"
diff -u docs/validation/ultra-realista/fontes.json "$D/fontes.json"
```

Compare os [setores, feições e controles rejeitados](../../docs/validation/ultra-realista/territorio.md). O catálogo identifica as janelas pelo hash da matriz de amostras descompactada, incluindo a banda de presença quando aplicável. Nos vetores o hash cobre pares de ID e geometria em ordem de ID. Os atributos usados no acabamento também entram no hash do produto final. Não publique o diretório `raw`. Para acervos que mudam com frequência, conserve o recorte original em armazenamento autorizado.

## Renovar os dados

1. Revise direitos, datas, classes, produtos de altura, recortes, órbitas, páginas do STAC e [créditos](../../public/maps/ultra-realistic/creditos.html). Os índices das partições pertencem à versão fixada. Não os use às cegas em outra publicação. Consulte os retângulos de todas as partições da nova versão e repita o controle de continuidade.
2. Gere em uma pasta vazia. Verifique a versão do esquema em `bake.py`, `publish.py` e `package.ts`. O comando de conferência sinaliza se o novo conjunto difere do checkout. Revise as diferenças e os testes de luz, transição e localização.
3. Para uma substituição intencional, use `python "$P/publish.py" "$R/pacote" --apply`. O comando atualiza os arquivos da cópia de trabalho, os links dos créditos e o ponteiro. Remove apenas arquivos da versão local anterior que conferem com o hash original. Atualize também os relatórios e o inventário de fontes desta edição.
4. Rode `node node_modules/vitest/vitest.mjs run src/test/commercialMapUltraRealistic.test.ts`. No servidor estático publique primeiro os conteúdos identificados por hash e mantenha o conjunto anterior durante a vida das páginas abertas. Evite que a SPA responda com HTML em um caminho de pacote inexistente. Sirva `.bin` como `application/octet-stream`. O gzip faz parte do arquivo, por isso o cabeçalho `Content-Encoding` não pode descomprimir o payload uma vez a mais.
5. Para reverter, restaure o ponteiro, os créditos e o conteúdo da versão anterior juntos. Para ocultar a entrada no build use `VITE_MAP_ULTRA_REALISTIC=false`.

O teste de `settlement.py` lê os centros diretamente dos blocos compactados e intercepta no município as áreas urbanizadas e os bairros do IBGE. Requer o arquivo `cobertura.json` criado para o mesmo manifesto. Reprova o recorte se um polígono urbano ficar sem nenhum centro e sem um controle da planta.

## Registro de blocos v6

A compressão Gzip com Zopfli roda fora do produto, com sete iterações. A descompressão segue o formato nativo `gzip`. O arquivo [colheita.svg](colheita.svg) é uma interpretação original da temática agrícola para a faixa do centro administrativo. `resvg-py` rasteriza os vetores e `bake.py` adapta o acabamento em WebP. A arte ilustra a superfície documentada no projeto. Não é reprodução do mural, logomarca ou fotografia.


- `geo.py` trabalha em dupla precisão. A ordem de intercâmbio é longitude, latitude. A escala do mundo é aplicada na raiz do desenho. Em cada bloco a GPU recebe vértices relativos ao centro.
- `terrain.py` enumera nível, linha e coluna, em ordem crescente. O bloco tem `(divisions[i]+1)²` vértices. Duas faixas de bytes contêm os deltas horizontais de Y assinado em 1/32 m. Seguem as duas componentes quantizadas da normal. A mesma triangulação sustenta os volumes, a costura e os cortes.
- `sectors` registra nível, linha, coluna, deslocamento em bytes, número de edifícios, grupos de copas, quatro contagens por tipo de altura, vértices de infraestrutura e vértices de rede elétrica. `urban.py` agrupa os registros de 20 e 12 bytes por coluna de bytes antes de comprimir. No primeiro nível `blocks.py` acrescenta as faces reais dos polígonos, separadas por parede e cobertura, com vértices xyz e dois atributos de material. `infrastructure.py` encerra cada setor.
- `horizon.py` coloca os pontos das localidades e das margens. `riparian.py` prepara as copas e recortes para a luneta. A referência de leitura é o [decodificador do produto](../../src/features/commercial-map/ultra-realistic/decode.ts).
- Cada uma das 40 páginas de refinamento nos níveis 0 a 2 indica nível, linha e coluna e mede 512 × 512 px. O canal alfa reserva o valor 128 fora da via. O sinal do deslocamento distingue solo solto de pavimento. A distância interna à borda em metros é `abs(alfa - 128) / 15 - 4` no intervalo de −4 a +4. `audit.py` compara os bytes das 48 junções e uma amostra com o cálculo vetorial do GEOS. `bake.py` mantém margens de textura. `register.py` adiciona luminância pancromática só onde o registro e o recorte permitem. `materials.py` grava cor e dados físicos em atlas distintos. `samples.json` documenta os ciclos de repetição em metros e os arquivos CC0.
