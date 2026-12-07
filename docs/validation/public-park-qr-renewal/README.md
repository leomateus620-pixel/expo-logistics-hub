# Parque Completo e histórico da Renovação

## Diagnóstico de produção

| Ponto | Evidência e origem |
| --- | --- |
| Preços na ficha | A ficha de S‑09 em produção mostrava as tabelas de Renovação e Segunda Etapa mesmo com status público Vendido. A projeção antiga incluía os dois estágios na ficha independentemente do estado. Os links dedicados também recebiam ambas as tabelas. |
| Quadra S da Expo Rural | Lista e ficha reproduziram a diferença entre S‑08 e S‑09/S‑10. S‑08 tem venda com assinatura confirmada e marca Supra Sementes autorizada. S‑09 e S‑10 pertencem a outro pedido, com itens pendentes de assinatura. A projeção anterior já sinalizava a indisponibilidade desses lotes como Vendido. A identidade desse pedido continua restrita à Gestão. |
| Maína 05/06 | A busca normalizada por nome de exibição e razão mantida no cadastro de expositores e nos vínculos de venda não encontrou Maína. Os lotes S‑05 e S‑06 da Expo Rural têm vínculo assinado com Mahindra. O número dos lotes, isoladamente, ocorre em mais de uma quadra. A operação ficou para conciliação com uma identificação cadastral confirmada. |
| Industrial K.F. e São José | Na Expo Rural, Q‑R‑23/24/25 e Q‑R‑20/21/22, respectivamente, têm vínculos confirmados em cada grupo. Cada ficha mantém a associação ao grupo autorizado. No 3D a contiguidade é verificada pelo contorno real, e áreas desconectadas recebem âncoras próprias. |
| J‑13 | A venda confirmada de Meller Piscinas está associada ao lote J‑13 de Indústria, Comércio e Serviços. A ficha nova usa a identidade publicada. |
| Cessões | Emater e as áreas de uso da Fenasoja são registradas como cessões. A camada externa desenhava o mesmo tracejado vermelho para as duas. A categoria continua vindo do cadastro, com gramado e um símbolo ajustado à projeção do lote. |
| Zonas e pavilhões | As zonas antes usavam a borda norte do conjunto de lotes. As âncoras agora seguem as ruas Gustavo Bessel, Chile e Interna das Quadras V, U e T. No telhado cabem o nome completo ou o círculo, conforme o tamanho na tela. O cabeçalho identifica os círculos e abre a lista dos pavilhões publicados. |

## Política pública

- Parque Completo consulta somente manifesto, inventário, geometria, ficha e miniaturas do escopo aprovado. Lista e geometria saem sem valores. As referências do lote e da entidade no Parque são opacas. O código comercial continua disponível para identificação na ficha e na Lista.
- A ficha e os endpoints dedicados publicam apenas o total positivo da Segunda Etapa, e o valor por m² quando a regra oficial também o resolve. O lote precisa estar Disponível e fora de cessão ou pacote. Item sem preço confirmado fica sob consulta. Vendidos, cedidos, reservados e demais indisponíveis saem sem objeto de preço. A historicidade administrativa das duas etapas segue nas estruturas internas.
- O cabeçalho da ficha aguarda a revisão para trocar uma oferta anterior. A consulta é refeita sem cache persistente, com revisão periódica e também no retorno à aba ou à conexão. A revisão incorpora os valores autorizados individualmente, inclusive mudanças só no valor por m². O intervalo de atualização com a página aberta é de 15 segundos.
- O nome público vem do vínculo confirmado e da identidade de exibição admitida pelo escopo. Miniaturas seguem a autorização da venda, com o mesmo formato reduzido da ficha. Os rótulos do mapa ficam montados durante a órbita e reservam espaço em ordem estável. A seleção usa a identidade do lote, independentemente da posição do rótulo.
- O QR aponta para `https://mapafenasoja.com/q/<código>`. O Lovable serve a página desse endereço. Ela consulta o estado no PostgreSQL com POST e `no-store`, e navega exclusivamente para `/parque-completo` quando o servidor confirma validade. São 120 dias de relógio do servidor. A emissão inicial é registrada na aplicação da migration com parque ativo. A leitura da Gestão serve o QR atual, e uma emissão após vencimento exige ação explícita. O código anterior conserva o estado de expirado.

## Renovação

O catálogo confirma a etapa `RENOVACAO` e a edição Fenasoja 2028. Os pedidos registrados do projeto começam em 1º de outubro de 2026. Como não há datas de abertura e fechamento específicas da etapa no cadastro, o relatório usa 1º de outubro a 30 de novembro de 2026 como recorte. O limite superior é 1º de dezembro às 00:00 em `America/Sao_Paulo`.

- Vendas são pedidos registrados, com um evento por pedido. Os lotes contam na entrada comprovada no pedido, incluindo adições auditadas. O mesmo lote no mesmo pedido conta uma vez. Os estornos e cancelamentos têm sua data de evento e não apagam o registro histórico da venda.
- Assinatura confirmada usa a conclusão do ciclo original em `commercial_signature_completions`. Vários lotes ou versões do documento continuam sendo uma confirmação. As confirmações posteriores de pedidos do recorte aparecem abaixo da série. Segunda Etapa e registros avulsos sem vínculo de etapa ficam fora da série. Lacunas de comprovação são informadas no painel.
- A RPC exige o acesso comercial já usado pelos relatórios autenticados. A linha do tempo existente conserva sua leitura e sua geometria. O relatório faz uma projeção própria sem carregar a cena histórica.

## Publicação e retorno

1. Depois de verificar os contratos no ambiente local, publicar pelo projeto Fenasoja Log no Lovable. Confirmar que o build corresponde ao commit integrado e que os dois domínios servem o bundle novo. O cliente aceita a projeção anterior durante a janela de publicação e já limita o que a ficha mostra.
2. Executar a saída de `node scripts/public-park/migration-envelope.mjs --apply` pelo conector Lovable. O envelope registra SQL e SHA-256 no mesmo lote transacional em `supabase_migrations.schema_migrations`. A versão sem `--apply` só valida em transação revertida.
3. Conferir os dois domínios, o Parque anônimo, os links dedicados, a Lista, interiores e a rota de QR com parque ativo. Na Gestão, ler o QR existente e o painel de histórico. A verificação de QR expirado usa fixture.
4. Manter a projeção SQL restritiva em um rollback de interface. Restaurar a experiência anterior só com um cliente que aceite a ausência de preço. Em emergência, pausar a publicação do Parque pelo controle existente em `app_private.park_publication`. Para retirar o painel, revogar a execução de `commercial_renewal_history` e retirar o botão. Preservar o histórico dos QR emitidos.

## Verificação local

- Contratos de preço, opacidade de referências, mudança de revisão, escopos aprovados e expiração rodam no PostgreSQL descartável com `scripts/public-map-sold-companies-db-qa.mjs`.
- O recorte, dias vazios, venda agrupada, mudança de mês, assinatura posterior, estorno e falta de comprovação rodam com `scripts/commercial-timeline/renewal-db-qa.cjs`.
- A disputa de renovação usa oito conexões simultâneas no PostgreSQL local com `scripts/public-park/qr-concurrency.cjs`. O roteiro usa `PG_TEST_BIN` e `pg` instalados no ambiente de teste.

### Evidências de navegador

O Chrome usou a mesma geometria de teste e estados comerciais sintéticos na base e na candidata. Foram seis poses por perfil, três níveis de zoom em vista aérea e inclinada. A prévia de R‑11 foi aberta com o mouse sobre o próprio lote. A matriz registra uma abertura fria por perfil, em máquina local, sem extrapolação para produção.

| Perfil | Até interação antes / depois | Rede antes / depois | p95 dos intervalos de quadro no gesto |
| --- | --- | --- | --- |
| Desktop 1440 × 900 | 3,40 s / 4,50 s | 1,861 MB / 1,862 MB | 16,7 ms / 16,7 ms |
| Tela 390 × 844 com toque emulado | 3,47 s / 3,36 s | 1,861 MB / 1,862 MB | 16,7 ms / 16,8 ms |

[Vista inclinada antes](antes.jpg) · [Vista inclinada depois](depois.jpg) · [Prévia de R‑11](previa-r11.jpg) · [Poses e medições](metricas.json)

## QR Code de longa duração (07/12/2026)

A migration `20261207153000_public_park_qr_long_lived` emite um código válido durante todo o dia 15/05/2028 (Brasília) para material impresso. O prazo fixo de 120 dias vale apenas para emissões feitas após o vencimento do código atual. Cada código responde pelo próprio prazo: o emitido em 01/12/2026 segue ativo até 31/03/2027. A página `/q/<código>` aceita maiúsculas e repete a consulta em falha de conexão antes de avisar indisponibilidade. `Baixar PNG` entrega 2048 px com correção de erro Q.
