# Carga da origem dos expositores a partir da planilha enviada

## O que a planilha traz (já conferido)

- 216 CNPJs, um por linha, todos com município e UF; 80 municípios distintos em RS, SC, PR e SP.
- Os 216 CNPJs da planilha são exatamente os 216 CNPJs das vendas concluídas no sistema hoje (nenhum sobrando de um lado ou do outro).
- Os totais do resumo batem com a conferência feita na etapa anterior: 244 pedidos concluídos, 223 com CNPJ, 21 com CPF, 942 lotes com CNPJ, 1 divergência de cadastro do expositor.
- Fonte declarada: Receita Federal, Dados Abertos do CNPJ, referência Dez/2026, arquivo consultado em 13/12/2026.
- Dos 80 municípios, 32 já estão cadastrados no sistema e 48 ainda não.

## Etapas

1. **Completar os municípios que faltam (48)**
   - Buscar o código oficial de cada um no serviço de localidades do IBGE, casando por nome e UF (homônimos de UFs diferentes não se misturam).
   - Coordenadas da sede a partir da lista pública de municípios brasileiros derivada do IBGE, registrando essa origem no próprio cadastro.
   - Se algum nome não casar com certeza, ele não é inventado: o CNPJ fica como "município a confirmar" e aparece no relato.

2. **Montar e promover o lote de CNPJs**
   - Um único lote, competência 2026-12, identificado como vindo da planilha de 18/12/2026.
   - Gravar somente CNPJ, município e UF. Rua, número, complemento, bairro e CEP da planilha não entram no sistema.
   - Nome da empresa não é gravado a partir da planilha (ela traz o nome usado na Gestão, não a razão social da Receita); a tela continua mostrando o nome do próprio pedido.
   - Promoção pela validação já existente (CNPJ válido, UF coerente com o município); se a validação falhar, nada é ativado.
   - A planilha não é copiada para o projeto nem enviada a nenhum serviço externo.

3. **Rotas rodoviárias**
   - Acionar a sincronização para os 79 municípios fora de Santa Rosa, usando o Google Routes (chave já configurada). São enviados apenas as coordenadas das sedes e o destino fixo do Parque, nunca CNPJs.
   - A sincronização exige uma conta com gestão de vendas conectada na pré-visualização. Hoje a pré-visualização está na tela de login; se não houver sessão no momento da execução, as rotas ficam pendentes e as linhas geográficas continuam funcionando.

4. **Conferência final**
   - Comparar o resumo da tela com a planilha: 73 CNPJs em Santa Rosa, 143 fora, 80 municípios, contagem por município (CNPJs, pedidos e lotes) linha a linha.
   - Repetir os testes de permissão do detalhe por município agora com dados reais (contratos sem links de venda; vendas com links).
   - Relatar cobertura rodoviária (municípios com rota / 79) e qualquer município sem rota ou sem confirmação, sem exibir CNPJs.

## Observações

- A carga grava no banco único do sistema, então vale imediatamente também no site publicado. Nenhuma venda, pedido, lote ou expositor é alterado.
- A função de rotas hoje só aceita quem gerencia vendas (mais restrita do que o roteiro, que citava também análise comercial). Fica como está.

## Detalhes técnicos

- `geo_municipalities`: inserção dos 48 códigos com `ibge_source_version` indicando a origem das coordenadas; `ON CONFLICT DO NOTHING`.
- Lote: `cnpj_registry_batches` (`batch_key` `rfb-2026-12-planilha-2026-12-18`, `STAGING`) → `cnpj_establishment_origins` (`CONFIRMED` com `ibge_code`/`uf`; `PENDING_CONFIRMATION` quando o município não casar) → `app_private.promote_cnpj_origin_batch`, tudo em um bloco atômico de dados gerado localmente a partir da planilha.
- `geo_rfb_ibge_municipality_map` permanece vazia: a planilha não traz o código municipal da Receita, e o lote já chega com o código IBGE resolvido.
- Rotas: `sync-exhibitor-origins` com `{ "action": "sync_road_routes", "projectId": "0538d132-…" }` e a sessão do usuário da pré-visualização; resultado em `origin_road_routes`.
- Conferência por `get_commercial_exhibitor_origins_summary` em sessão simulada e desfeita, como na etapa anterior.
