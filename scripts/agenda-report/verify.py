"""Run after browser.cjs. Only saved files are read. Requires pypdf and Pillow."""
import os
import re
from pathlib import Path

from PIL import Image
from pypdf import PdfReader

root = Path(os.environ.get("QA", "/tmp/agenda-pdf-qa"))


def read(tag, count):
    pages = PdfReader(root / f"{tag}.pdf").pages
    texts = []
    for number, page in enumerate(pages, 1):
        assert abs(float(page.mediabox.width) - 595.28) < 1
        assert abs(float(page.mediabox.height) - 841.89) < 1
        text = page.extract_text()
        plural = "s" if count != 1 else ""
        assert f"Eventos realizados   /   {count} evento{plural}" in text, tag
        assert f"Página {number} de {len(pages)}" in text
        assert "FENASOJA AGENDA Emitido em" in text and "(Brasília)" in text
        assert re.search(r"Evento \d+", text), (tag, number)
        assert not re.search(r"PRIVAD|EXCLUÍDO|VENCIDO|CANCELADO|REMOVIDO|20000000-0000", text)
        texts.append(text)
    print(tag, len(texts), "páginas")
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
assert "Todo o período" in history and "Data não informada Evento 09" in history
assert "Sem local informado" in history and "Sem comissão informada" in history

volume = "\n".join(read("volume", 1005))
assert re.findall(r"Atividade (\d{4})", volume) == [f"{n:04d}" for n in range(1, 1006)]
assert [int(n) for n in re.findall(r"Evento (\d+)", volume)] == list(range(1, 1006))
people = read("people", 1)
assert len(people) > 2
for text in people[1:]:
    assert "Evento 01 · continuação" in text and "Convidados" in text
    assert "10 de novembro de 2026" in text
assert re.findall(r"Íris D’Ávila Gonçalves-Sá (\d{4})", "\n".join(people)) == [
    f"{n:04d}" for n in range(1, 821)
]
print("1.005 títulos e 820 nomes em ordem, sem lacunas ou duplicações.")
