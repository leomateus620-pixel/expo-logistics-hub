"""Build a byte-verified private geometry package. Never opens a database."""

import os
import subprocess
import sys
from argparse import ArgumentParser
from hashlib import sha256
from pathlib import Path
from tempfile import TemporaryDirectory

ROOT = Path(__file__).resolve().parents[3]
ATLAS = Path(__file__).resolve().parent


def run(*args):
    subprocess.run(args, cwd=ROOT, check=True)


def prepare(pdf: Path, output: Path):
    if not pdf.is_file():
        raise SystemExit("Forneça o original da planta A0.")
    output = output.resolve()
    if output.is_relative_to(ROOT):
        raise SystemExit("O pacote de geometria precisa ficar fora do repositório.")
    os.umask(0o077)
    output.mkdir(mode=0o700, parents=True, exist_ok=True)
    if output.stat().st_mode & 0o077:
        raise SystemExit("Use uma pasta privada com modo 0700.")
    with TemporaryDirectory(dir=output) as temporary:
        work = Path(temporary)
        inventory, legacy = work / "inventory.json", work / "legacy.json"
        run("bun", "scripts/commercial-map-performance/review-inventory.ts", inventory)
        run("bun", ATLAS / "legacy.ts", legacy)
        run(
            sys.executable,
            ATLAS / "extract.py",
            pdf.resolve(),
            inventory,
            legacy,
            work / "registration.json",
        )
        run("bun", ATLAS.parent / "plan-vectors.ts", work)
        for name in ("registration.json", "park-vectors.json"):
            source, target = work / name, output / name
            try:
                os.link(source, target)
            except FileExistsError:
                if (
                    target.is_symlink()
                    or target.stat().st_mode & 0o077
                    or sha256(source.read_bytes()).digest()
                    != sha256(target.read_bytes()).digest()
                ):
                    raise SystemExit(
                        "O destino contém uma versão diferente ou exposta. Escolha outra pasta."
                    )
    print("Pacote conferido. Nenhuma conexão com o banco foi aberta.")


if __name__ == "__main__":
    parser = ArgumentParser(description=__doc__)
    parser.add_argument("pdf", type=Path)
    parser.add_argument("output", type=Path)
    args = parser.parse_args()
    prepare(args.pdf, args.output)
