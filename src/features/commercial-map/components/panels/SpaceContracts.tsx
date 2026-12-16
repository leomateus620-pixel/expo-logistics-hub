import { useState } from "react";
import { ChevronDown, FileLock2, FileText, History } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useLotContractHistory } from "../../hooks/useCommercialMap";
import type { LotContractHistoryDocument } from "../../services/commercialMapService";
import type { CommercialLot } from "../../types";
import { LotContractFileButton } from "../commercial/LotContractFileButton";
import { LotWorkflowDialog } from "../commercial/LotWorkflowDialog";

type UploadTarget = {
  saleId: string;
  orderId: string | null;
  document?: LotContractHistoryDocument;
};

export function SpaceContracts({
  lot,
  location,
  pavilion,
}: {
  lot: CommercialLot;
  location: string;
  pavilion?: boolean;
}) {
  const query = useLotContractHistory(lot.id);
  const [target, setTarget] = useState<UploadTarget | null>(null);
  const data = query.data;
  const style = pavilion
    ? "commercial-pavilion-module-contracts"
    : "commercial-map-contract-action";
  if (query.isLoading)
    return (
      <div className={style} role="status">
        Carregando contratos…
      </div>
    );
  if (query.isError)
    return (
      <div className={style} role="alert">
        <p>Não foi possível consultar os contratos.</p>
        <Button
          size="sm"
          variant="outline"
          onClick={() => void query.refetch()}
        >
          Tentar novamente
        </Button>
      </div>
    );
  if (!data?.documentsAccessible) return null;
  const current = data.contracts.filter((doc) => doc.isCurrent);
  const individual = current.find((doc) => doc.scope === "LOT");
  const past = data.contracts.flatMap((doc) =>
    doc.versions
      .filter((v) => !doc.isCurrent || v.version !== doc.activeVersion)
      .map((version) => ({ doc, version })),
  );
  const canUpload = lot.status === "SOLD" && data.canUpload && data.saleId;
  if (!current.length && !past.length && !canUpload) return null;
  return (
    <section className={style} aria-label="Contratos do espaço">
      {(current.length > 0 || canUpload) && (
        <div className={style + "__heading"}>
          <FileLock2 aria-hidden="true" />
          <strong>Contrato da venda atual</strong>
        </div>
      )}
      {current.map((doc) => {
        const version = doc.versions.find(
          (v) => v.version === doc.activeVersion,
        );
        return (
          version && (
            <LotContractFileButton
              className="space-contract-file"
              version={version}
              key={version.id}
            >
              <FileText aria-hidden="true" size={16} />
              <span>
                {version.originalName}
                <small>
                  {doc.scope === "LOT" ? "Individual" : "Compartilhado"} ·
                  Versão {version.version}
                </small>
              </span>
            </LotContractFileButton>
          )
        );
      })}
      {canUpload && (
        <Button
          size="sm"
          variant="outline"
          onClick={() =>
            setTarget({
              saleId: canUpload,
              orderId: data.orderId,
              document: individual,
            })
          }
        >
          <FileLock2 size={16} />
          {individual ? "Substituir contrato" : "Anexar contrato individual"}
        </Button>
      )}
      {past.length > 0 && (
        <details className="space-contract-history">
          <summary>
            <History size={16} aria-hidden="true" />
            Histórico de contratos ({past.length})
            <ChevronDown size={16} aria-hidden="true" />
          </summary>
          {past.map(({ doc, version }) => (
            <LotContractFileButton
              className="space-contract-file"
              key={version.id}
              version={version}
            >
              <FileText size={16} aria-hidden="true" />
              <span>
                {version.originalName}
                <small>
                  {doc.isCurrent ? "Versão anterior" : "Arquivado"} · Versão{" "}
                  {version.version}
                  {doc.orderId &&
                    " · PV-" + doc.orderId.slice(0, 8).toUpperCase()}
                  {" · " +
                    new Date(version.uploadedAt).toLocaleDateString(
                      "pt-BR",
                    )}{" "}
                  · Somente leitura
                </small>
              </span>
            </LotContractFileButton>
          ))}
        </details>
      )}
      {target &&
        target.saleId === canUpload &&
        target.orderId === data.orderId && (
          <LotWorkflowDialog
            lot={lot}
            workflow="contract"
            locationLabel={location}
            contractTarget={{ ...target, structureName: location }}
            onClose={() => setTarget(null)}
          />
        )}
    </section>
  );
}
