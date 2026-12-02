import { useState } from 'react';
import { Copy } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { formatCents, toCents } from '../../sales/salesMoney';

export interface PixContractTerms {
  reference: string;
  gross: number;
  discount: number;
  net: number;
}

export function PixContractPayment({ terms, allowCopy = false }: { terms: PixContractTerms; allowCopy?: boolean }) {
  const [copyFeedback, setCopyFeedback] = useState('');
  const money = (value: number) => formatCents(toCents(value));
  const clause = `Na venda ${terms.reference}, o pagamento à vista via Pix tem desconto de 10% sobre o total de ${money(terms.gross)}, composto pelo valor dos espaços e pelas taxas. O desconto é de ${money(terms.discount)} e o valor líquido a pagar é de ${money(terms.net)}.`;

  const copyClause = async () => {
    try {
      await navigator.clipboard.writeText(clause);
      setCopyFeedback('Observação copiada.');
    } catch {
      setCopyFeedback('Selecione o texto da observação para copiar.');
    }
  };

  return <div className="grid gap-2 rounded-lg border bg-muted/50 p-3 text-sm">
    <strong>Condição de pagamento Pix à vista</strong>
    <p>{clause}</p>
    {allowCopy && <div className="flex flex-wrap items-center gap-2">
      <Button type="button" variant="outline" size="sm" onClick={() => void copyClause()}>
        <Copy className="size-4" aria-hidden="true" />Copiar observação para o contrato
      </Button>
      <span role="status">{copyFeedback}</span>
    </div>}
  </div>;
}
