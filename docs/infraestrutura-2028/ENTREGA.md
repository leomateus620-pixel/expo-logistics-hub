# Entrega da Infraestrutura e Segurança do Trabalho

A [PR #328](https://github.com/leomateus620-pixel/expo-logistics-hub/pull/328) parte de `ef5ea952d743760fcb0f23293f96abc0432f7963`. A revisão exercitada é `770907b287bff17da056629379c5806cd2a17549`. As alterações posteriores desta PR documentam a implantação e os testes. A assinatura conjunta de aplicação, dependências, migrações e programas de ensaio consta no [registro de execução](EVIDENCIAS.md).

**Para conferir a operação**, consulte as [rotas e permissões](README.md), os [44 casos de aceite](MATRIZ.md), o [guia de turno](GUIA.md) e a [relação de arquivos](ARQUIVOS.md). A instalação segue o [procedimento Drizzle e o retorno seguro](MIGRACOES.md). O projeto tem [consultas administrativas de conferência](CONFERENCIA.sql) que não alteram registros.

## O que os ensaios comprovaram

Os valores desta seção são exclusivamente do ambiente local. Duas organizações isoladas, identidades controladas, banco PostgreSQL 17.6 e PostgREST 16.8. O [roteiro](ENSAIOS.md) indica quais serviços de origem são controlados. A Infraestrutura efetiva comandos e consultas no banco, inclusive os acessos negados. O acervo de inspeção local contém capturas de celular, computador e TV, os pares do parque em resolução original, amostras dos documentos e os registros de teste. As imagens da rede e o pacote de geometria ficam fora do repositório público.

| Caso | Conferência |
| --- | --- |
| Ligação solicitada no formulário e por telefone | Um pedido, duas origens, uma foto, uma visita impedida e uma concluída. Cinco chamadas concorrentes convergem para a mesma ligação. O banco preserva outra entrada legítima. |
| Despacho e retorno | Um dos dois despachantes assume. A confirmação repetida da liberação do acesso produz uma única reinserção na ordem B, C, A. A falta de material da feira preserva a posição aplicável. |
| Tempo do atendimento | 20 minutos até a primeira chegada, 35 aguardando o expositor, 80 da abertura até a solução. Uma conclusão para o protocolo. O teste de corte separa conclusões do dia e pedidos abertos no dia. |
| Pintura | Previsão de 1.000 m², execução de 730 m² e saldo de 270 m². A ocorrência seguinte mantém a origem e o escopo revisado sem copiar pagamentos ou aceites. |
| Custo e custódia | Os rateios de R$ 600 e R$ 400 correspondem ao mesmo gasto de R$ 1.000. Saldo de R$ 500 antes e de R$ 300 depois do compromisso. De dez itens emprestados, seis aptos, dois em vistoria e dois ainda com o tomador. |
| Energia | 13.500 W declarados. Informação ausente gera subtotal incompleto. Três entradas simultâneas, um equipamento instalado e um livre deixam uma falta. O avariado não cobre o déficit. |
| Isolamento | Consulta após recarga e em sessões separadas, concorrência de despacho, reserva, retirada e emissão. Os resumos externos das bases de teste simples e ampliada permaneceram iguais. |
| Parque | Cinco enquadramentos, três séries de comparação e zero diferenças na repetição completa. A [nota de paridade](MAPA.md#conferência-visual-da-entrega) registra uma divergência anterior de cor. |
| Documentos | Modelos e comprovantes paginados, prévias e arquivos privados. Sem homologação, o texto permanece em minuta ou rascunho. O recebimento da assinatura e o registro do envio exigem eventos próprios. |

## Verificação técnica

| Execução | Resultado |
| --- | --- |
| `npm ci --ignore-scripts` | EUSAGE. O checkout usa `bun.lock` e não contém `package-lock.json`. |
| `bun install --frozen-lockfile` | 905 pacotes em checkout limpo. |
| `npm run typecheck` | Passou com o `tsconfig.json` do portal. Não há `tsconfig.app.json`. |
| `npm test` | Um teste de textura excedeu 5 s na primeira execução concorrente. Na repetição completa com `npm test -- --maxWorkers=3`, 1.401 testes passaram em 174 arquivos, mantendo o limite original. |
| `npm run build -- --manifest` | Passou em checkout limpo, com saída Nitro e carregamento separado do parque. |
| `npm run lint` | O projeto continua com falhas. O total passou de 198.672 para 198.440 erros e manteve 193 avisos. A conferência por linhas alteradas não encontrou novas ocorrências nelas. A execução isolada sobre os 224 arquivos TS, TSX e MJS adicionados passou. |
| Regressões de origem | Os contratos do mapa público passaram em PGlite. A bateria arquivada, executada separadamente com ferramentas de adaptação, repetiu as 12 falhas prévias em 667 testes. Não compõe o resultado da suíte atual. |
| Drizzle | 10 migrações, reversão por transação interrompida, retomada, nova execução sem duplicação, 11 falhas introduzidas de propósito e detectadas. A atualização parcial preservou os dados das 45 tabelas iniciais. |
| Banco, navegação, operação, parque e WebKit | [Execuções, durações, hashes e resultados](EVIDENCIAS.md). Os limites de cada teste constam na matriz. |

## Limites observados

- As 270 combinações de página e tamanho incluem foco, toque, zoom, movimento reduzido e inspeção de acessibilidade por amostra. Leitor virtual e navegadores emulados não substituem aparelhos físicos.
- Os [ensaios de tempo e memória](DESEMPENHO.md) registram medianas e piores amostras. A fila excedeu 2,5 s em uma carga fria. No último comparativo Android com CPU 4× mais lenta, o mapa abriu em 5,633 s de mediana a frio e 4,724 s a quente. As aberturas repetidas não acumularam cenas ativas, mas os dados ainda não comprovam estabilização da memória.
- A base do parque é compartilhada. O desenho, os pontos e os suportes da Infraestrutura conservam a origem e o grau de precisão. As representações de montagem não equivalem a levantamento de campo. A detecção de interferência nunca autoriza obra ou escavação.
- Os [insumos da comissão](README.md) abrangem histórico oficial, inventário, regras de segurança, modelos aprovados e canais. O preparo de mensagem e a abertura do WhatsApp deixam a entrega sem confirmação. Nenhum teste disparou mensagens reais ou assinou documentos oficiais.

## Limite de implantação desta PR

O banco do projeto foi conferido por leitura antes do merge. O registro 62 corresponde à migração 0060. A consulta verificou 129 campos de 21 relações de origem. O próximo passo no ambiente autorizado é confirmar o journal após a sincronização de `main`, instalar a planta em transação privada e verificar acessos. A entrada geral de solicitações deve continuar fechada até liberação da coordenação. A instalação do banco não publica o site.
