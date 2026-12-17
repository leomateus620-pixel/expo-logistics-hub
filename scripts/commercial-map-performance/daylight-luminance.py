"""Measure rendered PNGs at fixed locations. The local photo is optional."""

import csv
import io
import statistics
import sys
from pathlib import Path

from PIL import Image, ImageCms


def linear(channel):
    c = channel / 255
    return c / 12.92 if c <= 0.04045 else ((c + 0.055) / 1.055) ** 2.4


def measure(build, image, shadow, sun, expected_size):
    with Image.open(image) as im:
        if im.size != expected_size:
            raise ValueError(f"{build}: expected the full {expected_size} image")
        profile = im.info.get("icc_profile")
        if build == "F25" and not profile:
            raise ValueError("Use the original F25 with its ICC profile")
        if profile:
            rgb = ImageCms.profileToProfile(
                im,
                ImageCms.ImageCmsProfile(io.BytesIO(profile)),
                ImageCms.createProfile("sRGB"),
                outputMode="RGB",
            )
        else:
            rgb = im.convert("RGB")
        rows = []
        for region, (x, y) in [("sombra", shadow), ("sol", sun)]:
            patch = rgb.crop((x, y, x + 30, y + 30))
            pixels = [patch.getpixel((u, v)) for u in range(30) for v in range(30)]
            values = [
                0.2126 * linear(r) + 0.7152 * linear(g) + 0.0722 * linear(b)
                for r, g, b in pixels
            ]
            clipped = sum(0 in pixel or 255 in pixel for pixel in pixels)
            rows.append(
                [
                    build,
                    region,
                    x,
                    y,
                    statistics.median(values),
                    statistics.pstdev(values),
                    clipped,
                ]
            )
        ratio = rows[1][4] / rows[0][4]
        for row in rows:
            yield row[:4] + [round(i, 6) for i in row[4:] + [ratio]]


if __name__ == "__main__":
    if len(sys.argv) not in (3, 4):
        sys.exit("Expected base.png candidate.png [kit-directory]")
    writer = csv.writer(sys.stdout, lineterminator="\n")
    writer.writerow(
        [
            "build",
            "patch",
            "x",
            "y",
            "medianY",
            "stdDevY",
            "clippedPixels",
            "sunToShade",
        ]
    )
    # Same screen coordinates even when the earlier canopy cast no visible shadow.
    for name, source in zip(("base", "candidate"), sys.argv[1:3]):
        writer.writerows(measure(name, source, (1040, 600), (410, 600), (1366, 699)))
    if len(sys.argv) == 4:
        (photo,) = (Path(sys.argv[3]) / "Referencias").glob("*/F25*")
        writer.writerows(measure("F25", photo, (32, 790), (320, 790), (1536, 1152)))
