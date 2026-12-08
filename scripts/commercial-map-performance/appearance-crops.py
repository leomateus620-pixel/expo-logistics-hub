"""Compare 100% pixel crops from paired, full-resolution local route captures."""
import argparse
import hashlib
import json
from pathlib import Path

import numpy as np
from PIL import Image, ImageDraw, ImageFont

parser = argparse.ArgumentParser()
parser.add_argument("route", choices=["management", "public"])
parser.add_argument("base", type=Path)
parser.add_argument("candidate", type=Path)
parser.add_argument("out", type=Path)
args = parser.parse_args()
public = args.route == "public"
poses = ["01-geral", "03-horizonte", "05-pavilhoes"]
boxes = [
    ("Pastagem externa", "01-geral", (60, 121, 420, 242)),
    ("Horizonte", "03-horizonte", (460, 218, 820, 339)),
    ("Copa em primeiro plano", "03-horizonte", (233, 597, 593, 718)),
    ("Cobertura e fachada", "05-pavilhoes", (151, 465, 511, 586)),
    ("Vias, lote e hachura", "05-pavilhoes", (714, 400, 1074, 521)),
    ("Controles e legenda" if public else "Identificação e controles", "01-geral",
     (120, 0, 480, 78) if public else (984, 0, 1344, 78)),
]
rows_key = "views" if public else "poses"
file = "public.json" if public else "result.json"
def load(directory):
    data = json.loads((directory / file).read_text())
    rows = {row["name"]: row for row in data[rows_key]}
    frames = {name: Image.open(directory / (name + ".jpg")).convert("RGB") for name in poses}
    metadata = {}
    for name, row in rows.items():
        quality = row["quality"] if public else row["execution"]
        metadata[name] = {
            "position": row["position"], "target": row["target"], "fov": row["fov"],
            "tier": quality["tier"], "dpr": quality["dpr"],
            "viewportPx": frames[name].size,
            "sha256": hashlib.sha256((directory / (name + ".jpg")).read_bytes()).hexdigest(),
        }
    return frames, metadata

before, base_meta = load(args.base)
after, candidate_meta = load(args.candidate)
for name in poses:
    for key in ("position", "target", "fov", "tier", "dpr", "viewportPx"):
        if base_meta[name][key] != candidate_meta[name][key]:
            raise ValueError(f"Mismatched {key} for {name}")
def font(size):
    try:
        return ImageFont.truetype("Arial.ttf", size=size)
    except OSError:
        return ImageFont.load_default(size=size)

canvas = Image.new("RGB", (756, 58 + sum(b[3] - b[1] + 37 for _, _, b in boxes)), "white")
draw = ImageDraw.Draw(canvas)
draw.text((12, 13), "Base", font=font(22), fill="#202b30")
draw.text((384, 13), "Candidata", font=font(22), fill="#202b30")
y = 52
for title, name, box in boxes:
    draw.text((12, y), title, font=font(15), fill="#304047")
    canvas.paste(before[name].crop(box), (12, y + 22))
    canvas.paste(after[name].crop(box), (384, y + 22))
    y += box[3] - box[1] + 37

args.out.mkdir(parents=True, exist_ok=True)
canvas.save(args.out / ("recortes-" + args.route + ".webp"), lossless=True)
def commercial_ink(frames):
    crop = np.asarray(frames["05-pavilhoes"], dtype=int)[400:521, 714:1074]
    r, g, b = crop.transpose(2, 0, 1)
    masks = {"blue": (b > 166) & (r < 135) & (b - g > 25)}
    if not public:
        masks["gold"] = (r > 175) & (g > 135) & (b < 110) & (r - g > 15)
    return {
        color: {"pixels": int(mask.sum()), "maskSha256": hashlib.sha256(mask.tobytes()).hexdigest(),
                "medianRgb": np.median(crop[mask], axis=0).tolist() if mask.any() else None}
        for color, mask in masks.items()
    }

def metrics(frames):
    turf = np.asarray(frames["01-geral"])[140:210, 90:240, 1]
    p10, p90 = np.percentile(turf, [10, 90])
    horizon = np.asarray(frames["03-horizonte"], dtype=float)[:, 500:675].mean(axis=1)
    y = 280 if public else 277
    return {"commercialInk": commercial_ink(frames), "pastureGreenP10": round(float(p10), 1), "pastureGreenP90": round(float(p90), 1),
            "pastureGreenSpread": round(float(p90 - p10), 1),
            "horizonRows": [y - 3, y + 3], "skyRgb": horizon[y - 3].round(1).tolist(),
            "landRgb": horizon[y + 3].round(1).tolist(),
            "horizonMeanChannelJump": round(float(np.abs(horizon[y - 3] - horizon[y + 3]).mean()), 1)}
report = {"route": args.route, "base": base_meta, "candidate": candidate_meta, "crops": boxes,
          "baselineMetrics": metrics(before), "candidateMetrics": metrics(after)}
(args.out / ("recortes-" + args.route + ".json")).write_text(json.dumps(report, indent=2, ensure_ascii=False) + "\n")
