"""Root-installed, unprivileged forced command. Never run code from the archive."""
import hashlib
import io
import os
from pathlib import Path
import re
import signal
import subprocess
import sys
import tempfile
import zipfile

ROOT = Path("/var/www/codeembed")
HOST = "codeembed.euanh.com"
REPO = "EuanHoll/CodeEmbed"
ISSUER = "https://token.actions.githubusercontent.com"
MAX_SIZE = 8 * 1024 * 1024
REQUIRED = {"index.html", "demo.css", "demo.js", "lib/code-embed.js", "lib/render.js",
            "fonts/inter.woff2", "fonts/jetbrains-mono.woff2",
            "fonts/inter-LICENSE.txt", "fonts/jetbrains-mono-LICENSE.txt"}


def require(condition, reason):
    if not condition:
        raise ValueError(reason)


def verify(token, command, sha):
    import jwt
    keys = jwt.PyJWKClient(ISSUER + "/.well-known/jwks", timeout=10)
    claims = jwt.decode(token, keys.get_signing_key_from_jwt(token).key,
                        algorithms=["RS256"], issuer=ISSUER, audience="codeembed:" + command,
                        options={"require": ["exp", "iat", "nbf"]})
    check_claims(claims, sha)


def check_claims(claims, sha):
    expected = {
        "repository_id": "1504920822", "repository": REPO, "repository_visibility": "public",
        "environment": "production", "run_attempt": "1",
        "actor_id": "13416922", "ref": "refs/heads/main", "event_name": "workflow_dispatch",
        "workflow_ref": REPO + "/.github/workflows/test.yml@refs/heads/main",
        "runner_environment": "github-hosted", "sha": sha, "workflow_sha": sha,
    }
    for key, value in expected.items():
        require(claims.get(key) == value, "Incorrect workflow claim: " + key)


def unpack(data, folder, sha):
    require(len(data) <= MAX_SIZE, "Oversized archive")
    with zipfile.ZipFile(io.BytesIO(data)) as archive:
        names = archive.namelist()
        require(len(names) <= 200 and len(set(names)) == len(names), "Invalid file count")
        require(REQUIRED.issubset(names), "Incomplete site")
        total = 0
        for item in archive.infolist():
            name = item.filename
            require(name in REQUIRED or re.fullmatch(r"lib/chunks/[a-zA-Z0-9_-]+[.]js", name),
                    "Unexpected path")
            total += item.file_size
            require(item.compress_type == zipfile.ZIP_STORED and total <= MAX_SIZE, "Invalid archive")
            content = archive.read(item)
            require(content, "Empty file")
            if name == "index.html":
                for entry in ("demo.js", "demo.css"):
                    require(f'"/v/{sha}/{entry}"'.encode() in content, "Wrong release")
            target = folder / name
            target.parent.mkdir(parents=True, exist_ok=True)
            target.write_bytes(content)


def point(name, release):
    temp = ROOT / ".next"
    temp.unlink(missing_ok=True)
    temp.symlink_to(release)
    temp.replace(ROOT / name)


def probe(release):
    for url, path in [("/", "index.html"), (f"/v/{release.name}/lib/code-embed.js", "lib/code-embed.js"),
                      (f"/v/{release.name}/demo.js", "demo.js")]:
        result = subprocess.check_output([
            "/usr/bin/curl", "-q", "--fail", "--silent", "--show-error", "--max-time", "5",
            "--noproxy", "*", "--resolve", HOST + ":443:127.0.0.1", "https://" + HOST + url,
        ])
        require(result == (release / path).read_bytes(), "Origin health check failed")


def activate(release):
    current = ROOT / "current"
    old = current.resolve() if current.is_symlink() else None
    point("current", release)
    try:
        probe(release)
        if old and old != release:
            point("previous", old)
    except Exception:
        if old:
            point("current", old)
        else:
            current.unlink()
        raise


def main():
    import fcntl

    os.umask(0o022)
    signal.alarm(90)
    command = os.environ.get("SSH_ORIGINAL_COMMAND", "")
    match = re.fullmatch(r"(deploy|rollback) ([0-9a-f]{40}) ([0-9a-f]{64}|previous)", command)
    require(match, "Invalid command")
    operation, sha, digest = match.groups()
    verify(sys.stdin.buffer.readline(16384).decode().strip(), command, sha)
    with (ROOT / ".lock").open("a") as lock:
        fcntl.flock(lock, fcntl.LOCK_EX | fcntl.LOCK_NB)
        releases = ROOT / "v"
        if operation == "rollback":
            release = (ROOT / "previous").resolve(strict=True)
            require(digest == "previous" and release.parent == releases, "Invalid rollback")
        else:
            data = sys.stdin.buffer.read(MAX_SIZE + 1)
            require(hashlib.sha256(data).hexdigest() == digest, "Checksum mismatch")
            release = releases / sha
            checksum = ROOT / (".sha256-" + sha)
            if release.exists():
                require(checksum.read_text() == digest, "Existing release differs")
            else:
                with tempfile.TemporaryDirectory(dir=ROOT) as temp:
                    folder = Path(temp) / "site"
                    unpack(data, folder, sha)
                    checksum.write_text(digest)
                    folder.rename(release)
        activate(release)
        print("Verified active release", release.name)


if __name__ == "__main__":
    main()
