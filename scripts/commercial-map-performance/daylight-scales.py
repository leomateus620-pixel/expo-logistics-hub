"""Recover the period of the rendered material, without relying on a shader uniform."""

import csv
import json
import sys
from pathlib import Path

import numpy as np
from PIL import Image


def projection(camera, xyz):
    x, y, z, w = camera["quaternion"]
    rotation = np.array(
        [
            [1 - 2 * y * y - 2 * z * z, 2 * x * y - 2 * w * z, 2 * x * z + 2 * w * y],
            [2 * x * y + 2 * w * z, 1 - 2 * x * x - 2 * z * z, 2 * y * z - 2 * w * x],
            [2 * x * z - 2 * w * y, 2 * y * z + 2 * w * x, 1 - 2 * x * x - 2 * y * y],
        ]
    )
    v = (xyz - np.array(camera["position"])) @ rotation
    focal = camera["buffer"][1] / (2 * np.tan(np.deg2rad(camera["fov"] / 2)))
    return np.array(camera["buffer"]) / 2 + v[..., :2] * [focal, -focal] / -v[..., 2:]


def read_luminance(image, pixels):
    u, v = (pixels - 0.5).T
    ix, iy = np.floor(u).astype(int), np.floor(v).astype(int)
    assert ix.min() >= 0 and iy.min() >= 0
    assert ix.max() + 1 < image.shape[1] and iy.max() + 1 < image.shape[0]
    dx, dy = u - ix, v - iy
    a = image[iy, ix] * (1 - dx) + image[iy, ix + 1] * dx
    b = image[iy + 1, ix] * (1 - dx) + image[iy + 1, ix + 1] * dx
    return a * (1 - dy) + b * dy


def measure(image, camera, diag, material, axis):
    center = np.array(camera["target"])
    across = np.array(diag["across"])
    down = np.array(diag["down"])
    direction, perpendicular = (across, down) if axis == "u" else (down, across)
    ticks = projection(camera, center + np.array([[-0.5], [0.5]]) * direction)
    thickness = np.linspace(-0.13, 0.13, 21)
    # 160 samples per metre, deprojecting each point, including the oblique view.
    per_metre = 160
    radius = 4.2 if material == "piso" else (2 if axis == "u" else 1.26)
    dist = np.arange(-radius, radius, 1 / per_metre)
    lines = (
        center
        + dist[:, None, None] * direction
        + thickness[None, :, None] * perpendicular
    )
    uv = projection(camera, lines)
    values = read_luminance(image, uv)
    values -= values.mean(axis=-1, keepdims=True)
    if material == "piso":
        # Large slabs show few joints. Low-frequency mottling in the
        # concrete can outrank the fundamental of a narrow score in an FFT.
        # Local dark lines, equally spaced on the rectified plane, survive it.
        profile = values.mean(axis=0)
        offset = round(0.055 * per_metre)
        contrast = (
            0.5 * (np.roll(profile, offset) + np.roll(profile, -offset)) - profile
        )
        contrast[:offset] = contrast[-offset:] = 0
        edges = np.flatnonzero(
            (contrast >= np.roll(contrast, 1))
            & (contrast > np.roll(contrast, -1))
            & (contrast > 0.24 * contrast.max())
        )
        if len(edges) < 4:
            raise ValueError("Insufficient pavement joints")
        steps = np.diff(dist[edges])
        period = np.median(steps)
        if np.max(abs(steps / period - 1)) > 0.05:
            raise ValueError("Irregular pavement joints")
        return [round(1 / period, 3), round(100 * period, 2), *ticks.flatten().round(1)]
    data = values * np.hanning(len(dist))
    nfft = 32768
    frequencies = np.fft.rfftfreq(nfft, 1 / per_metre)
    power = np.mean(abs(np.fft.rfft(data, n=nfft)) ** 2, axis=0)
    # Look for the fundamental in a broad range, leaving out harmonics of narrow joints.
    lo, hi = {
        "telha": (1.2, 6.3),
        "tijolo": (2.5, 7) if axis == "u" else (8, 23),
        "chapa": (5, 17),
    }[material]
    band = (frequencies >= lo) & (frequencies <= hi)
    peak = power[band].max()
    local = (power > np.roll(power, 1)) & (power > np.roll(power, -1))
    peaks = np.flatnonzero(band & local & (power >= 0.45 * peak))
    if not len(peaks) or peak < 0.00001:
        raise ValueError(f"Insufficient signal on {material}/{axis}")
    freq = frequencies[peaks[0]]
    return [round(freq, 3), round(100 / freq, 2), *ticks.flatten().round(1)]


def series(directory, build, ruler):
    is_panel = ruler is None
    cameras = json.loads(
        (directory / ("panels.json" if is_panel else "poses.json")).read_text()
    )
    for key, camera in cameras.items():
        diag = camera if is_panel else next(c for c in ruler if c["pose"][0] == key)
        kind = diag.get("finish", "telha")
        with Image.open(directory / (key + ".png")) as im:
            assert list(im.size) == camera["buffer"]
            rgb = np.array(im.convert("RGB"), dtype=np.float32) / 255
        y = np.where(
            rgb <= 0.04045, rgb / 12.92, ((rgb + 0.055) / 1.055) ** 2.4
        ) @ np.array([0.2126, 0.7152, 0.0722], dtype=np.float32)
        for axis in "uv" if kind in ("telha", "tijolo") else "u":
            values = measure(y, camera, diag, kind, axis)
            yield [build, key, kind, diag["width"], diag["degrees"], axis, *values]


if __name__ == "__main__":
    directory = Path(sys.argv[1])
    ruler = json.loads((directory / "regua.json").read_text())
    writer = csv.writer(sys.stdout, lineterminator="\n")
    writer.writerow(
        [
            "build",
            "name",
            "material",
            "widthM",
            "degrees",
            "axis",
            "cyclesPerM",
            "periodCm",
            "u0",
            "v0",
            "u1",
            "v1",
        ]
    )
    rows = []
    for label in ("base", "candidate", "ultra"):
        p = directory / label
        if p.is_dir():
            rows.extend(series(p, label, ruler))
    if (directory / "panels").is_dir():
        rows.extend(series(directory / "panels", "candidate", None))
    writer.writerows(rows)
    # Compare the measured repetition at the same angle across both widths.
    expected = {
        "telha": {"u": 25, "v": 34},
        "tijolo": {"u": 400 / 18, "v": 400 / 60},
        "piso": {"u": 150},
        "chapa": {"u": 10},
    }
    for key, axes in expected.items():
        for axis, target in axes.items():
            for angle in [0, 30]:
                for build in (
                    ["candidate", "ultra"] if key == "telha" else ["candidate"]
                ):
                    pair = [
                        r
                        for r in rows
                        if r[0] == build
                        and r[2] == key
                        and r[4] == angle
                        and r[5] == axis
                    ]
                    if len(pair) != 2 or pair[0][3] == pair[1][3]:
                        raise ValueError(
                            f"Missing pair: {build}, {key}/{axis}, {angle}"
                        )
                    periods = np.array([r[7] for r in pair])
                    if (
                        max(abs(periods / target - 1)) > 0.05
                        or max(periods) / min(periods) > 1.05
                    ):
                        raise ValueError(f"Scale drift: {key}/{axis} {periods}")
