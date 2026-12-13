import subprocess
import sys
import unittest
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]

class RepositoryFoundationTests(unittest.TestCase):
    def test_required_documentation_exists_and_is_nonempty(self):
        result = subprocess.run(
            [sys.executable, str(ROOT / "scripts" / "check_docs.py")],
            cwd=ROOT, capture_output=True, text=True
        )
        self.assertEqual(result.returncode, 0, result.stdout + result.stderr)

    def test_authorization_is_bounded(self):
        authorization = (ROOT / "docs/governance/authorizations/PFM-IMPL-001.md").read_text(encoding="utf-8")
        self.assertIn("Explicit exclusions", authorization)
        self.assertIn("feat/pfm-repository-foundation", authorization)
        self.assertIn("pending Founder review", authorization)

if __name__ == "__main__":
    unittest.main()
