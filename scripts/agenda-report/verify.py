"""Run after browser.cjs. Only saved files are read. Requires pypdf and Pillow."""
import os
import re
from pathlib import Path

from PIL import Image
from pypdf import PdfReader

root = Path(os.environ.get("QA", "/tmp/agenda-pdf-qa"))


def read(tag, count):
    document = PdfReader(root / f"{tag}.pdf")
    pages = document.pages
    assert document.root_object["/Lang"] == "pt-BR"
    bookmarks = [event for group in document.outline if isinstance(group, list) for event in group]
    assert len(bookmarks) == count
    assert [int(re.match(r"Evento (\d+)", item.title)[1]) for item in bookmarks] == list(range(1, count + 1))
    texts = []
    for number, page in enumerate(pages, 1):
        assert abs(float(page.mediabox.width) - 595.28) < 1
        assert abs(float(page.mediabox.height) - 841.89) < 1
        text = page.extract_text()
        plural = "s" if count != 1 else ""
        assert f"Eventos realizados   /   {count} evento{plural}" in text, tag
        assert f"Página {number} de {len(pages)}" in text
        assert "FENASOJA AGENDA Emitido em" in text and "(Brasília)" in text
        assert len(page.images) == 1, (tag, number, "símbolo da FENASOJA")
        assert re.search(r"Evento \d+", text), (tag, number)
        assert not re.search(r"PRIVAD|EXCLUÍDO|VENCIDO|CANCELADO|REMOVIDO|20000000-0000", text)
        texts.append(text)
    print(tag, len(texts), "páginas")
    for item in bookmarks:
        number = document.get_destination_page_number(item)
        assert item.title.split(" · ")[0] + " " in texts[number]
    return texts


titles = [
    "Planejamento das visitas ao parque",
    "Oficina de acolhimento e capacitação das equipes",
    "Vistoria dos acessos e da sinalização",
    "Preparação dos pontos de alimentação",
    "Revisão da programação cultural",
    "Encontro do conselho e das comissões",
    "Treinamento das equipes de apoio",
    "Organização do fluxo de visitantes",
]

for browser in ("desktop", "mobile", "webkit"):
    for index in (0, 1):
        image = Image.open(root / f"{browser}-date-{index}.png").convert("RGB")
        rows = [y for y in range(3, image.height - 3)
                if any(max(image.getpixel((x, y))) < 120 for x in range(8, 100))]
        delta = (min(rows) + max(rows) + 1 - image.height) / 2
        print(browser, index, "desvio vertical", delta, "px")
        assert abs(delta) <= 2
    report = "\n".join(read(browser, 8))
    assert "01/11/2026 a 30/11/2026" in report
    assert "30 de novembro de 2026 · 09:00 até 02 de dezembro de 2026 · 10:30" in report
    assert all(report.count(title) == 1 for title in titles)
    assert "Subevento Integração das novas equipes" in report
    assert "Responsáveis Ana Ribeiro" in report
    assert "Convidados João Mendes" in report
    assert "Comissões Logística · Infraestrutura" in report
    assert "Conselho Consultivo Permanente FENASOJA" in report
    assert "7 nomes" in report and "Célia Reis" in report
    assert "João Francisco de Oliveira Albuquerque e Silva Júnior" in " ".join(report.split())
    one = "\n".join(read(browser + "-one", 1))
    assert [title for title in titles if title in one] == titles[:1]
    assert "Comissões Logística · Recepção" in one
    assert "Corresponsáveis José Dias" in one
    assert "Convidados Íris Mendes" in one and "Convidados externos Ângelo Martins" in one

retry = "\n".join(read("retry", 8))
assert all(retry.count(title) == 1 for title in titles)
long_text = "\n".join(read("long", 1))
assert long_text.count("Á") == 250 and long_text.count("W") == 260
assert "Ângela D'Oeste" in long_text and "Céu Gonçalves-Sá" in long_text
history = "\n".join(read("all", 9))
assert "Todo o período" in history and "Evento 09 Data não informada" in history
assert "Sem local informado" in history and "Sem comissão informada" in history
long_filtered = "\n".join(read("long-filtered", 1))
assert long_filtered.count("W") == 520 and "A partir de 15/07/2026" in long_filtered

central = [
    "Abertura do ciclo de planejamento", "Alinhamento das equipes de recepção",
    "Revisão dos trajetos internos", "Encontro das comissões de apoio",
    "Preparação das oficinas", "Ensaio da abertura", "Treinamento dos voluntários",
    "Balanço das atividades",
]
other = "Outra comissão na Casa"
for tag, expected in [
    ("aliases", central), ("aliases-casa", central[:3]),
    ("aliases-centro", central[4:6]), ("aliases-sala", central[6:]),
    ("aliases-place", central[:3] + [other]),
]:
    sheets = read(tag, len(expected))
    assert all("15/07/2026 a 20/12/2026" in page for page in sheets)
    report = "\n".join(sheets)
    for title in central + [other]:
        assert report.count(title) == int(title in expected), (tag, title)
    assert len(re.findall(r"Evento \d+", report)) == len(expected)
    if tag == "aliases":
        assert all("Comissão Central" in page and "Todos os locais" in page for page in sheets)
        assert all(report.count(name) == 1 for name in ("Integração das equipes", "Visita guiada", "Joana Lima", "João Dias"))
    if tag == "aliases-casa":
        assert all(place in report for place in ("Casa da FENASOJA", "CASA FENASOJQ", "CASA FENASOJA"))
general = "\n".join(read("aliases-all", 128))
assert all(general.count(title) == 1 for title in central + [other])
assert sorted(map(int, re.findall(r"Outra atividade (\d+)", general))) == list(range(1, 120))

volume = "\n".join(read("volume", 1005))
assert re.findall(r"Atividade (\d{4})", volume) == [f"{n:04d}" for n in range(1, 1006)]
assert [int(n) for n in re.findall(r"Evento (\d+)", volume)] == list(range(1, 1006))
people = read("people", 1)
assert len(people) > 2
for text in people[1:]:
    assert "Evento 01 · continuação" in text and "Convidados" in text and "819 nomes" in text
    assert "10 de novembro de 2026" in text
assert re.findall(r"Íris D’Ávila Gonçalves-Sá (\d{4})", "\n".join(people)) == [
    f"{n:04d}" for n in range(1, 821)
]
print("1.005 títulos e 820 nomes em ordem, sem lacunas ou duplicações.")


def visual(tag, count, length):
    reader = PdfReader(root / f"{tag}-visual.pdf")
    assert len(reader.pages) == length, tag
    assert reader.root_object["/Lang"] == "pt-BR"
    result = []
    original = Image.open("public/alvorada/fenasoja-symbol-official.png").convert("RGBA")
    for n, page in enumerate(reader.pages, 1):
        assert abs(float(page.mediabox.width) - 595.28) < 1
        assert abs(float(page.mediabox.height) - 841.89) < 1
        text = " ".join(page.extract_text().split())
        assert "FENASOJA AGENDA Emitido em" in text and "(Brasília)" in text
        assert f"Resumo visual / {count} evento{'s' if count != 1 else ''} Página {n} de {length}" in text, tag
        assert not re.search(r"PRIVAD|EXCLUÍDO|VENCIDO|CANCELADO|REMOVIDO|20000000-0000|NaN|Infinity", text)
        assert len(page.images) == 1 and page.get_contents().get_data().count(b" Do") == 2
        assert page.images[0].image.convert("RGBA").tobytes() == original.tobytes(), (tag, n, "marca oficial")
        result.append(text)
    assert "RESUMO VISUAL Eventos realizados" in result[0]
    if length == 2:
        assert "DESTAQUES POR MÊS" in result[1]
    print(tag, count, "eventos · resumo em", length, "página(s)")
    return " ".join(result)


for browser in ("desktop", "mobile", "webkit"):
    summary = visual(browser, 8, 2)
    assert "52h45 Duração total 8 de 8 eventos" in summary
    assert "Recepção 4 · 50%" in summary and "Logística 3 · 37,5%" in summary
    assert "Carolina Alves 2 0 2 25%" in summary and "Ana Ribeiro 1 0 1 12,5%" in summary
    assert "Vínculos identificados em 7 de 8 eventos" in summary
    assert not any(title in summary for title in titles)
    one = visual(browser + "-one", 1, 1)
    assert "Recepção LOCAL CASA FENASOJA" in one
    assert "Carolina Alves 1 principal" in one and "José Dias 0 principal · 1 corresp." in one
    assert "Íris Mendes" not in one and "Ângelo Martins" not in one

for tag, total, linked, pages in [
    ("aliases", 8, 8, 2), ("aliases-casa", 3, 3, 2), ("aliases-centro", 2, 2, 1),
    ("aliases-sala", 2, 2, 2), ("aliases-place", 4, 3, 2), ("aliases-all", 128, 8, 2),
]:
    report = visual(tag, total, pages)
    assert "15/07/2026 a 20/12/2026" in report
    assert f"Comissão Central {linked} · " in report
    if tag == "aliases":
        assert "EVENTOS POR DIA DA SEMANA" in report
    if tag == "aliases-all":
        assert "Comissão Central 8 · 6,3%" in report and "CASA FENASOJA 4 · 3,1%" in report
assert "1 sem data" in visual("all", 9, 2)
assert "A partir de 15/07/2026" in visual("long-filtered", 1, 1)
assert "Sem datas de realização informadas" in visual("undated", 1, 1)
assert "1507h30 Duração total 1.005 de 1.005 eventos 1h30 Tempo ocupado" in visual("volume", 1005, 1)
assert "0002" not in visual("people", 1, 1)
future = visual("future", 120, 2)
assert "12 3T/26 12 4T/26" in future and "12 3T/28 12 4T/28" in future
assert "Ana Ribeiro 20 15 35 29,2%" in future
for i in range(30):
    month = "Jan Fev Mar Abr Mai Jun Jul Ago Set Out Nov Dez".split()[(6 + i) % 12]
    assert f"{month}/{26 + (6 + i) // 12}" in future
assert future.count("4 / 4 100%") == 30
