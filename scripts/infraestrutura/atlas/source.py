"""Read plan geometry from the repository, never an occupant or transaction.

Run after bun scripts/commercial-map-performance/review-inventory.ts <file>.
The rehearsal export predates the two author-reviewed rural amendments.
"""

import json
from pathlib import Path

from shapely.geometry import shape

ROOT = Path(__file__).resolve().parents[3]
PARK = ROOT / "src/features/commercial-map/data"


def reference(path):
    fixture = json.loads(Path(path).read_text())
    identifiers = {
        e["id"]: (e["public_identifier"], e["classification"])
        for e in fixture["map_entities"]
        if not e["is_archived"]
    }
    base = {
        identifiers[g["entity_id"]][0]: (identifiers[g["entity_id"]][1], g["geometry"])
        for g in fixture["map_entity_geometries"]
        if g["entity_id"] in identifiers
    }
    for category, sept, octb in [
        ("SELLABLE_LOT", "geometrias_lotes", "lots"),
        ("ROAD", "geometria_vias", "roads"),
    ]:
        for f, key in [
            ("exporural2028/" + sept, "public_identifier"),
            ("exporural2028October/" + octb, "code"),
        ]:
            for entity in json.loads((PARK / (f + ".json")).read_text()):
                if entity.get("action") == "archive":
                    base.pop(entity[key], None)
                else:
                    base[entity[key]] = (category, entity["geometry"])
    before = json.loads(
        (ROOT / "scripts/exporural/official-2026-10-20/replay-data.json").read_text()
    )["before"]
    code = "EXPORURAL-AREA-56878"
    base[code] = (
        "SELLABLE_LOT",
        next(
            e["geometry"] for e in before["entities"] if e["publicIdentifier"] == code
        ),
    )
    for key in ["Q-S-36", "RUA-UBIRETAMA-LATERAL-R55", "RUA-LESTE-EXPORURAL"]:
        base.pop(key, None)
    return base


if __name__ == "__main__":
    import collections
    import sys

    check = reference(sys.argv[1])
    print(collections.Counter(c for c, _ in check.values()))
    if len(sys.argv) > 2:
        live = [json.loads(row) for row in Path(sys.argv[2]).read_text().splitlines()]
        missing = [
            (e["k"], e["cat"])
            for e in live
            if e["k"] not in check
            or shape(e["g"]).hausdorff_distance(shape(check[e["k"]][1])) > 1e-6
        ]
        print("differences", missing[:12], len(missing))
        print(
            "extra",
            sorted(
                (k, c)
                for k, (c, _) in check.items()
                if c in ("ROAD", "QUADRA", "SELLABLE_LOT")
                and k not in {g["k"] for g in live}
            )[:10],
        )
