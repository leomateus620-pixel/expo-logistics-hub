import { money, reasons } from "../domain";
import { distribution, type Report, type Slice } from "./model";

type Hint = {
  topic: string;
  reason: string;
  action: string;
  owner: string;
  target: Slice;
};
const countLabel = (n: number, singular: string, plural = singular + "s") =>
  n.toLocaleString("pt-BR") + " " + (n === 1 ? singular : plural);

export function recommendations(v: Report): Hint[] {
  const {
    portfolio: w,
    power,
    finance,
    stock,
    prevention,
    office,
    procurement,
  } = v;
  const steps: Hint[] = [];
  if (v.distribution.some((r) => r.priority === 2 && r.pending))
    steps.push({
      topic: "Prioridade urgente",
      reason:
        countLabel(
          distribution(v.distribution, (x) => x.priority === 2).pending,
          "pedido",
        ) + " em aberto",
      action: "Rever a ordem de despacho.",
      owner: "Central",
      target: { section: "pending", priority: 2 },
    });
  if (w.critical)
    steps.push({
      topic: "Obras críticas",
      reason:
        countLabel(w.critical, "frente") + " com impacto, bloqueio ou atraso",
      action: "Conferir as providências por responsável.",
      owner: "Coordenação de obras",
      target: { section: "portfolio", subset: "critical" },
    });
  if (prevention?.expired)
    steps.push({
      topic: "Segurança",
      reason: countLabel(
        prevention.expired,
        "requisito vencido",
        "requisitos vencidos",
      ),
      action: "Revisar a vigência antes da mobilização.",
      owner: "Segurança do Trabalho",
      target: { section: "prevention", subset: "expired" },
    });
  if (stock?.pending)
    steps.push({
      topic: "Materiais",
      reason: countLabel(stock.pending, "variante") + " em falta",
      action: "Conferir pedidos em aberto e saldos livres.",
      owner: "Almoxarifado",
      target: { section: "stock", subset: "short" },
    });
  if (procurement?.late)
    steps.push({
      topic: "Entregas",
      reason: countLabel(procurement.late, "pedido") + " em atraso",
      action: "Conferir prazo de entrega com os fornecedores.",
      owner: "Compras",
      target: { section: "procurement", subset: "late" },
    });
  if (power?.shortage)
    steps.push({
      topic: "Medidores",
      reason:
        countLabel(power.shortage, "medidor", "medidores") +
        " em falta no pico de uso",
      action: "Conferir compatibilidade e reserva dos aparelhos.",
      owner: "Equipe de energia",
      target: { section: "meters", subset: "shortage" },
    });
  if (v.queue)
    steps.push({
      topic: "Espera na fila",
      reason: countLabel(v.queue, "pedido") + " aguardando despacho",
      action: "Comparar o pico da fila com os turnos.",
      owner: "Central",
      target: { section: "queue" },
    });
  if (v.reasons && Object.keys(v.reasons).length) {
    const [cause, n] = Object.entries(v.reasons).sort(
      (a, b) => b[1] - a[1],
    )[0] as [keyof typeof reasons, number];
    steps.push({
      topic: reasons[cause],
      reason: countLabel(n, "visita impedida", "visitas impedidas"),
      action: "Confirmar a correção antes de retornar.",
      owner: "Central",
      target: { section: "reasons", cause },
    });
  }
  if (finance?.free != null && finance.free < 0)
    steps.push({
      topic: "Orçamento",
      reason: money(finance.free) + " após compromissos",
      action: "Revisar a cobertura dos compromissos.",
      owner: "Custos",
      target: { section: "finance", subset: "committed" },
    });
  if (power?.undeclared)
    steps.push({
      topic: "Declarações",
      reason:
        countLabel(power.undeclared, "ponto") + " sem declaração completa",
      action: "Conferir a ocupação e solicitar a declaração.",
      owner: "Equipe de energia",
      target: { section: "power", subset: "undeclared" },
    });
  if (prevention?.pending)
    steps.push({
      topic: "Requisitos",
      reason: countLabel(
        prevention.pending,
        "requisito pendente",
        "requisitos pendentes",
      ),
      action: "Conferir cada prestador e a matriz vigente.",
      owner: "Segurança do Trabalho",
      target: { section: "prevention", subset: "pending" },
    });
  if (office?.overdue)
    steps.push({
      topic: "Ofícios",
      reason: countLabel(office.overdue, "ofício") + " em atraso",
      action: "Verificar o retorno com o órgão.",
      owner: "Secretaria",
      target: { section: "office", subset: "overdue" },
    });
  if (w.collection)
    steps.push({
      topic: "Recolhimento",
      reason: countLabel(w.collection, "obra") + " em conferência ou coleta",
      action: "Definir o destino dos itens em campo.",
      owner: "Almoxarifado",
      target: { section: "portfolio", subset: "collection" },
    });
  if (v.pending > v.queue)
    steps.push({
      topic: "Atendimento",
      reason:
        countLabel(v.pending, "pedido pendente", "pedidos pendentes") +
        " no total",
      action: "Conferir a equipe e os impedimentos de cada pedido.",
      owner: "Central",
      target: { section: "pending" },
    });
  return steps;
}
