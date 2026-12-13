from pathlib import Path
import sys

ROOT = Path(__file__).resolve().parents[1]
REQUIRED = [
    "README.md",
    "docs/governance/README.md",
    "docs/governance/authorizations/PFM-IMPL-001.md",
    "docs/governance/authorizations/PFM-P1-001.md",
    "docs/governance/authorizations/PFM-P2-001.md",
    "docs/specifications/README.md",
    "docs/audit/REPOSITORY_READINESS.md",
    "docs/audit/PFM_P1_TEST_PLAN.md",
    "docs/audit/PFM_P2_TEST_PLAN.md",
    "docs/architecture/LOCAL_DATABASE.md",
    "src/storage/database.js",
    "src/domain/accounts.js",
    "src/domain/transaction-drafts.js",
    "tests/README.md",
    "tests/storage/database.test.js",
    "tests/domain/p2-domain.test.js",
    "package.json",
]

def main() -> int:
    failures = []
    for relative in REQUIRED:
        path = ROOT / relative
        if not path.is_file():
            failures.append(f"Missing required file: {relative}")
            continue
        content = path.read_text(encoding="utf-8")
        if not content.strip():
            failures.append(f"Empty required file: {relative}")
        if not content.endswith("\n"):
            failures.append(f"Missing final newline: {relative}")
    if failures:
        print("\n".join(failures), file=sys.stderr)
        return 1
    print(f"Repository documentation/code check passed ({len(REQUIRED)} files).")
    return 0

if __name__ == "__main__":
    raise SystemExit(main())
