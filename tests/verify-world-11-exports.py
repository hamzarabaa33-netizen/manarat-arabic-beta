"""Verify synthetic Word and PDF exports from midad-world-11-acceptance.cjs."""
import json
import re
import sys
import zipfile
from pathlib import Path
from xml.etree import ElementTree

root = Path(sys.argv[1])
results = []
for number in range(1, 20):
    stem = f"{number:02d}"
    with zipfile.ZipFile(root / f"{stem}.docx") as archive:
        xml = ElementTree.fromstring(archive.read("word/document.xml"))
        text = "".join(xml.itertext())
        assert f"تعديل اختباري {number}" in text, f"Edited text missing in {stem}.docx"
    pdf = (root / f"{stem}.pdf").read_bytes()
    assert pdf.startswith(b"%PDF") and b"%%EOF" in pdf[-1024:], stem
    pages = len(re.findall(rb"/Type\s*/Page\b", pdf))
    assert pages >= 1, stem
    results.append({"lesson": number, "wordEditedText": True, "pdfPages": pages})
print(json.dumps(results, ensure_ascii=False, indent=2))
