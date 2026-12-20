"""Package the tested static site. Fingerprint entry points as well as lazy chunks."""
import re
import sys
import zipfile
from pathlib import Path


def package(sha):
    if not re.fullmatch("[0-9a-f]{40}", sha):
        raise ValueError("Expected full commit ID")
    with zipfile.ZipFile("release.zip", "w", compression=zipfile.ZIP_STORED) as archive:
        for path in sorted(Path("site").rglob("*")):
            if not path.is_file() or path.suffix not in {".js", ".css", ".html", ".woff2", ".txt"}:
                continue
            name = path.relative_to("site").as_posix()
            data = path.read_bytes()
            if name == "index.html":
                data = data.replace(b'"./demo.', f'"/v/{sha}/demo.'.encode())
                if data.count(f'"/v/{sha}/demo.'.encode()) != 2:
                    raise ValueError("Missing versioned assets")
            entry = zipfile.ZipInfo(name)
            entry.create_system = 3
            archive.writestr(entry, data)


if __name__ == "__main__":
    package(sys.argv[1])
