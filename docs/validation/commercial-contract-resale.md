# Revenda de espaços após cancelamento

A 0053 do Drizzle reconcilia contratos individuais de lotes disponíveis. O vínculo explícito com uma venda tem precedência. Para contratos antigos sem vínculo, a função contract_sale_at_upload exige uma única venda no momento do anexo. O item precisa estar cancelado e a venda revertida. Qualquer outra venda em vigor impede a correção. O status do lote, as parcelas, os arquivos, as versões e os vínculos compartilhados são preservados.

## Ensaio

Execute `PGLITE_MODULE=/caminho/para/@electric-sql/pglite/dist/index.js node scripts/commercial-contract-resale-qa.mjs` com PGlite 0.3.14. O ensaio usa tabelas reduzidas, permissões e Storage simulados, o gatilho original de cancelamento e as funções reais da 0053. Execute também `npm test -- src/features/commercial-map/sales/resale.test.tsx`, a suíte completa, typecheck e build.

## Aplicação

Aplicar pelo migrador do Lovable uma vez após a 0052. Conferir o hash SHA-256 do arquivo no journal do banco. Antes da aplicação, guardar as definições de register_lot_contract_version (nove argumentos), retire_food_point_contracts e get_lot_contract_history com pg_get_functiondef. Comparar os identificadores de contratos e as versões antes e depois. O registro em map_activity_logs contém a venda de origem, a versão, o valor anterior de sale_id e a marca da migração.

```sql
SELECT count(*) AS arquivados,
       count(*) FILTER (WHERE NOT c.is_active AND s.status='REVERTED') AS confirmados
FROM public.map_activity_logs a
JOIN public.lot_contracts c ON c.id=(a.after_state->>'contract_id')::uuid
JOIN public.lot_sales s ON s.id=c.sale_id AND s.lot_id=c.lot_id
WHERE a.after_state->>'migration'='0053_commercial_contract_resale';

SELECT p.pavilion,p.lot_num,e.status,e.is_sellable,e.ineligible_reason
FROM public.commercial_lot_pricing_2028 p
JOIN public.commercial_sale_eligibility e USING(lot_id)
WHERE p.pavilion='P1' AND p.lot_num BETWEEN 48 AND 51;
```

## Reversão

Antes do commit, qualquer falha reverte a transação. Após a publicação, reverter a interface e usar uma nova migração compensatória com as três definições anteriores, removendo a função auxiliar só após retirar suas dependências. Preservar os arquivamentos corretos. Para reparar uma classificação comprovadamente incorreta, travar lote e contrato e conferir o registro de auditoria da 0053, a versão e a venda. Só restaurar os valores de before_state se não houve revenda, nova versão, outro vínculo ativo ou outra alteração posterior. Registrar a compensação no histórico. Nunca excluir arquivos, logs ou entradas do journal.
