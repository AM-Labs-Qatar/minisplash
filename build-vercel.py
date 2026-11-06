import json
from pathlib import Path
from shutil import copytree

root = Path(__file__).resolve().parent
assets = root / "assets"
media = {file.stem: "/assets/" + file.name for file in sorted(assets.iterdir())
         if file.suffix.lower() in {".png", ".jpg", ".jpeg", ".webp", ".svg"}}
template = (root / "index.src.html").read_text()

for mode, relative_path in (("customer", "public/index.html"), ("staff", "private/staff.html")):
    project = root / "vercel" / mode
    target = project / relative_path
    target.parent.mkdir(parents=True, exist_ok=True)
    copytree(assets, project / "public" / "assets", dirs_exist_ok=True)
    sections = {
        "STYLES": "\n".join((root / name).read_text() for name in ("style.css", "party.css")),
        "MEDIA": "const SITE_MODE = " + json.dumps(mode) + ";\nconst MEDIA = " + json.dumps(media) + ";",
        "CATALOG": (root / "catalog.js").read_text(),
        "DOMAIN": (root / "domain.js").read_text(),
    "BOOKING": (root / "booking.js").read_text(),
        "APPLICATION": (root / "app.js").read_text(),
    }
    html = template
    for marker, content in sections.items():
        html = html.replace("/* " + marker + " */", content, 1)
    target.write_text(html)

(root / "vercel/staff/lib/domain.cjs").write_text((root / "catalog.js").read_text()+"\n"+(root / "domain.js").read_text())
