from base64 import b64encode
from json import dumps
from mimetypes import guess_type
from pathlib import Path

root = Path(__file__).resolve().parent
assets = root / "assets"
media = {}
for path in sorted(assets.iterdir()):
    if path.suffix.lower() in {".png", ".jpg", ".jpeg", ".webp", ".svg"}:
        mime = guess_type(path.name)[0]
        encoded = b64encode(path.read_bytes()).decode("ascii")
        media[path.stem] = f"data:{mime};base64,{encoded}"

html = (root / "index.src.html").read_text()
for marker, content in {
    "STYLES": (root / "style.css").read_text() + "\n" + (root / "party.css").read_text(),
    "MEDIA": "const MEDIA = " + dumps(media, separators=(",", ":")) + ";",
    "CATALOG": (root / "catalog.js").read_text(),
    "DOMAIN": (root / "domain.js").read_text(),
    "BOOKING": (root / "booking.js").read_text(),
    "APPLICATION": (root / "app.js").read_text(),
}.items():
    html = html.replace(f"/* {marker} */", content, 1)
(root / "index.html").write_text(html)
