"""Face relieful Romaniei pentru harta 3D. Se ruleaza o singura data: python pregateste.py <folder pentru dale>

Inaltimile: Terrain Tiles (Mapzen / AWS Open Data, format Terrarium), date publice din SRTM, GMTED, ETOPO1.
Iese in web/public/tara/: inaltimi.png (16 biti in R si G, B = judetul), relief.jpg (normale), granite.jpg (margini).
"""
import io, json, math, sys, urllib.request
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path
import numpy as np
from PIL import Image, ImageDraw, ImageFilter

HERE = Path(__file__).resolve().parent
OUT = HERE.parents[1] / "public" / "tara"
GEO = HERE.parents[2] / "backend" / "data" / "real" / "romania_counties.geojson"
WEST, EAST, SOUTH, NORTH = 18.6, 31.4, 42.8, 49.1  # la fel in tara.js
COS = 0.695
Z, W = 8, 2048
H = round(W * (NORTH - SOUTH) / ((EAST - WEST) * COS))
N = 256 * 2 ** Z

def px(lon): return (lon + 180) / 360 * N
def py(lat): return (1 - np.arcsinh(np.tan(np.radians(lat))) / math.pi) / 2 * N

def heights(cache):
    x0, x1 = int(px(WEST) // 256), int(px(EAST) // 256)
    y0, y1 = int(py(NORTH) // 256), int(py(SOUTH) // 256)
    def tile(xy):
        f = cache / f"{xy[0]}_{xy[1]}.png"
        if not f.exists():
            f.write_bytes(urllib.request.urlopen(f"https://s3.amazonaws.com/elevation-tiles-prod/terrarium/{Z}/{xy[0]}/{xy[1]}.png", timeout=30).read())
        a = np.asarray(Image.open(io.BytesIO(f.read_bytes())).convert("RGB"), float)
        return xy, a[..., 0] * 256 + a[..., 1] + a[..., 2] / 256 - 32768
    big = np.zeros(((y1 - y0 + 1) * 256, (x1 - x0 + 1) * 256))
    with ThreadPoolExecutor(8) as pool:
        for (x, y), a in pool.map(tile, [(x, y) for x in range(x0, x1 + 1) for y in range(y0, y1 + 1)]):
            big[(y - y0) * 256:(y - y0 + 1) * 256, (x - x0) * 256:(x - x0 + 1) * 256] = a
    lon = WEST + (np.arange(W) + 0.5) / W * (EAST - WEST)
    lat = NORTH - (np.arange(H) + 0.5) / H * (NORTH - SOUTH)
    cx, cy = px(lon) - x0 * 256 - 0.5, py(lat) - y0 * 256 - 0.5
    ix, iy = cx.astype(int), cy.astype(int); fx, fy = cx - ix, (cy - iy)[:, None]
    g = lambda a, b: big[np.clip(iy + a, 0, big.shape[0] - 1)][:, np.clip(ix + b, 0, big.shape[1] - 1)]
    return (g(0, 0) * (1 - fx) + g(0, 1) * fx) * (1 - fy) + (g(1, 0) * (1 - fx) + g(1, 1) * fx) * fy

def main():
    cache = Path(sys.argv[1]); cache.mkdir(parents=True, exist_ok=True); OUT.mkdir(parents=True, exist_ok=True)
    e = heights(cache)
    print("inaltimi", e.shape, e.min(), e.max())
    # normalele la rezolutia intreaga; verticala e exagerata la fel ca in tara.js
    unit = (EAST - WEST) * COS / W
    up = np.maximum(e, 0) / 2544 * 0.34
    dy, dx = np.gradient(up, unit)
    n = np.stack([-dx, -dy, np.ones_like(dx)], -1); n /= np.linalg.norm(n, axis=-1, keepdims=True)
    Image.fromarray(((n * 0.5 + 0.5) * 255).round().astype(np.uint8)).save(OUT / "relief.jpg", quality=93, subsampling=0)
    # judetele, la marime dubla ca sa iasa liniile netede
    geo = json.loads(GEO.read_text(encoding="utf-8"))
    feats = sorted(geo["features"], key=lambda f: f["properties"]["county_code"])
    S = 2; ids = Image.new("L", (W * S, H * S), 0); lines = Image.new("L", ids.size, 0)
    di, dl = ImageDraw.Draw(ids), ImageDraw.Draw(lines); codes = []; shapes = []
    to = lambda ring: [((x - WEST) / (EAST - WEST) * W * S, (NORTH - y) / (NORTH - SOUTH) * H * S) for x, y in ring]
    for i, f in enumerate(feats):
        p = f["properties"]; codes.append([p["county_code"], p["county_name"]])
        polys = [f["geometry"]["coordinates"]] if f["geometry"]["type"] == "Polygon" else f["geometry"]["coordinates"]
        shapes += [(i + 1, to(poly[0]), abs(sum(a[0] * b[1] - b[0] * a[1] for a, b in zip(poly[0], poly[0][1:])))) for poly in polys]
    for i, ring, _ in sorted(shapes, key=lambda s: -s[2]):  # Bucurestiul peste Ilfov
        di.polygon(ring, fill=i); dl.line(ring + ring[:2], fill=255, width=3, joint="curve")
    inside = ids.point(lambda v: 255 if v else 0)
    edge = Image.fromarray(np.asarray(inside.filter(ImageFilter.MaxFilter(5))) - np.asarray(inside.filter(ImageFilter.MinFilter(5))))
    soft = inside.resize((W, H), Image.LANCZOS).filter(ImageFilter.GaussianBlur(14))
    # R = linia dintre judete, G = granita tarii, B = in tara / in afara, cu trecere lina
    Image.merge("RGB", [lines.resize((W, H), Image.LANCZOS), edge.resize((W, H), Image.LANCZOS), soft]).save(OUT / "granite.jpg", quality=92, subsampling=0)
    # pentru varfurile hartii ajunge jumatate din rezolutie
    w, h = W // 2, H // 2
    half = np.asarray(Image.fromarray(up.astype(np.float32)).resize((w, h), Image.BOX))
    v = (half / 0.4 * 65535).round().astype(np.uint16)
    idh = np.asarray(ids.resize((w, h), Image.NEAREST))
    Image.fromarray(np.stack([v >> 8, v & 255, idh], -1).astype(np.uint8)).save(OUT / "inaltimi.png", optimize=True)
    (HERE / "judete.json").write_text(json.dumps(codes, ensure_ascii=False), encoding="utf-8")
    for f in OUT.iterdir(): print(f.name, f.stat().st_size // 1024, "KB")

main()
