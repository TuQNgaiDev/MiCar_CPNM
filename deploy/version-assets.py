"""Add content versions to local JS/CSS links before packaging a release."""

from pathlib import Path
import hashlib
import re

root = Path(__file__).resolve().parents[1] / "frontend"
pattern = re.compile(r"""((?:src|href)=["'])([^"'?#]+\.(?:js|css))(?:\?[^"']*)?(["'])""")
for page in root.glob("*.html"):

    def version(match):
        asset = page.parent / match[2]
        if "://" in match[2] or not asset.is_file():
            return match[0]
        digest = hashlib.sha256(asset.read_bytes()).hexdigest()[:12]
        return f"{match[1]}{match[2]}?v={digest}{match[3]}"

    original = page.read_text()
    updated = pattern.sub(version, original)
    if updated != original:
        page.write_text(updated)
