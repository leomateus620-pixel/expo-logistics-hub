import { FENASOJA_2028_COLORS as brand } from "@/lib/fenasoja-brand";
import { formatDurationLabel } from "@/lib/cronograma-weekly-summary";
import { createReportPaper, type Assets } from "./agendaReportPaper";
import { drawReportIcon } from "./agendaReportArtwork";
import type { VisualReport } from "./agendaReportVisual";

const teal = "#006956";
const light = "#F0F4FA";
const months = [
  "Jan",
  "Fev",
  "Mar",
  "Abr",
  "Mai",
  "Jun",
  "Jul",
  "Ago",
  "Set",
  "Out",
  "Nov",
  "Dez",
];
const titles = {
  hour: "Inícios por horário",
  day: "Eventos por dia",
  week: "Eventos por semana",
  month: "Evolução mensal",
  quarter: "Evolução trimestral",
  year: "Evolução anual",
  undated: "Distribuição no período",
};
const numberFormat = new Intl.NumberFormat("pt-BR");
const number = numberFormat.format;
const percentage = new Intl.NumberFormat("pt-BR", {
  style: "percent",
  maximumFractionDigits: 1,
});
function percent(n: number, total: number) {
  const ratio = total ? n / total : 0;
  if (ratio > 0 && ratio < 0.001) return "<0,1%";
  if (ratio < 1 && ratio > 0.999) return ">99,9%";
  return percentage.format(ratio);
}
const quantity = (n: number, singular: string, plural = singular + "s") =>
  number(n) + " " + (n === 1 ? singular : plural);
const duration = (n: number | null) =>
  n === null ? "Sem dados" : formatDurationLabel(n);

export function createVisualReportPdf(
  report: VisualReport,
  assets: Assets,
  issuedAt = new Date(),
) {
  const { count, people, timeline, timed } = report;
  const {
    pdf,
    header,
    margin,
    right,
    content,
    width,
    muted,
    rule,
    white,
    font,
    text,
    ruleAt,
    finish,
  } = createReportPaper("Resumo visual", count, assets, issuedAt);
  const { navy, indigo, gold } = brand;
  const mid = width / 2;
  const span = content / 2 - 13;
  // A single month and a short roster fit below the charts on the first sheet.
  const compact =
    people.identified > 0 &&
    people.monthCount <= 1 &&
    people.distinct <= 3 &&
    (report.dated === count || report.dated === 0);
  const chartBottom = compact ? 376 : 419;
  const rankStart = chartBottom + 27;
  const shiftStart = compact ? 567 : 640;

  // Measured fitting keeps the two-page limit even with historical free text.
  function fit(
    value: string,
    max: number,
    size: number,
    minimum: number,
    bold = true,
    display = false,
  ) {
    const clean = value.replace(/\s+/g, " ").trim();
    const actual = font(size, bold, display).getTextWidth(clean);
    const scaled = Math.min(size, (max * size) / Math.max(1, actual));
    if (scaled >= minimum) return { value: clean, size: scaled };
    font(minimum, bold, display);
    let lo = 0,
      hi = clean.length;
    while (lo < hi) {
      const i = Math.ceil((lo + hi) / 2);
      if (pdf.getTextWidth(clean.slice(0, i) + "…") <= max) lo = i;
      else hi = i - 1;
    }
    return { value: clean.slice(0, lo).trimEnd() + "…", size: minimum };
  }
  function label(
    value: string,
    x: number,
    y: number,
    max: number,
    size = 10.6,
    color: string = navy,
  ) {
    const fitted = fit(value, max, size, 8.5);
    text(fitted.value, x, y, fitted.size, color, true);
  }
  function display(
    value: string,
    x: number,
    y: number,
    max: number,
    size: number,
    color: string = navy,
  ) {
    const fitted = fit(value, max, size, 11, false, true);
    text(fitted.value, x, y, fitted.size, color, false, "left", true);
  }
  function line(x: number, y: number, w: number, h: number, color: string) {
    if (w > 0 && h > 0) pdf.setFillColor(color).rect(x, y, w, h, "F");
  }
  function track(
    x: number,
    y: number,
    w: number,
    fraction: number,
    color: string,
    h = 4,
  ) {
    line(x, y, w, h, "#DFE7F1");
    line(x, y, w * fraction, h, color);
  }
  function section(title: string, x: number, y: number, w = content) {
    display(title.toLocaleUpperCase("pt-BR"), x, y, w, 12.4);
  }

  function pageTitle(
    title: string,
    subtitle: string,
    amount: number,
    unit: string,
  ) {
    header();
    line(0, 65, width, 73, navy);
    line(right - 84, 135, 84 + margin, 3, teal);
    const left = margin + (assets.symbol ? 56 : 0);
    if (assets.symbol)
      pdf.addImage(
        assets.symbol,
        "PNG",
        margin,
        79,
        44,
        44,
        "fenasoja",
        "FAST",
      );
    display(title, left, 100, right - left - 121, 22.8, white);
    text(subtitle, left, 118, 10.7, white, true);
    line(right - 108, 80, 0.7, 42, "#49607D");
    const digits = fit(number(amount), 96, 26, 12, false, true);
    text(
      digits.value,
      right - 49,
      102,
      digits.size,
      gold,
      false,
      "center",
      true,
    );
    text(unit, right - 49, 119, 10.2, white, true, "center");
    const col = content / 3;
    report.summary.forEach(([name, value], i) => {
      const x = margin + i * col;
      drawReportIcon(pdf, name, x, 150);
      text(name.toLocaleUpperCase("pt-BR"), x + 17, 159, 9, muted, true);
      const lines: string[] = font(10.4, true).splitTextToSize(value, col - 10);
      label(lines[0], x, 174, col - 10, 10.4);
      if (lines.length > 1)
        label(lines.slice(1).join(" "), x, 186, col - 10, 10);
    });
  }

  function metrics() {
    const items = [
      [
        duration(report.minutes),
        "Duração total",
        number(timed) + " de " + quantity(count, "evento"),
      ],
      [duration(report.occupied), "Tempo ocupado", "Sem sobreposição"],
      [duration(report.average), "Duração média", "Por evento com duração"],
      [
        report.dated ? number(report.days) : "Sem dados",
        report.days === 1 ? "Dia com eventos" : "Dias com eventos",
        quantity(report.dated, "evento") + " com data",
      ],
    ];
    line(margin, 195, content, 70, light);
    items.forEach(([value, name, note], i) => {
      const w = content / 4,
        x = margin + i * w;
      if (i) line(x, 206, 0.7, 48, rule);
      display(value, x + 10, 220, w - 19, 20);
      line(x + 10, 227, 22, 2.4, gold);
      label(name, x + 10, 244, w - 15, 10.7);
      text(note, x + 10, 256, 8.8, muted);
    });
  }

  function evolution() {
    const { bars, unit, step } = timeline;
    section(
      unit === "year" && step > 1 ? "Evolução por período" : titles[unit],
      margin,
      292,
      267,
    );
    if (report.peak) {
      const peak = report.peak;
      const headline =
        "Pico diário   ·   " +
        quantity(peak.count, "evento") +
        " em " +
        peak.date.split("-").reverse().join("/");
      text(headline, right, 291, 10, teal, true, "right");
    }
    if (!bars.length) {
      line(margin, 307, content, chartBottom - 292, light);
      text(
        "Sem datas de realização informadas",
        mid,
        compact ? 345 : 366,
        13,
        navy,
        true,
        "center",
      );
      text(
        "Os eventos continuam nas contagens de locais, comissões e responsáveis.",
        mid,
        compact ? 364 : 385,
        10,
        muted,
        false,
        "center",
      );
      return;
    }
    const note =
      unit === "hour"
        ? "Horário de início cadastrado em faixas de três horas."
        : unit === "week"
          ? "Semanas de sete dias a partir da data indicada. Cada evento entra no primeiro dia do recorte em que ocorreu."
          : unit === "year" && step > 1
            ? "Intervalos de " +
              step +
              " anos indicados pelo ano inicial. Cada evento conta na primeira data do recorte."
            : "Cada evento conta uma vez, na primeira data em que ocorreu dentro do período.";
    text(note, margin, 307, 9.6, muted);
    histogram(bars, chartBottom, compact ? 42 : 81);
  }

  function histogram(
    bars: VisualReport["timeline"]["bars"],
    floor: number,
    chartHeight: number,
  ) {
    const peak = Math.max(0, ...bars.map((b) => b.count));
    if (!peak) {
      text(
        "Sem horários de início informados",
        mid,
        compact ? 352 : 376,
        12,
        muted,
        true,
        "center",
      );
      return;
    }
    for (let i = 0; i <= 3; i++)
      line(
        margin,
        floor - (i * chartHeight) / 3,
        content,
        i ? 0.5 : 0.8,
        i ? "#DFE6F0" : rule,
      );
    const slot = content / bars.length;
    bars.forEach(({ label: caption, count: n }, i) => {
      const x = margin + (i + 0.5) * slot,
        w = Math.min(49, slot * 0.56),
        h = (chartHeight * n) / peak;
      const highlight = n === peak;
      line(x - w / 2, floor - h, w, h, highlight ? gold : indigo);
      const numberLabel = fit(number(n), slot - 2, 11.8, 8.4);
      text(
        numberLabel.value,
        x,
        floor - h - 5,
        numberLabel.size,
        n ? navy : muted,
        true,
        "center",
      );
      const tick = fit(caption, slot - 1, 10, 8);
      text(tick.value, x, floor + 15, tick.size, muted, true, "center");
    });
  }

  function ranking(
    x: number,
    title: string,
    entries: VisualReport["locations"],
    missing: number,
    color: string,
  ) {
    section(title, x, rankStart + 20, span - 30);
    text(
      number(entries.length),
      x + span,
      rankStart + 20,
      12,
      color,
      true,
      "right",
    );
    const total = entries.length;
    const note =
      (total > 4 ? "4 maiores" : "Todos os vínculos") +
      "   ·   " +
      number(missing) +
      " sem informação";
    text(note, x, rankStart + 34, 9.3, muted);
    if (!total) {
      text("Sem informação na seleção", x, rankStart + 77, 10.5, muted);
      return;
    }
    const step = Math.min(38, (compact ? 100 : 126) / Math.min(total, 4));
    entries.slice(0, 4).forEach((item, i) => {
      const y = rankStart + 54 + i * step;
      const value = number(item.count) + "  ·  " + percent(item.count, count);
      const available = span - font(10, true).getTextWidth(value) - 9;
      label(
        item.label.startsWith("CCPF ·") ? "CCPF · Conselho" : item.label,
        x,
        y,
        available,
        10.6,
      );
      text(value, x + span, y, 10, navy, true, "right");
      track(x, y + 5, span, item.count / count, color, 4.5);
    });
  }

  function shifts() {
    section("Distribuição por turno", margin, shiftStart);
    text(
      "Horário de início cadastrado",
      right,
      shiftStart,
      9.3,
      muted,
      false,
      "right",
    );
    const titles = ["Madrugada", "Manhã", "Tarde", "Noite", "Sem hora"];
    const colors = ["#526B9C", indigo, gold, navy, "#CDD7E6"];
    const groups = report.shifts
      .map((n, i) => ({ n, i }))
      .filter((g) => g.n > 0);
    let x = margin;
    for (const { n, i } of groups) {
      const w = (content * n) / count;
      line(x, shiftStart + 12, w, 22, colors[i]);
      const value = percent(n, count);
      if (w >= font(10.4, true).getTextWidth(value) + 11)
        text(
          value,
          x + w / 2,
          shiftStart + 27,
          10.4,
          i === 2 || i === 4 ? navy : white,
          true,
          "center",
        );
      x += w;
    }
    groups.forEach(({ n, i }, index) => {
      const w = content / groups.length,
        x = margin + w * index;
      line(x, shiftStart + 46, 6, 6, colors[i]);
      text(titles[i], x + 10, shiftStart + 52, 10.2, navy, true);
      label(
        number(n) + "  ·  " + percent(n, count),
        x + 10,
        shiftStart + 66,
        w - 12,
        9.8,
        muted,
      );
    });
  }

  function overview() {
    pageTitle(
      "RESUMO VISUAL",
      "Eventos realizados",
      count,
      count === 1 ? "evento" : "eventos",
    );
    metrics();
    evolution();
    ruleAt(rankStart);
    ranking(
      margin,
      "Eventos por comissão",
      report.commissions,
      report.noCommission,
      indigo,
    );
    ranking(
      mid + 13,
      "Eventos por local",
      report.locations,
      report.noLocation,
      teal,
    );
    line(mid, rankStart + 10, 0.7, shiftStart - rankStart - 41, rule);
    ruleAt(shiftStart - 21);
    shifts();
    if (compact) compactPeople();
    line(margin, 722, content, 64, light);
    line(margin, 722, 3, 64, teal);
    const message =
      quantity(report.joint, "evento") +
      " com mais de uma comissão   ·   " +
      number(count - report.dated) +
      " sem data   ·   " +
      number(count - timed) +
      " sem duração";
    label(message, margin + 10, 739, content - 20, 10.4);
    text(
      "O percentual de cada comissão usa o total selecionado. Um evento pode estar ligado a várias comissões.",
      margin + 10,
      753,
      9.4,
      muted,
    );
    text(
      report.multiDay
        ? "Em eventos de vários dias, a duração inclui as noites. O tempo ocupado conta cada minuto do recorte uma vez."
        : "A duração soma os intervalos válidos dentro do filtro. O tempo ocupado conta cada minuto uma vez.",
      margin + 10,
      766,
      9.4,
      muted,
    );
    text(
      people.identified
        ? "Os turnos começam à meia-noite, às 6h, às 12h e às 18h. As faixas seguem o horário de início cadastrado."
        : "Sem responsáveis identificados no cadastro para este recorte. Consulte os nomes disponíveis no PDF detalhado.",
      margin + 10,
      779,
      9.4,
      muted,
    );
  }

  type Person = VisualReport["people"]["top"][number];
  function avatar(person: Person, x: number, y: number, r: number) {
    const parts = person.name.split(/\s+/);
    const initials = (
      parts[0][0] + (parts.length > 1 ? parts.at(-1)![0] : "")
    ).toLocaleUpperCase("pt-BR");
    const palette = [indigo, teal, navy, "#354B78"];
    const color =
      palette[
        Array.from(person.name).reduce((sum, c) => sum + c.charCodeAt(0), 0) %
          palette.length
      ];
    pdf.setFillColor(color).circle(x, y, r, "F");
    const size = Math.min(9.7, r * 0.98);
    text(initials, x, y + size * 0.33, size, white, true, "center");
  }
  function compactPeople() {
    ruleAt(641);
    section("Responsáveis e corresponsáveis", margin, 655);
    text(
      "Vínculos em " +
        number(people.identified) +
        " de " +
        quantity(count, "evento"),
      right,
      655,
      9.6,
      teal,
      true,
      "right",
    );
    const step = 59 / people.top.length;
    people.top.forEach((person, i) => {
      const y = 659 + (i + 0.5) * step;
      avatar(person, margin + 11, y, Math.min(12, step * 0.44));
      label(person.name, margin + 29, y + 3.5, 180, 10.8);
      label(
        number(person.primary) +
          " principal  ·  " +
          number(person.count - person.primary) +
          " corresp.",
        margin + 215,
        y + 3.5,
        125,
        9.8,
        muted,
      );
      text(
        quantity(person.count, "evento"),
        right - 105,
        y + 3.5,
        10,
        navy,
        true,
        "right",
      );
      track(right - 96, y - 2, 47, person.count / count, teal);
      text(
        percent(person.count, count),
        right,
        y + 3.5,
        10.5,
        teal,
        true,
        "right",
      );
    });
  }

  function peoplePage() {
    pdf.addPage();
    pageTitle(
      "RESPONSÁVEIS",
      "Responsáveis e corresponsáveis",
      people.distinct,
      people.distinct === 1 ? "pessoa" : "pessoas",
    );
    section("Participação no período", margin, 205);
    text(
      "Vínculos identificados em " +
        number(people.identified) +
        " de " +
        quantity(count, "evento"),
      right,
      205,
      10,
      teal,
      true,
      "right",
    );
    const dense = people.months.length > 12;
    const rowHeight = dense ? 27 : 34;
    const top = 219;
    line(margin, top, content, 21, navy);
    const columns = [
      margin + 10,
      margin + 237,
      margin + 311,
      margin + 369,
      right - 9,
    ];
    ["Pessoa", "Principal", "Corresp.", "Eventos", "Participação"].forEach(
      (s, i) =>
        text(s, columns[i], top + 14.2, 9.5, white, true, i ? "right" : "left"),
    );
    people.top.forEach((person, i) => {
      const y = top + 21 + i * rowHeight;
      const center = y + rowHeight / 2;
      if (i % 2 === 0) line(margin, y, content, rowHeight, light);
      avatar(person, margin + 18, center, dense ? 10.7 : 12);
      label(person.name, margin + 37, center + 3.6, 151, 11);
      [person.primary, person.count - person.primary, person.count].forEach(
        (n, j) =>
          text(
            number(n),
            columns[j + 1],
            center + 3.6,
            10.6,
            j === 2 ? navy : muted,
            j === 2,
            "right",
          ),
      );
      track(right - 135, center - 2, 73, person.count / count, teal, 4);
      text(
        percent(person.count, count),
        right - 9,
        center + 3.6,
        11,
        teal,
        true,
        "right",
      );
    });
    const afterTop = top + 21 + rowHeight * people.top.length;
    text(
      (people.distinct > people.top.length
        ? "As " + people.top.length + " maiores participações. "
        : "") +
        "Cada pessoa conta uma vez por evento, inclusive nos subeventos.",
      margin,
      afterTop + 13,
      9.3,
      muted,
    );
    const sectionY = afterTop + (dense ? 32 : 41);
    section("Destaques por mês", margin, sectionY);
    text(
      people.monthCount > 36
        ? "Últimos 36 meses com eventos"
        : "Percentual sobre os eventos do mês",
      right,
      sectionY,
      9.7,
      muted,
      false,
      "right",
    );
    const columnsCount = dense ? 2 : 1;
    const n = Math.ceil(people.months.length / columnsCount);
    const w = dense ? (content - 12) / 2 : content;
    const first = sectionY + 10;
    const step = Math.min(41, (755 - first - 20) / Math.max(1, n));
    if (!n)
      text(
        "Sem datas de realização para a comparação mensal.",
        margin,
        first + 22,
        11,
        muted,
      );
    for (let column = 0; column < columnsCount && n; column++) {
      const x = margin + column * (w + 12);
      line(x, first, w, 19, light);
      const nameX = x + (dense ? 44 : 81);
      text("Mês", x + 5, first + 13, 9.5, muted, true);
      text("Maior participação", nameX, first + 13, 9.5, muted, true);
      if (!dense)
        text("Com vínculo", x + w - 174, first + 13, 9.5, muted, true, "right");
      text(
        dense ? "Eventos" : "Da pessoa",
        x + w - (dense ? 42 : 106),
        first + 13,
        9.5,
        muted,
        true,
        "right",
      );
      text("%", x + w - 5, first + 13, 9.5, muted, true, "right");
      people.months
        .slice(column * n, (column + 1) * n)
        .forEach(({ month, events, identified, leaders, tie }, i) => {
          const y = first + 19 + (i + 0.5) * step;
          const [year, m] = month.split("-");
          text(
            months[+m - 1] + "/" + (dense ? year.slice(-2) : year),
            x + 5,
            y + 3,
            9.7,
            navy,
            true,
          );
          const leader = leaders[0];
          if (!dense)
            text(
              number(identified) + " / " + number(events),
              x + w - 174,
              y + 3,
              9.7,
              muted,
              false,
              "right",
            );
          if (leader) {
            const r = Math.min(step * 0.4, 10.5);
            const names = leaders.map((l) => l.name).join(" / ");
            const caption =
              tie <= 1
                ? names
                : dense
                  ? "Empate entre " + tie
                  : tie === 2
                    ? "Empate · " + names
                    : "Empate entre " + tie + " pessoas";
            if (tie === 1 || (!dense && tie === 2))
              leaders.forEach((p, j) =>
                avatar(p, nameX + r + j * r * 1.7, y, r),
              );
            const start =
              nameX +
              (dense && tie > 1 ? 0 : (leaders.length === 2 ? 3.7 : 2) * r + 5);
            const available = x + w - (dense ? 85 : 235) - start;
            if (!dense && tie === 2 && step >= 22) {
              label("Empate · " + leader.name, start, y - 2, available, 9.7);
              label(leaders[1].name, start, y + 8, available, 9.7);
            } else if (tie > 1) {
              label(
                caption,
                nameX,
                y + 3,
                x + w - (dense ? 85 : 235) - nameX,
                9.5,
              );
            } else {
              label(caption, start, y + 3, available, dense ? 9.5 : 10.5);
            }
            text(
              number(leader.count) + " / " + number(events),
              x + w - (dense ? 42 : 106),
              y + 3,
              9.7,
              navy,
              true,
              "right",
            );
            if (!dense)
              track(x + w - 96, y - 2, 46, leader.count / events, indigo);
            text(
              percent(leader.count, events),
              x + w - 5,
              y + 3,
              9.7,
              indigo,
              true,
              "right",
            );
          } else {
            text("Sem vínculo identificado", nameX, y + 3, 9, muted);
            text(
              quantity(events, "evento"),
              x + w - 5,
              y + 3,
              9,
              muted,
              false,
              "right",
            );
          }
          line(x, y + step / 2, w, 0.5, rule);
        });
    }
    const tableEnd = first + 19 + n * step;
    if (tableEnd <= 622 && report.days > 1) {
      const y = Math.max(536, tableEnd + 30);
      section("Eventos por dia da semana", margin, y);
      text(
        "Primeiro dia de cada evento no período",
        right,
        y,
        9.7,
        muted,
        false,
        "right",
      );
      const weekdays = ["Seg", "Ter", "Qua", "Qui", "Sex", "Sáb", "Dom"];
      histogram(
        weekdays.map((label, i) => ({ label, count: report.weekdays[i] })),
        734,
        734 - y - 32,
      );
    }
    text(
      "O percentual usa todos os eventos do mês. Cada encontro entra no primeiro mês em que aparece no recorte.",
      margin,
      772,
      9.3,
      muted,
    );
    text(
      "Só entram nos destaques responsáveis com cadastro identificável. Quem acumula funções conta como principal.",
      margin,
      785,
      9.3,
      muted,
    );
  }

  overview();
  if (people.identified && !compact) peoplePage();
  return finish();
}
