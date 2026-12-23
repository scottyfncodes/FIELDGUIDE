"""Bakes the two raster textures in src/assets (run by hand; needs Pillow and numpy).

    pip download basemap-data --no-deps && unzip basemap_data-*.whl -d bm
    python3 scripts/make-textures.py bm/mpl_toolkits/basemap_data/shadedrelief.jpg

relief-co.webp  Colorado cropped from Natural Earth's shaded relief (public domain,
                equirectangular, like the app's map), regraded into the quad sheet's
                paper and ink. The terrain is real; only the colors are ours.
paper-grain.png A small seamless tile of paper fibre, as transparent ink.
"""
import json, sys
from pathlib import Path
import numpy as np
from PIL import Image, ImageFilter

Image.MAX_IMAGE_PIXELS = None
OUT = Path(__file__).resolve().parent.parent / "src" / "assets"
W, E, S, N = -109.05, -102.04, 37.0, 41.0  # data/geography.ts STATE

src = Image.open(sys.argv[1]).convert("RGB")
k = src.width / 360
box = ((W + 180) * k, (90 - N) * k, (E + 180) * k, (90 - S) * k)
size = (1120, 822)  # the state's true proportions at 39 degrees north
im = src.resize(size, Image.BICUBIC, box=box).filter(ImageFilter.GaussianBlur(1.1))
a = np.asarray(im).astype(float)
lum = a @ [0.3, 0.55, 0.15]
# light and shade: brightness against the surrounding country
wide = np.asarray(Image.fromarray(lum.astype("uint8")).filter(ImageFilter.GaussianBlur(46))).astype(float)
shade = np.tanh((lum - wide) / 40)
# the source tints high ground pinker and low plains greener
high = a[..., 0] - a[..., 1]
high = np.asarray(Image.fromarray(np.clip(high * 6, 0, 255).astype("uint8")).filter(ImageFilter.GaussianBlur(20))).astype(float)
high = np.clip((high - np.percentile(high, 4)) / (np.percentile(high, 90) - np.percentile(high, 4)), 0, 1)[..., None]
c = lambda h: np.array([int(h[i:i + 2], 16) for i in (1, 3, 5)], float)
base = c("#E2E2C9") * (1 - high) + c("#EBDDBD") * high
dark, light = c("#7A6748"), c("#FFFCF1")
s = shade[..., None]
out = np.where(s < 0, base + (dark - base) * np.abs(s) ** 1.05 * 0.82, base + (light - base) * np.abs(s) ** 0.9 * 0.85)
Image.fromarray(np.clip(out, 0, 255).astype("uint8")).save(OUT / "relief-co.webp", quality=72, method=6)

rng = np.random.default_rng(7)
n = 160
g = np.zeros((n, n))
for r, w in ((0.5, 1.0), (1.1, 0.9)):
    t = np.tile(rng.normal(size=(n, n)), (3, 3))
    t = np.asarray(Image.fromarray(np.clip(t * 40 + 128, 0, 255).astype("uint8")).filter(ImageFilter.GaussianBlur(r))).astype(float)[n:2 * n, n:2 * n]
    g += w * (t - t.mean()) / t.std()
alpha = np.clip(g / g.std() * 4 + 3, 0, 16)
alpha = (np.round(alpha / 2) * 2).astype("uint8")
Image.fromarray(np.dstack([np.full((n, n), 70, "uint8"), alpha]), "LA").save(OUT / "paper-grain.png", optimize=True)

lic = lambda f, d: (OUT / f"{f}.license.json").write_text(json.dumps(d) + "\n")
lic("relief-co.webp", {"license": "LicenseRef-PublicDomain", "attribution": "Made with Natural Earth", "source": "Natural Earth shaded relief (public domain), as shipped in the basemap-data package; cropped and regraded by scripts/make-textures.py"})
lic("paper-grain.png", {"license": "LicenseRef-FieldGuide-OwnWork", "attribution": None, "source": "Generated for this project by scripts/make-textures.py"})
