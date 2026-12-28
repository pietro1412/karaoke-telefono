#!/usr/bin/env python3
"""Mette i file di src/ dentro index.html, tra i segni /*<<src/nome>>*/ e /*<<end>>*/ (così l'app resta un file solo)."""
import re, pathlib
R = pathlib.Path(__file__).parent
s = (R / "index.html").read_text(encoding="utf-8")
def put(m):
    body = (R / m.group(1)).read_text(encoding="utf-8").rstrip("\n")
    return f"/*<<{m.group(1)}>>*/\n{body}\n/*<<end>>*/"
s, n = re.subn(r"/\*<<(src/[\w.]+)>>\*/\n.*?/\*<<end>>\*/", put, s, flags=re.S)
(R / "index.html").write_text(s, encoding="utf-8")
print("inseriti", n)
