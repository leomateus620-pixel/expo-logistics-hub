#!/usr/bin/env node
/**
 * Internal offline batch builder & reconciler for Fenasoja 2028 · Origem dos expositores.
 *
 * Security & data governance:
 * - Runs 100% locally / internally; NEVER sends buyer lists or fair associations to external APIs.
 * - Accepts Receita Federal Dados Abertos CNPJ extracts (CSV) and optional reconciliation CSV.
 * - Preserves leading zeros, validates CNPJ mod-11 check digits, and maps RFB 4-digit municipal
 *   codes to 7-digit IBGE codes strictly through the validated equivalence table.
 * - Strips street address, phone, email, partner data, CPF, and contract values.
 * - Generates an idempotent SQL batch (one atomic DO block, run with a privileged database
 *   session) that stages records and calls app_private.promote_cnpj_origin_batch(batch_id).
 *
 * Usage:
 *   node scripts/exhibitor-origins/reconcile-local-origins.mjs \
 *     --input ./private-extract/rfb-estabelecimentos.csv \
 *     --competencia 2026-12 \
 *     --source "Receita Federal · Dados Abertos CNPJ" \
 *     --out ./private-extract/batch-2026-12.sql
 */

import fs from 'node:fs';
import path from 'node:path';

function parseArgs(argv) {
  const args = {};
  for (let i = 2; i < argv.length; i += 1) {
    const key = argv[i];
    if (key.startsWith('--')) {
      args[key.slice(2)] = argv[i + 1] ?? '';
      i += 1;
    }
  }
  return args;
}

export function normalizeAndValidateCnpj(raw) {
  const digits = String(raw ?? '').replace(/\D/g, '');
  if (digits.length !== 14) return null;
  if (/^(\d)\1{13}$/.test(digits)) return null;
  const w1 = [5, 4, 3, 2, 9, 8, 7, 6, 5, 4, 3, 2];
  const w2 = [6, 5, 4, 3, 2, 9, 8, 7, 6, 5, 4, 3, 2];
  let sum = 0;
  for (let i = 0; i < 12; i += 1) sum += Number(digits[i]) * w1[i];
  const d1 = sum % 11 < 2 ? 0 : 11 - (sum % 11);
  if (d1 !== Number(digits[12])) return null;
  sum = 0;
  for (let i = 0; i < 13; i += 1) sum += Number(digits[i]) * w2[i];
  const d2 = sum % 11 < 2 ? 0 : 11 - (sum % 11);
  if (d2 !== Number(digits[13])) return null;
  return digits;
}

function sqlLiteral(value) {
  if (value === null || value === undefined || value === '') return 'NULL';
  return `'${String(value).replace(/'/g, "''")}'`;
}

function parseCsvLine(line, delimiter) {
  const out = [];
  let cur = '';
  let inQuotes = false;
  for (let i = 0; i < line.length; i += 1) {
    const ch = line[i];
    if (ch === '"') {
      if (inQuotes && line[i + 1] === '"') {
        cur += '"';
        i += 1;
      } else {
        inQuotes = !inQuotes;
      }
    } else if (ch === delimiter && !inQuotes) {
      out.push(cur.trim());
      cur = '';
    } else {
      cur += ch;
    }
  }
  out.push(cur.trim());
  return out;
}

function main() {
  const args = parseArgs(process.argv);
  if (!args.input || !args.competencia) {
    console.error(
      'Uso: node scripts/exhibitor-origins/reconcile-local-origins.mjs --input <csv> --competencia <YYYY-MM> [--source <label>] [--out <sql>]',
    );
    process.exit(1);
  }

  const rawText = fs.readFileSync(path.resolve(args.input), 'utf8');
  const lines = rawText.split(/\r?\n/).filter((l) => l.trim().length > 0);
  if (lines.length < 2) {
    console.error('Arquivo CSV sem registros.');
    process.exit(1);
  }

  const delimiter = lines[0].includes(';') ? ';' : ',';
  const headers = parseCsvLine(lines[0], delimiter).map((h) => h.toLowerCase());
  const idx = (names) => headers.findIndex((h) => names.includes(h));

  const cnpjIdx = idx(['cnpj', 'cnpj_completo', 'cnpj_14']);
  const legalIdx = idx(['razao_social', 'legal_name', 'nome_empresarial']);
  const tradeIdx = idx(['nome_fantasia', 'trade_name', 'fantasia']);
  const rfbCodeIdx = idx(['codigo_municipio_rfb', 'rfb_municipality_code', 'cod_municipio_tom']);
  const ibgeIdx = idx(['codigo_ibge', 'ibge_code', 'cod_ibge']);
  const ufIdx = idx(['uf', 'estado']);
  const statusIdx = idx(['situacao_cadastral', 'registration_status']);

  if (cnpjIdx < 0) {
    console.error('Coluna CNPJ obrigatória não encontrada no CSV.');
    process.exit(1);
  }

  const dedup = new Map();
  let invalidCount = 0;

  for (let i = 1; i < lines.length; i += 1) {
    const cols = parseCsvLine(lines[i], delimiter);
    const cnpj = normalizeAndValidateCnpj(cols[cnpjIdx]);
    if (!cnpj) {
      invalidCount += 1;
      continue;
    }

    const rfbCode = rfbCodeIdx >= 0 ? String(cols[rfbCodeIdx] ?? '').replace(/\D/g, '').padStart(4, '0').slice(-4) : null;
    const ibgeCode = ibgeIdx >= 0 ? String(cols[ibgeIdx] ?? '').replace(/\D/g, '') : null;
    const uf = ufIdx >= 0 ? String(cols[ufIdx] ?? '').trim().toUpperCase().slice(0, 2) : null;
    const legalName = legalIdx >= 0 ? String(cols[legalIdx] ?? '').trim() || null : null;
    const tradeName = tradeIdx >= 0 ? String(cols[tradeIdx] ?? '').trim() || null : null;
    const regStatus = statusIdx >= 0 ? String(cols[statusIdx] ?? '').trim() || null : null;

    dedup.set(cnpj, {
      cnpj,
      rfbCode: rfbCode && rfbCode !== '0000' ? rfbCode : null,
      ibgeCode: ibgeCode && /^\d{7}$/.test(ibgeCode) ? ibgeCode : null,
      uf: uf && /^[A-Z]{2}$/.test(uf) ? uf : null,
      legalName,
      tradeName,
      regStatus,
    });
  }

  const rows = Array.from(dedup.values());
  const sourceLabel = args.source || 'Receita Federal · Dados Abertos CNPJ';
  const batchKey = `rfb-${args.competencia}-${new Date().toISOString().slice(0, 10)}`;

  if (rows.length === 0) {
    console.error('Nenhum CNPJ válido no CSV; lote não gerado.');
    process.exit(1);
  }

  // Column names and resolution states follow 20261218100000_exhibitor_origins.sql.
  // The DO block is atomic on its own, so the output carries no BEGIN/COMMIT.
  const text = (value) => `${sqlLiteral(value)}::text`;
  const values = rows
    .map((r) => `    (${[r.cnpj, r.legalName, r.tradeName, r.rfbCode, r.ibgeCode, r.uf, r.regStatus].map(text).join(', ')})`)
    .join(',\n');

  const sqlLines = [
    '-- Generated offline by reconcile-local-origins.mjs (NO street address, phone, email, CPF or values)',
    'DO $$',
    'DECLARE',
    '  v_batch_id uuid;',
    'BEGIN',
    '  INSERT INTO public.cnpj_registry_batches (batch_key, source_name, competencia, status, validation_report)',
    `  VALUES (${sqlLiteral(batchKey)}, ${sqlLiteral(sourceLabel)}, ${sqlLiteral(args.competencia)}, 'STAGING', ${sqlLiteral(JSON.stringify({ offlineValidCnpjs: rows.length, offlineDiscardedRows: invalidCount }))}::jsonb)`,
    "  ON CONFLICT (batch_key) DO UPDATE SET processed_at = now(), status = 'STAGING'",
    '  RETURNING id INTO v_batch_id;',
    '',
    '  DELETE FROM public.cnpj_establishment_origins WHERE batch_id = v_batch_id;',
    '',
    '  -- A municipality counts only when its IBGE code exists in geo_municipalities and the UF agrees.',
    '  INSERT INTO public.cnpj_establishment_origins',
    '    (batch_id, cnpj, razao_social, nome_fantasia, rfb_municipality_code, ibge_code, uf, cadastral_status, resolution_status, divergence_reason)',
    '  SELECT v_batch_id, r.cnpj, r.razao_social, r.nome_fantasia, r.rfb_code, g.ibge_code,',
    '    CASE WHEN g.ibge_code IS NOT NULL AND (r.uf IS NULL OR r.uf = g.uf) THEN g.uf ELSE r.uf END,',
    '    r.cadastral_status,',
    "    CASE WHEN g.ibge_code IS NOT NULL AND (r.uf IS NULL OR r.uf = g.uf) THEN 'CONFIRMED'",
    "         WHEN g.ibge_code IS NOT NULL THEN 'RFB_MAPPING_DIVERGENCE'",
    "         WHEN r.ibge_code IS NULL AND r.rfb_code IS NULL THEN 'MISSING_ADDRESS'",
    "         ELSE 'PENDING_CONFIRMATION' END,",
    "    CASE WHEN g.ibge_code IS NOT NULL AND r.uf IS NOT NULL AND r.uf <> g.uf THEN 'UF_MISMATCH'",
    "         WHEN g.ibge_code IS NULL AND r.ibge_code IS NOT NULL THEN 'IBGE_CODE_NOT_IN_GEO_MUNICIPALITIES'",
    "         WHEN g.ibge_code IS NULL AND r.rfb_code IS NOT NULL THEN 'RFB_CODE_WITHOUT_VALIDATED_IBGE_EQUIVALENCE'",
    '         ELSE NULL END',
    '  FROM (VALUES',
    values,
    '  ) AS r(cnpj, razao_social, nome_fantasia, rfb_code, ibge_code, uf, cadastral_status)',
    '  LEFT JOIN public.geo_rfb_ibge_municipality_map mp ON mp.rfb_code = r.rfb_code',
    '  LEFT JOIN public.geo_municipalities g ON g.ibge_code = coalesce(r.ibge_code, mp.ibge_code::text);',
    '',
    '  PERFORM app_private.promote_cnpj_origin_batch(v_batch_id);',
    'END $$;',
  ];

  const outSql = sqlLines.join('\n');
  if (args.out) {
    fs.writeFileSync(path.resolve(args.out), outSql, 'utf8');
    console.log(`Batch SQL gravado em ${args.out} (${rows.length} CNPJs válidos, ${invalidCount} inválidos ignorados).`);
  } else {
    process.stdout.write(outSql);
  }
}

if (import.meta.url === `file://${process.argv[1]}`) {
  main();
}
