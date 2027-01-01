"""Generate include/PenToolCA.hpp from the Mozilla CA bundle distributed by certifi."""
from pathlib import Path
import sys

pem = Path(sys.argv[1]).read_text(encoding="utf-8")
if not pem.count("-----BEGIN CERTIFICATE-----") >= 50:
    raise ValueError("Invalid CA bundle")
Path(sys.argv[2]).write_text('static const char penToolCA[] = R"PEM(' + pem + ')PEM";\n', encoding="utf-8")
