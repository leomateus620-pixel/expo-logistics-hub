import { useId, useRef, useState } from 'react';
import * as Dialog from '@radix-ui/react-dialog';
import { FileText, Loader2, Upload, X } from 'lucide-react';
import { validateContractFile } from '../../utils/contracts';
import { attachOrderContract, describeSalesError, type SaleContract } from './salesOrdersService';
import { uploadLotContract } from '../../services/commercialMapService';
import type { CommercialUnit } from '../../types';
import type { SalesSelectionEntry } from '../../sales/salesTypes';
import { PixContractPayment, type PixContractTerms } from './PixContractPayment';
import './attach-order-contract.css';

export function AttachOrderContractDialog({ orgId, orderId, items, contract, pixTerms, onClose, onAttached }: {
  orgId: string;
  orderId: string;
  items: { lotId: string; saleId?: string | null; label: string; commercialUnit?: CommercialUnit; includedPoints?: SalesSelectionEntry['includedPoints'] }[];
  contract: SaleContract | null;
  pixTerms?: PixContractTerms | null;
  onClose: () => void;
  onAttached: () => Promise<void>;
}) {
  const fixedPackage = items.length === 1 && items[0].commercialUnit === 'FIXED_PACKAGE';
  const coveredSpaces = items.flatMap(({ lotId, label, includedPoints }) => [{ id: lotId, label }, ...(includedPoints ?? [])]);
  const initial = contract ? contract.lotIds.filter((id) => items.some((i) => i.lotId === id)) : items.map((i) => i.lotId);
  const [scope, setScope] = useState<'all' | 'selected' | 'lot'>(contract?.scope === 'LOT' ? 'lot' : contract && initial.length !== items.length ? 'selected' : 'all');
  const foodItems = items.filter((item) => item.commercialUnit === 'FOOD_POINT' && item.saleId);
  const [pointId, setPointId] = useState(contract?.scope === 'LOT' ? initial[0] : foodItems[0]?.lotId);
  const [selected, setSelected] = useState<Set<string>>(new Set(initial));
  const [files, setFiles] = useState<File[]>([]);
  const [sent, setSent] = useState<File[]>([]);
  const file = files[0];
  const allowMultiple = !contract && !fixedPackage && scope !== 'lot';
  const [number, setNumber] = useState(contract?.contractNumber ?? '');
  const [phase, setPhase] = useState<'idle' | 'upload' | 'register' | 'refresh'>('idle');
  const [error, setError] = useState<string | null>(null);
  const busy = phase !== 'idle';
  const submitting = useRef(false);
  const fileInput = useRef<HTMLInputElement>(null);
  const previousFocus = useRef<HTMLElement | null>(typeof document !== 'undefined' && document.activeElement instanceof HTMLElement ? document.activeElement : null);
  const scopeName = useId();
  const point = foodItems.find((item) => item.lotId === pointId);
  const lotIds = fixedPackage || scope === 'all' ? items.map((i) => i.lotId)
    : scope === 'lot' ? (point ? [point.lotId] : []) : items.filter((i) => selected.has(i.lotId)).map((i) => i.lotId);
  const coverageCount = fixedPackage ? coveredSpaces.length : lotIds.length;
  const currentVersion = contract?.versions.find((version) => version.version === contract.activeVersion);
  const phaseLabel = phase === 'upload' ? 'Enviando arquivo…' : phase === 'register' ? 'Registrando vínculo…' : 'Atualizando venda…';
  const fileSize = file ? new Intl.NumberFormat('pt-BR', { maximumFractionDigits: 1 }).format(file.size / (file.size < 1048576 ? 1024 : 1048576)) : '';
  const fileType = file?.name.toLowerCase().endsWith('.pdf') ? 'PDF' : file?.name.toLowerCase().endsWith('.docx') ? 'DOCX' : 'Arquivo';
  const fileError = (selectedFile: File) => validateContractFile(selectedFile)
    ?? (fixedPackage && !selectedFile.name.toLowerCase().endsWith('.pdf') ? 'Envie o PDF assinado da locação do parque.' : null);

  const submit = async () => {
    if (submitting.current) return;
    if (!file) { setError('Selecione o arquivo do contrato.'); return; }
    const invalid = files.map(fileError).find(Boolean);
    if (invalid) { setError(invalid); return; }
    if (lotIds.length === 0) { setError('Selecione ao menos um espaço.'); return; }
    submitting.current = true; setError(null); setPhase('upload');
    try {
      for (const next of files) {
        try {
          if (!fixedPackage && scope === 'lot') {
            await uploadLotContract({ orgId, lotId: lotIds[0], file: next, contractNumber: number,
              expectedSaleId: point?.saleId ?? undefined,
              document: contract ? { ...contract, saleId: point?.saleId ?? null, orderId, isCurrent: true } : undefined,
              onProgress: setPhase,
            });
          } else {
            await attachOrderContract({ orgId, orderId, lotIds, file: next, contractNumber: number, contractId: contract?.contractId ?? null,
              onProgress: (p) => { if (p !== 'done') setPhase(p); } });
          }
          setSent(previous => [...previous, next]);
          setFiles(previous => previous.filter(candidate => candidate !== next));
        } catch (failure) {
          setError(next.name + ' · ' + describeSalesError(failure));
          void Promise.resolve(onAttached()).catch(() => undefined);
          return;
        }
      }
      // Vínculo já persistido: fecha na hora e atualiza as listas em segundo plano.
      onClose();
      void Promise.resolve(onAttached()).catch(() => undefined);
    } catch (e) {
      setError(describeSalesError(e));
    } finally { submitting.current = false; setPhase('idle'); }
  };

  return <Dialog.Root open onOpenChange={(open) => { if (!open && !busy) onClose(); }}>
    <Dialog.Portal>
      <Dialog.Overlay className="cso-attach-overlay" />
      <div className="cso-attach-viewport">
        <Dialog.Content className="cso-attach-dialog"
          // Portal events still bubble through React to the dashboard's own focus loop.
          onKeyDown={(event) => event.stopPropagation()}
          onOpenAutoFocus={(event) => { event.preventDefault(); fileInput.current?.focus(); }}
          onCloseAutoFocus={(event) => { event.preventDefault(); previousFocus.current?.focus(); }}
          onEscapeKeyDown={(event) => { if (busy) event.preventDefault(); }}
          onPointerDownOutside={(event) => { if (busy) event.preventDefault(); }}>
          <header className="cso-attach-header">
            <div>
              <span className="cso-attach-eyebrow">Documento da venda</span>
              <Dialog.Title className="cso-attach-title">{contract ? 'Nova versão do contrato' : 'Anexar contrato'}</Dialog.Title>
              <Dialog.Description className="cso-attach-description">{fixedPackage ? 'Um único arquivo para o parque e os pontos incluídos.' : 'Cada arquivo será um anexo independente nos espaços escolhidos.'}</Dialog.Description>
            </div>
            <Dialog.Close asChild><button className="cso-attach-close" type="button" aria-label="Fechar anexação de contrato" disabled={busy}><X aria-hidden="true" /></button></Dialog.Close>
          </header>
          <form className="cso-attach-form" onSubmit={(event) => { event.preventDefault(); void submit(); }}>
            <div className="cso-attach-body">
              {contract && <div className="cso-attach-version">
                <span>Versão atual <strong>{contract.activeVersion}</strong></span>
                {currentVersion && <span className="cso-attach-current-file">{currentVersion.originalName}</span>}
                <p>O novo arquivo será registrado como uma nova versão. As anteriores continuam no histórico.</p>
              </div>}
              <section className="cso-attach-section" aria-labelledby={`${scopeName}-file-title`}>
                <h3 id={`${scopeName}-file-title`}><span aria-hidden="true">01</span> Arquivo e identificação</h3>
                {pixTerms && <PixContractPayment terms={pixTerms} allowCopy />}
                <label className={`cso-attach-file${file ? ' has-file' : ''}${busy ? ' is-disabled' : ''}`}>
                  {file ? <FileText aria-hidden="true" /> : <Upload aria-hidden="true" />}
                  <span className="cso-attach-file-copy">
                    <strong>{files.length > 1 ? `${files.length} arquivos selecionados` : file ? file.name : 'Selecionar arquivo do contrato'}</strong>
                    <span>{file ? `${fileType} · ${fileSize} ${file.size < 1048576 ? 'KB' : 'MB'}` : fixedPackage ? 'PDF · Até 15 MB' : 'PDF ou DOCX · Até 15 MB'}</span>
                    {file && <span className="cso-attach-file-change">Trocar arquivo</span>}
                  </span>
                  <input ref={fileInput} type="file" multiple={allowMultiple} aria-label={file ? `Trocar arquivo: ${file.name}` : 'Selecionar arquivo do contrato'} disabled={busy}
                    accept={fixedPackage ? 'application/pdf,.pdf' : 'application/pdf,.pdf,.docx,application/vnd.openxmlformats-officedocument.wordprocessingml.document'}
                    onChange={(event) => { const next = Array.from(event.target.files ?? []); setFiles(next); setError(next.map(fileError).find(Boolean) || null); event.target.value = ''; }} />
                </label>
                {(files.length > 1 || sent.length > 0) && <ul aria-live="polite">{sent.map((f, i) => <li key={'sent' + i}>{f.name} · Anexado</li>)}
                  {files.map((f, i) => <li key={i}>{f.name} · A enviar</li>)}</ul>}
                <label className="cso-attach-field"><span>Número do contrato <span className="cso-attach-optional">Opcional</span></span>
                  <input value={number} disabled={busy} onChange={(event) => setNumber(event.target.value)} placeholder="Informe a referência do documento" /></label>
              </section>
              <fieldset className="cso-attach-section" disabled={busy}>
                <legend><span aria-hidden="true">02</span> Abrangência do documento</legend>
                {!fixedPackage && contract?.scope !== 'LOT' && <div className="cso-attach-scope-options">
                  <label className={scope === 'all' ? 'is-selected' : ''}>
                    <input name={scopeName} type="radio" checked={scope === 'all'} onChange={() => setScope('all')} />
                    <span><strong>Toda a venda</strong><small>{items.length} {items.length === 1 ? 'espaço da venda' : 'espaços da venda'}</small></span>
                  </label>
                  <label className={scope === 'selected' ? 'is-selected' : ''}>
                    <input name={scopeName} type="radio" checked={scope === 'selected'} onChange={() => setScope('selected')} />
                    <span><strong>Escolher espaços</strong><small>Definir a abrangência</small></span>
                  </label>
                  {!contract && foodItems.length > 0 && <label className={scope === 'lot' ? 'is-selected' : ''}>
                    <input name={scopeName} type="radio" checked={scope === 'lot'} disabled={files.length > 1} onChange={() => setScope('lot')} />
                    <span><strong>Um ponto</strong><small>Contrato do ponto de alimentação</small></span>
                  </label>}
                </div>}
                {fixedPackage ? <ul className="cso-attach-covered-spaces">
                  {coveredSpaces.map(({ id, label }) => <li key={id}>{label}</li>)}
                </ul> : scope === 'lot' ? <label className="cso-attach-field"><span>Ponto de alimentação</span>
                  <select value={pointId ?? ''} disabled={contract?.scope === 'LOT' || busy} onChange={(event) => setPointId(event.target.value)}>
                    {foodItems.map((item) => <option key={item.lotId} value={item.lotId}>{item.label}</option>)}
                  </select></label> : <>
                <div className="cso-attach-coverage-heading">
                  <span>{scope === 'all' ? 'Espaços abrangidos' : 'Selecione os espaços abrangidos'}</span>
                  <strong>{lotIds.length} de {items.length}</strong>
                </div>
                {scope === 'selected' ? <ul className="cso-attach-check-list">{items.map((item) => <li key={item.lotId}><label className={selected.has(item.lotId) ? 'is-selected' : ''}>
                  <input type="checkbox" checked={selected.has(item.lotId)} onChange={(event) => setSelected((prev) => {
                    const next = new Set(prev); if (event.target.checked) next.add(item.lotId); else next.delete(item.lotId); return next;
                  })} /><span>{item.label}</span></label></li>)}</ul> :
                  <ul className="cso-attach-covered-spaces">{items.map((item) => <li key={item.lotId}>{item.label}</li>)}</ul>}
                </>}
              </fieldset>
              <p className="cso-attach-note">Anexar o documento não confirma assinatura nem pagamento.</p>
            </div>
            <footer className="cso-attach-footer">
              {busy && <p className="cso-attach-state" role="status" aria-live="polite"><Loader2 aria-hidden="true" />{phaseLabel}</p>}
              {error && <p className="cso-attach-state is-error" role="alert">{error}</p>}
              <p>{coverageCount > 0 ? <><strong>{coverageCount} {coverageCount === 1 ? 'espaço' : 'espaços'}</strong><span> no mesmo documento</span></> : 'Selecione ao menos um espaço'}</p>
              <div className="cso-attach-actions">
                <button type="button" className="cso-attach-cancel" disabled={busy} onClick={onClose}>Cancelar</button>
                <button type="submit" className="cso-attach-submit" disabled={busy || !file || lotIds.length === 0}>
                  {busy ? <><Loader2 aria-hidden="true" />Enviando…</> : contract ? 'Enviar nova versão' : 'Anexar contrato'}
                </button>
              </div>
            </footer>
          </form>
        </Dialog.Content>
      </div>
    </Dialog.Portal>
  </Dialog.Root>;
}
