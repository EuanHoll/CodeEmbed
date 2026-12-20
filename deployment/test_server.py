import io
import os
from pathlib import Path
import tempfile
import unittest
from unittest.mock import patch
import zipfile

import server
from package import package

SHA = "a" * 40


class ReleaseTests(unittest.TestCase):
    def setUp(self):
        temp = tempfile.TemporaryDirectory()
        self.addCleanup(temp.cleanup)
        self.root = Path(temp.name)
        root = patch.object(server, "ROOT", self.root)
        root.start()
        self.addCleanup(root.stop)

    def test_build(self):
        package(SHA)
        archive = Path("release.zip")
        self.addCleanup(archive.unlink)
        server.unpack(archive.read_bytes(), self.root, SHA)
        self.assertIn(f"/v/{SHA}/demo.js", (self.root / "index.html").read_text(encoding="utf-8"))
        self.assertTrue(list((self.root / "lib/chunks").glob("typescript-*.js")))

    def test_only_approved_public_workflow_context(self):
        claims = {
            "repository": "EuanHoll/CodeEmbed", "repository_id": "1504920822",
            "repository_visibility": "public", "actor_id": "13416922",
            "environment": "production", "run_attempt": "1",
            "event_name": "workflow_dispatch", "ref": "refs/heads/main",
            "workflow_ref": "EuanHoll/CodeEmbed/.github/workflows/test.yml@refs/heads/main",
            "runner_environment": "github-hosted", "sha": SHA, "workflow_sha": SHA,
        }
        server.check_claims(claims, SHA)
        for key in claims:
            with self.subTest(key=key), self.assertRaisesRegex(ValueError, "Incorrect workflow claim"):
                server.check_claims({**claims, key: "unexpected"}, SHA)
        with self.assertRaisesRegex(ValueError, "environment"):
            server.check_claims({k: v for k, v in claims.items() if k != "environment"}, SHA)

    def test_only_approved_files(self):
        for name in ["../outside", "lib/chunks/../secret.js", "lib/.env", "app.py"]:
            with self.subTest(name=name):
                data = io.BytesIO()
                with zipfile.ZipFile(data, "w") as archive:
                    for entry in [name, *server.REQUIRED]:
                        archive.writestr(entry, "unexpected")
                with self.assertRaisesRegex(ValueError, "Unexpected path"):
                    server.unpack(data.getvalue(), self.root, SHA)

    @unittest.skipUnless(os.name == "posix", "Atomic directory symlink replacement requires POSIX")
    def test_atomic_rollback_and_failure(self):
        first = self.root / "first"
        second = self.root / "second"
        first.mkdir()
        second.mkdir()
        with patch.object(server, "probe") as probe:
            server.activate(first)
            server.activate(second)
            self.assertEqual((self.root / "previous").resolve(), first)
            server.activate((self.root / "previous").resolve())
            self.assertEqual((self.root / "previous").resolve(), second)
            probe.side_effect = ValueError("unhealthy")
            with self.assertRaises(ValueError):
                server.activate(second)
            self.assertEqual((self.root / "current").resolve(), first)


if __name__ == "__main__":
    unittest.main()
