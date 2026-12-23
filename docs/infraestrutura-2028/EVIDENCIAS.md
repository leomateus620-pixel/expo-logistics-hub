# Registro de execução local

Revisão do código exercitado em `770907b287bff17da056629379c5806cd2a17549`. Resumo das saídas dos conjuntos concluídos e das etapas já executadas descritos em [Ensaios](ENSAIOS.md). A data identifica o início da execução em UTC. Os tempos correspondem ao processo inteiro com preparação, banco, navegador quando aplicável e conferências finais. Para o tempo até a primeira interação, consulte [Desempenho](DESEMPENHO.md).

O banco, os comandos e a persistência da Infraestrutura foram executados localmente. As referências de cadastro, a sessão do portal e os serviços alheios à comissão foram controlados no ensaio. A [matriz](MATRIZ.md) relaciona os casos aos arquivos.

A mesma árvore de aplicação, banco e ensaios foi conferida em todas as execuções listadas neste registro parcial. A repetição de operação e WebKit ainda está em andamento. A matriz de aceite inclui os resultados das rodadas locais anteriores. Assinatura da lista de entradas Git `ab63a1127b6482bfbcf45dba4de5930585fc855780dab7e7bc4b334595998d98`. Assinatura do pacote privado de planta validado antes de cada série `6ae987864c36859bfa2bb6a8d5dd238ea9a03ab8f79e98dc948298817054e3ce`. A prova adicional de continuidade M08 consta no [relatório de desempenho](DESEMPENHO.md).

## banco

2026-12-23T08:13:20.357Z · Node v24.24.0 · 24 programas.

| Programa | Código de saída | Tempo (ms) |
| --- | ---: | ---: |
| [upgrade](../../scripts/infraestrutura/upgrade.mjs) | 0 | 6685 |
| [access-review](../../scripts/infraestrutura/access-review.mjs) | 0 | 2151 |
| [service](../../scripts/infraestrutura/service.mjs) | 0 | 1528 |
| [service-review](../../scripts/infraestrutura/service-review.mjs) | 0 | 1563 |
| [files](../../scripts/infraestrutura/files.mjs) | 0 | 1059 |
| [times](../../scripts/infraestrutura/times.mjs) | 0 | 961 |
| [park](../../scripts/infraestrutura/park.mjs) | 0 | 5994 |
| [map-plan](../../scripts/infraestrutura/map-plan.mjs) | 0 | 4380 |
| [networks](../../scripts/infraestrutura/networks.mjs) | 0 | 4352 |
| [energy](../../scripts/infraestrutura/energy.mjs) | 0 | 2229 |
| [interference](../../scripts/infraestrutura/interference.mjs) | 0 | 1381 |
| [works](../../scripts/infraestrutura/works.mjs) | 0 | 1987 |
| [stock-setup](../../scripts/infraestrutura/stock-setup.mjs) | 0 | 1711 |
| [stock-flow](../../scripts/infraestrutura/stock-flow.mjs) | 0 | 1492 |
| [stock-orders](../../scripts/infraestrutura/stock-orders.mjs) | 0 | 949 |
| [stock-loan](../../scripts/infraestrutura/stock-loan.mjs) | 0 | 919 |
| [stock-reconciliation](../../scripts/infraestrutura/stock-reconciliation.mjs) | 0 | 1111 |
| [stock-volume](../../scripts/infraestrutura/stock-volume.mjs) | 0 | 1386 |
| [documents-safety](../../scripts/infraestrutura/documents-safety.mjs) | 0 | 1524 |
| [documents-permissions](../../scripts/infraestrutura/documents-permissions.mjs) | 0 | 1699 |
| [documents-files](../../scripts/infraestrutura/documents-files.mjs) | 0 | 1623 |
| [documents-letters](../../scripts/infraestrutura/documents-letters.mjs) | 0 | 1399 |
| [history](../../scripts/infraestrutura/history.mjs) | 0 | 1214 |
| [report-lines](../../scripts/infraestrutura/report-lines.mjs) | 0 | 1571 |

## navegacao

2026-12-23T17:00:43.846Z · Node v24.24.0 · 5 programas.

| Programa | Código de saída | Tempo (ms) |
| --- | ---: | ---: |
| [experience-scope](../../scripts/infraestrutura/experience-scope.mjs) | 0 | 10444 |
| [experience-reader](../../scripts/infraestrutura/experience-reader.mjs) | 0 | 4088 |
| [experience-navigation](../../scripts/infraestrutura/experience-navigation.mjs) | 0 | 90773 |
| [menus](../../scripts/infraestrutura/menus.mjs) | 0 | 61510 |
| [experience-layout](../../scripts/infraestrutura/experience-layout.mjs) | 0 | 88923 |

## operacao

2026-12-23T17:04:59.753Z · Node v24.24.0 · 10 programas.

| Programa | Código de saída | Tempo (ms) |
| --- | ---: | ---: |
| [journey](../../scripts/infraestrutura/journey.mjs) | 0 | 21768 |
| [service-browser](../../scripts/infraestrutura/service-browser.mjs) | 0 | 8010 |
| [experience-flows](../../scripts/infraestrutura/experience-flows.mjs) | 0 | 18131 |
| [painting](../../scripts/infraestrutura/painting.mjs) | 0 | 8853 |
| [experience-fronts](../../scripts/infraestrutura/experience-fronts.mjs) | 0 | 32204 |
| [experience-vendors](../../scripts/infraestrutura/experience-vendors.mjs) | 0 | 25025 |
| [experience-stock](../../scripts/infraestrutura/experience-stock.mjs) | 0 | 18823 |
| [experience-custody](../../scripts/infraestrutura/experience-custody.mjs) | 0 | 18231 |
| [stock-pickup-browser](../../scripts/infraestrutura/stock-pickup-browser.mjs) | 0 | 9137 |
| [declaration](../../scripts/infraestrutura/declaration.mjs) | 0 | 6207 |

## parque

2026-12-23T16:57:49.286Z · Node v24.24.0 · 7 programas.

| Programa | Código de saída | Tempo (ms) |
| --- | ---: | ---: |
| [map-plan](../../scripts/infraestrutura/map-plan.mjs) | 0 | 1608 |
| [map-browser](../../scripts/infraestrutura/map-browser.mjs) | 0 | 19021 |
| [map-works](../../scripts/infraestrutura/map-works.mjs) | 0 | 35302 |
| [map-works-mobile](../../scripts/infraestrutura/map-works.mjs) | 0 | 17031 |
| [map-isolation](../../scripts/infraestrutura/map-isolation.mjs) | 0 | 36660 |
| [parity](../../scripts/infraestrutura/parity.mjs) | 0 | 64792 |
| [compare-map](../../scripts/infraestrutura/compare-map.mjs) | 0 | 31 |

## Persistência e controles

Trechos selecionados da saída da bateria em PostgreSQL 17.6. As mensagens a seguir são as emitidas pelos testes.

### upgrade

```text
PASS external snapshots 22
D06 PASS Drizzle postgres-js checkpoint rollback, retry and no double execution, 10 records, repository journal
D06 PASS private plan import, two simultaneous attempts, one audit, no anonymous or authenticated writes {"ready":true,"imports":1,"objects":1174,"segments":603}
D06 PASS 0070 read only {"tables":113,"scoped_keys":255,"routines":182,"rpc":4}
D06 PASS 11 catalog failures detected, rolled back and checked again
PASS external snapshots 22
D06 PASS clean infra install, full DDL rollback, reinstall and public intake closed
D06 PASS 116 public API dependencies + 17 view-only fields from 19 DDL sources agree with Supabase types
D06 PASS prior session, enum and Gastronomia view installed on private fixture
PASS external snapshots 24
D06 PASS residual data unchanged in all 45 pre-0064 tables through six interrupted migrations and retries
E01 D06 PASS 55 source IDs, shared anchor, cession, sale and conflict verified without contact or financial leaks
D06 PASS private/public access suspended and restored, 111 unchanged tables, two audit events, independent connection
PASS external snapshots 24
```

### access-review

```text
N04 · projeção do parque, funções, vínculos e organizações conferidos
F01 F02 F07 F08 D03 · contatos, recibos, sessões privadas e anexos conferidos
F01 F08 · destinatário da conciliação manual conferido antes e após verificação
F08 · duas conferências simultâneas mantêm um responsável e um acesso válido
F03 F04 F05 F06 F07 F09 · disputa, ordem, duas visitas, correção e mudança de plantão conferidas
N04 F08 · bloqueio e recuperação de sessão e fontes conferidos
F02 F08 · limite por contato preserva os demais solicitantes e o registro pela sala
PASS external snapshots 22
PASS N04 F01 F02 F03 F04 F05 F06 F07 F08 F09 D03
```

### service

```text
N03 N04 PASS membership, aliases, RLS, session, role and collision
F01 F02 PASS retry, two channels, five concurrent calls and separate entry
F03 PASS one winner, one PT409
F04 PASS B,C,A, one reinsertion
F05 F09 PASS internal priority, stale offline write rejected, 2 visits 1 completion
F07 F08 PASS retry, refusal, cancel, revoke, no access by protocol or after loss of grant
PASS external snapshots 22
```

### service-review

```text
F01 F02 F08 PASS distinct contacts, read-only WhatsApp preview, no cross-recipient or stale dispatch, separate entrances and lots
F04 F07 PASS server timestamp in São Paulo, one manual record, no simulated delivery
F07 F08 F09 PASS role-scoped reopening, fresh readiness, old link revoked and recipient change reconciled
PASS external snapshots 22
```

### files

```text
D03 PASS single private object, invalid magic, staged access, visit, public and revoked access
PASS private upload from public form
```

### times

```text
D04 PASS half-open interval, carried queue, one completion, zero in cohort
```

### park

```text
M01 geometry 1634 1521 2026.4 567 ms
PASS external snapshots 22
M02 PASS insert, move, revision, stale rejection, second session
PASS external snapshots 22
M02 PASS reassociation, lineage and archive
```

### map-plan

```text
PASS A0 406 poles, 16 hydrants, 21 irrigation, 4 wells, 9 tanks, CORSAN, 3 symbols. 35 routes, 603 segments. A2 independent.
M06 PASS hydrant_supply 36 of 277 including edge touches
M06 PASS distribution 98 of 277 including edge touches
M05 PASS recorded pole, ground, facade and pending independently, no automatic links
PASS external snapshots 22
```

### networks

```text
M05 PASS recorded pole, ground, facade and pending independently, no automatic links
E06 PASS 350 kWh in main supply, subcircuit kept separate, gap at replacement
PASS external snapshots 22
```

### energy

```text
E01 PASS 55 ids reconciled in full across pages. No financial columns.
E02 PASS 13,500 W, 7,500 W partial, no terms, no automatic approval
E03 PASS observed 10 vs 5, amendment v4, v3 and receipt intact
PASS external snapshots 22
E05 PASS current occupancy rechecked at submit, old link denied, no declaration inherited
E04 PASS 2 points + 3 entries, 1 installed + 1 free + 1 damaged = 1 missing, 1 winner in race, no double count
PASS external snapshots 22
```

### interference

```text
M06 PASS crossing, tangency, edge reversal, interior, hole, MultiPolygon clipping, validated margin and no data
PASS external snapshots 22
M07 PASS revalidation for operator, archived lot, upstream revision, new technical feature and no duplicate notification
```

### works

```text
O02 PASS 40 + 15 = 55, same physical progress in portfolio
O03 PASS 1000 - 730 = 270 in 2030, unchanged source
O04 PASS 1500 / 1000 / 500 / 300, splits 600 / 400, no extra spend
O08 PASS two comparable proposals and conversion without duplicating costs
M02 PASS work and geometry atomic, file by reference
PASS external snapshots 22
```

### stock-setup

```text
PASS independent count approval, no duplicate asset, disabled depot, precision, no synthetic spend
PASS external snapshots 22
```

### stock-flow

```text
O05 PASS 500 ordered, 300 received, 120 applied, 40 reserved, 200 outstanding, 180 physical, 140 free
PASS historical stock, conservative purchase timing, reversible cost allocation, no double spend
O06 PASS transfer of 30 preserved total, only one of two withdrawals of 20 succeeded, peak from opening balance
O01 PASS temporary work without schedule, collection open after completion, fit/damaged/consumed/lost and authorized write-off
PASS intervening movement invalidates count, distinction between incomplete and inventoried depots
PASS explicit carry-over preserves asset identity, isolates other organizations, no duplicate spend next cycle
PASS all positions match signed legs; unique asset custody; movement operation keys audited
PASS external snapshots 22
```

### stock-orders

```text
O04 O08 PASS two deliveries, same key, same document race, receipt split 600 + 400 = 1000
O08 PASS quoted lines, freight and cent rounding, partial supplier return and replacement
PASS duplicate serial rolls back delivery and financial effects
O04 PASS stock basis conserved through 0.33 + 0.34 + 0.33, reversal and reapplication
PASS external snapshots 22
```

### stock-loan

```text
O07 PASS 10 out, 6 free, 2 damaged, 2 retained; correct closure and preserved term, revoked access denied
PASS non-overlapping asset schedules, no double custody, no double subtraction, current approved version enforced
PASS all positions match signed legs; unique asset custody; movement operation keys audited
PASS external snapshots 22
```

### stock-reconciliation

```text
O05 PASS independent orders do not extinguish a work's requisition, net returns and cutoffs agree
O06 PASS future reservation retained on a return to another depot, pickup restored, no double availability
PASS all positions match signed legs; unique asset custody; movement operation keys audited
PASS external snapshots 22
```

### stock-volume

```text
PASS real RPC, rows 2504 pages 6 times_ms [ 34.1, 34.3, 34.4, 35.6, 34.3, 34.2 ]
PASS external snapshots 22
```

### documents-safety

```text
D01 PASS undefined, draft, reviewer revocation, scoped requirement and transaction-level block
D01 PASS restricted public upload, isolated invite, replay, expiry and private gallery/download
D01 PASS single reviewer per submission, replacement chain, expiring, effective replacement and historical expiry
D01 PASS service-scoped findings, responsible person, manual revocation, independent closure
PASS external snapshots 22
```

### documents-permissions

```text
N04 PASS 113 private tables RLS default deny, no ACL leakage, four fixed-path RPCs
N04 D05 PASS isolated organizations, query-only roles, unknown location redaction and TV allowlist
N04 F09 PASS current shift visibility, assignment transfer, technical actions denied to field-only role
PASS external snapshots 22
```

### documents-files

```text
D03 PASS field + stock restricted to assigned ticket, dual parent cannot broaden work or safety access
D03 F09 PASS reassignment rejects stale commands, single persisted visit photo and no public file access
D03 PASS no version fork, current file grant on replay, draft isolated after grant removal, abandoned bytes removed
PASS external snapshots 22
```

### documents-letters

```text
D02 PASS draft, absent numbering scope, absent model, missing/stale signed file, explicit issue and digest
D02 PASS issue, dispatch, answer and closure are distinct; immutable revision after template replacement
D02 PASS one number under concurrent requests, organization-wide series, revoked permissions rechecked before replay
PASS external snapshots 22
```

### history

```text
O09 PASS model, source metadata, per-row errors, exclusive end and preview without writes
O09 PASS concurrent duplicate, same content under another key, immutable source and no prorated estimate
O09 PASS local mappings, 400 detail + 600 aggregate = 1000, stale preview rejected, second parcel and day selection
O09 PASS full replacement, reversal chain, intact file trace and zero operational facts fabricated
O09 PASS 500 mapped rows preview_ms 17.9 separate units, paging, ACL on replay
PASS external snapshots 22
```

### report-lines

```text
D04 F06 PASS half-open intervals, history at cutoff, 2 merged intakes, cohort 0 vs completed 1, 1200/2100/4800 s and role redaction
D04 O04 O08 PASS four cutoffs, 10/4/6/0 m to receive, request sector, dated reversal, net cost and commitments reconciled
D04 D01 D02 O03 PASS portfolio 73%, 270 m² remaining, missing criteria, reviewer scope, letter UTC boundary and no nominative fields
D04 D03 E04 O07 PASS one missing meter, 10/8/2/2 in loan, scope checks per page and revocation
PASS external snapshots 22
```

## Assinaturas dos arquivos executados

| Arquivo | SHA-256 |
| --- | --- |
| `0061_infra_context.sql` | `90546e41af11f1b9793546ef0e9f6c5c96a943ea499e2f54cf16b27a2759f647` |
| `0062_infra_service.sql` | `20f51eab74452a986dfe1719a86bbbb80590b85ce14977ba80ac9cb1f2e64ca1` |
| `0063_infra_works.sql` | `b772b08653aea38a5ecb88efd447a68222e5426462e2b081146896fa81bd2f40` |
| `0064_infra_inventory.sql` | `864a3bf69038f29cbca6bb2e7bbae6381605bbdaa9b5cb24b66b0cf1f665b209` |
| `0065_infra_networks.sql` | `592d72edbf1935f5faf4daf1534e7e3acde8403bd68ba2a24dfe787028d0adc0` |
| `0066_infra_documents.sql` | `1edd9657cd5a5b0f3575bf919218a4234fa8b55e3cf73542ff9ae74a4aa681dc` |
| `0067_infra_park.sql` | `b099ca8e54270e9a45f2b61d8984d09e92129862500ba6b34dc8639d33e42e4e` |
| `0068_infra_reports.sql` | `f1ae77fc943e1c5c576a650a95b712764562c874d14ec9395b0d51e7d7f11503` |
| `0069_infra_gateway.sql` | `46ebcfbfce6e0937a65da20f14639c520e578f2c6893f2523341a327db801fb7` |
| `0070_infra_verify.sql` | `b99ae0985de898075008c5882fbd6e60b3ce903390eed7038af116f527628160` |
