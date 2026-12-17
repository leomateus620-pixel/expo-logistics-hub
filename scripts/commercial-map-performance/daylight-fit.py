"""Approximate pinhole fits for uncropped photographs. No image files are required.

Coordinates in pixels were marked by hand on the originals. The optimization
does not move a vertex or use the designated controls to choose a lens.
"""

import csv
import json
import math
import sys
from pathlib import Path

import numpy as np

if len(sys.argv) != 3:
    sys.exit("Expected fachadas.json and an output directory")
out = Path(sys.argv[2])
out.mkdir(parents=True, exist_ok=True)
parts = json.loads(Path(sys.argv[1]).read_text())
data = {}


# Normalizer: visible width of the sign fascia, canopy or hall front in pixels.
# For F06, use the panel centreline inside the reveal for both threshold points.
def p5():
    s = parts["B8"]
    a = s["a"]
    f = s["section"]["fascia"]
    x = f["x"]
    dx = f["width"] / 2
    t = max(b["position"][1] + b["scale"][1] / 2 for b in a["batches"]["cladding"])
    b = f["bottom"]
    z = f["front"]
    g = a["facadeOpenings"][0]
    pz = a["batches"]["dark"][0]["position"][2]
    gw = g["width"] / 2
    top = g["y"] + g["height"] / 2
    low = g["y"] - g["height"] / 2
    points = [
        ("testeira · alto esq.", (x - dx, t, z), (396, 383), 1),
        ("testeira · alto dir.", (x + dx, t, z), (1277, 236), 1),
        ("testeira · base esq.", (x - dx, b, z), (396, 514), 1),
        ("testeira · base dir.", (x + dx, b, z), (1278, 493), 1),
        ("portão · alto esq.", (-gw, top, pz), (722, 524), 1),
        ("portão · alto dir.", (gw, top, pz), (892, 522), 1),
        ("soleira esq.", (-gw, low, pz), (717, 772), 0),
        ("soleira dir.", (gw, low, pz), (895, 804), 0),
    ]
    for idx, p in [(4, (548, 552)), (6, (1047, 557)), (7, (1225, 559))]:
        op = a["facadeOpenings"][idx]
        points.append(
            (
                "veneziana " + str(idx),
                (op["x"], op["y"], a["batches"]["glass"][idx - 1]["position"][2]),
                p,
                0,
            )
        )
    return "B8", (1536, 1152), 882, [1.22, 0.4, 1.43, -0.83, -0.08], points


data["F06"] = p5()


def plated(id, coords):
    s = parts[id]
    a = s["a"]
    w = s["shell"]["width"]
    d = a["frontZ"]
    z = a["canopyFrontZ"]
    base = s["slab"]["height"]
    eave = a["eaveY"]
    ridge = a["ridgeY"]
    feet = sorted(
        (
            box
            for box in a["batches"]["platform"]
            if box["position"][2] > s["slab"]["depth"] / 2
        ),
        key=lambda b: b["position"][0],
    )
    assert len(feet) == 2
    left, right = [b["position"][0] for b in feet]
    seat = feet[0]["position"][1] + feet[0]["scale"][1] / 2
    axis = (left + right) / 2
    post = feet[0]["position"][2]
    roof = next(b for b in a["batches"]["roof"] if b["position"][2] > d)
    half = abs(math.sin(roof["rotation"][2]) * roof["scale"][0]) / 2
    ce = roof["position"][1] - half
    cr = roof["position"][1] + half
    anchors = [
        ("cumeeira", (0, ridge, d)),
        ("beiral esq.", (-w / 2, eave, d)),
        ("beiral dir.", (w / 2, eave, d)),
        ("marquise · topo", (axis, cr, z)),
        ("marquise · esq.", (left, ce, z)),
        ("marquise · dir.", (right, ce, z)),
        ("pé esq.", (left, seat, post)),
        ("pé dir.", (right, seat, post)),
        ("canto do rodapé esq.", (-w / 2, base, d)),
        ("canto do rodapé dir.", (w / 2, base, d)),
    ]
    for j, g in enumerate(a["facadeOpenings"][:2], 1):
        for sign, edge in [(-1, "esq."), (1, "dir.")]:
            anchors.append(
                (
                    f"soleira {j} " + edge,
                    (
                        g["x"] + sign * g["width"] / 2,
                        base,
                        a["batches"]["dark"][0]["position"][2],
                    ),
                )
            )
    return [
        (name, p, xy, int(i < 8))
        for i, ((name, p), xy) in enumerate(zip(anchors, coords))
        if xy is not None
    ]


data["F07"] = (
    "B4",
    (960, 1280),
    667,
    [-1.42, 0.37, 2.61, 0.50, 0.03],
    plated(
        "B4",
        [
            (497, 458),
            None,
            (773, 607),
            (618, 591),
            (183, 629),
            (850, 672),
            (226, 857),
            (836, 795),
            None,
            (775, 774),
            (187, 819),
            (373, 802),
            (603, 792),
            (696, 783),
        ],
    ),
)
data["F08"] = (
    "B4",
    (1280, 960),
    911,
    [-1.48, 0.42, 2.58, 0.46, -0.04],
    plated(
        "B4",
        [
            (668, 266),
            (39, 315),
            (950, 401),
            (790, 396),
            (376, 450),
            (1034, 475),
            (407, 675),
            (1016, 595),
            (72, 667),
            (964, 580),
            (367, 635),
            (548, 620),
            (782, 600),
            (873, 590),
        ],
    ),
)
data["F11"] = (
    "B5",
    (960, 1280),
    837,
    [-1.15, 0.52, 2.3, 0.33, 0.05],
    plated(
        "B5",
        [
            None,
            (55, 516),
            None,
            (672, 583),
            (197, 633),
            None,
            (208, 897),
            (956, 842),
            (45, 855),
            (882, 815),
            (281, 844),
            (515, 831),
            (591, 828),
            (765, 820),
        ],
    ),
)


# F17/F21. West is the street face. The local fit uses +Z as its outward
# normal, so (x, y, z) on the canopy maps to (z, y, -x). Dimensions are
# half-size manual annotations multiplied by two to recover original pixels.
def arena_street():
    layout = parts["F"]["a"]
    roof = layout["roof"]
    base = layout["platform"]["topY"]
    west = roof["halfSpan"]
    boxes = {box["id"].split(":", 1)[1]: box for box in layout["boxes"]}
    panel = boxes["street-return"]
    north = -layout["depth"] / 2
    joint = north + panel["scale"][2]
    top = base + panel["scale"][1]
    strip = boxes["fascia:road"]
    edge = strip["position"][1] + strip["scale"][1] / 2
    lip = edge - strip["scale"][1]
    end = roof["depth"] / 2
    column = boxes["column:road-south"]
    post = column["position"]
    wall = boxes["side-wall:north"]
    back = (north + wall["scale"][2], base, -layout["width"] / 2)
    common = [
        ("painel · alto norte", (north, top, west)),
        ("painel · base norte", (north, base, west)),
        ("painel · alto sul", (joint, top, west)),
        ("painel · base sul", (joint, base, west)),
        ("encontro · topo", (joint, edge, west)),
        ("encontro · beiral", (joint, lip, west)),
        ("quina do fundo · piso", back),
    ]

    def points(anchors, obs, cal):
        assert len(anchors) == len(obs)
        return [
            (name, pos, (x * 2, y * 2), int(i in cal))
            for i, ((name, pos), (x, y)) in enumerate(zip(anchors, obs))
        ]

    corners = [
        ("quina sul · alto", (end, edge, west)),
        ("quina sul · beiral", (end, lip, west)),
        ("coluna · pé", (post[2], base, -post[0])),
    ]
    data["F17"] = (
        "F",
        (1152, 1536),
        854,
        [3.26, 0.48, 0.96, -1.12, 0.06],
        points(
            common + corners,
            [
                (60, 275),
                (52, 415),
                (99, 239),
                (90, 429),
                (95, 297),
                (93, 328),
                (295, 437),
                (479, 87),
                (470, 198),
                (438, 546),
            ],
            (0, 1, 6, 7, 8, 9),
        ),
    )
    data["F21"] = (
        "F",
        (1152, 1536),
        946,
        [1, 0.47, 1.12, -0.9, 0.05],
        points(
            common,
            [
                (103, 305),
                (101, 469),
                (180, 258),
                (177, 481),
                (180, 324),
                (178, 360),
                (391, 466),
            ],
            (0, 1, 2, 3, 6),
        ),
    )


if "F" in parts:
    arena_street()


# Perspective with equal focal lengths and principal point at the image center.
# No unobserved roll or distortion; each trial uses a different fixed focal length.
def project(v, obj, sz, fov):
    x, y, z, yaw, elev = v
    a = math.cos(yaw)
    b = math.sin(yaw)
    c = math.cos(elev)
    d = math.sin(elev)
    target = np.array([b * c, d, -a * c])
    R = np.array([[a, 0, b], [-b * d, c, a * d], target])
    delta = (obj - [x, y, z]) @ R.T
    f = sz[1] / (2 * np.tan(np.deg2rad(fov / 2)))
    return np.array(sz) * 0.5 + delta[:, :2] * [f, -f] / np.maximum(
        0.03, delta[:, 2:]
    ), target


def fit(v, obj, observed, idx, sz, fov):
    def f(p):
        return (project(p, obj, sz, fov)[0][idx] - observed[idx]).flatten()

    damping = 1e-3
    for _ in range(48):
        origin = f(v)
        A = np.column_stack([(f(v + step) - origin) * 1e5 for step in np.eye(5) * 1e-5])
        vec = np.linalg.solve(A.T @ A + np.eye(5) * damping, -A.T @ origin)
        energy = np.dot(origin, origin)
        if np.linalg.norm(vec) < 0.000001:
            break
        for r in [1.0, 0.5, 0.25, 0.125, 0.0625, 0.03125]:
            prop = v + vec * r
            if (
                0.12 < prop[1] < 0.85
                and prop[2] > 0.25
                and abs(prop[3]) < 1.48
                and abs(prop[4]) < 0.5
            ):
                new = f(prop)
                if np.dot(new, new) < energy:
                    v = prop
                    damping = max(damping / 3, 0.00001)
                    break
        else:
            if damping > 1e6:
                break
            damping *= 10
    proj, t = project(v, obj, sz, fov)
    err = np.linalg.norm(proj - observed, axis=1)
    return (np.sqrt((err[idx] ** 2).mean()), v, fov, err, t, proj)


# Select by RMSE on the fitting set only. Report alternatives within 10%
# across each field-of-view sweep, including results on the search boundary.
shots = []
rows = []
report = []
for key, (model, size, ref, start, lm) in data.items():
    s = parts[model]
    d = s["a"]["frontZ"]
    p = np.array([r[1] for r in lm])
    p[:, 2] -= d
    xy = np.array([r[2] for r in lm])
    cal = np.array([bool(r[3]) for r in lm])
    test = ~cal
    attempts = [
        fit(np.array(start), p, xy, cal, size, fov)
        for fov in (range(35, 69) if size[0] > size[1] else range(45, 89))
    ]
    score, pose, fov, err, target, projected = min(attempts, key=lambda x: x[0])
    possible = [a for a in attempts if a[0] <= score * 1.10]
    angle = s["rot"]
    R = np.array(
        [
            [math.cos(angle), 0, math.sin(angle)],
            [0, 1, 0],
            [-math.sin(angle), 0, math.cos(angle)],
        ]
    )

    def global_point(v, R=R, d=d, s=s):
        return (
            (
                R @ (v + [0, 0, d])
                + [s["global"]["centerX"], s["y"], s["global"]["centerZ"]]
            )
            .round(7)
            .tolist()
        )

    eye = global_point(pose[:3])
    dest = global_point(pose[:3] + target * pose[2])
    shots.append([key, eye, dest, fov, *size])
    summary = [
        key,
        model,
        "x".join(map(str, size)),
        ref,
        sum(cal),
        sum(test),
        fov,
        possible[0][2],
        possible[-1][2],
        round(score, 2),
        round(np.median(err[cal]) / ref * 100, 2),
        round(np.median(err[test]) / ref * 100, 2),
        round(max(err[test]) / ref * 100, 2),
        " ".join(map(str, eye)),
        " ".join(map(str, dest)),
    ]
    report.append(summary)
    print(*summary[:13])
    for i, r in enumerate(lm):
        rows.append(
            [
                key,
                r[0],
                "ajuste" if cal[i] else "controle",
                *global_point(p[i]),
                *r[2],
                *projected[i].round(1),
                round(err[i], 2),
                round(100 * err[i] / ref, 2),
            ]
        )
(out / "shots.json").write_text(json.dumps(shots, indent=2))
for k, h, values in [
    (
        "marcos",
        "foto,marco,uso,X,Y,Z,u_ref,v_ref,u_sim,v_sim,erro_px,erro_percentual",
        rows,
    ),
    (
        "ajuste",
        "foto,id,tamanho,referência_px,marcos_ajuste,marcos_controle,fov_vertical,limite_inf,limite_sup,rmse_ajuste_px,mediana_ajuste_pct,mediana_controle_pct,pior_controle_pct,posição,alvo",
        report,
    ),
]:
    with open(out / (k + ".csv"), "w") as f:
        f.write(h + "\n")
        csv.writer(f, lineterminator="\n").writerows(values)
