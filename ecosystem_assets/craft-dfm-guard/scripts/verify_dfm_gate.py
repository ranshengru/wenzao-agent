#!/usr/bin/env python3
"""Deterministic export gatekeeper for 2D cutout DFM audit reports.

Usage:
  python3 verify_dfm_gate.py --audit audit.json --expected-sha <sha256_prefix>
  cat audit.json | python3 verify_dfm_gate.py --expected-sha <sha256_prefix>

Exits 0 if and only if all hard DFM checks pass and snapshot_sha256 matches.
"""

from __future__ import annotations

import argparse
import json
import sys
from pathlib import Path


def check_gate(audit: dict, expected_sha: str | None = None, min_crease_mm: float = 4.0) -> tuple[bool, list[str]]:
    reasons: list[str] = []
    analysis = audit.get("analysis") if isinstance(audit.get("analysis"), dict) else audit

    actual_sha = str(audit.get("snapshot_sha256") or analysis.get("snapshot_sha256") or "")
    if expected_sha and not actual_sha.startswith(expected_sha):
        reasons.append(f"snapshot_sha256 mismatch: expected prefix '{expected_sha}', got '{actual_sha[:16]}'")

    if analysis.get("a4_fit") is False or analysis.get("sheet_fit") is False:
        reasons.append("geometry exceeds printable/cuttable sheet bounds")

    if analysis.get("structure_unchanged") is False:
        reasons.append("locked structural dimensions were modified without confirmed re-baseline")

    islands = int(analysis.get("island_count", 0))
    if islands > 0:
        reasons.append(f"stranded islands detected ({islands} > 0)")

    min_crease = analysis.get("min_crease_clearance_mm")
    if min_crease is not None and float(min_crease) < min_crease_mm - 1e-6:
        reasons.append(f"cutout intrudes fold/crease safety zone ({min_crease} mm < {min_crease_mm} mm)")

    if analysis.get("hero_intact") is False:
        reasons.append("protected hero/text element was damaged or deleted")

    danger_count = int(analysis.get("danger_count", 0))
    if danger_count > 0:
        reasons.append(f"unresolved hard danger warnings ({danger_count})")

    if analysis.get("full_ready") is False:
        reasons.append("auditor marked full_ready=false")

    return (len(reasons) == 0), reasons


def main() -> int:
    parser = argparse.ArgumentParser(description="Verify 2D DFM audit JSON before releasing export.")
    parser.add_argument("--audit", type=Path, help="Path to audit JSON file (defaults to stdin)")
    parser.add_argument("--expected-sha", default=None, help="Required snapshot_sha256 prefix")
    parser.add_argument("--min-crease-mm", type=float, default=4.0, help="Minimum fold/crease clearance in mm")
    args = parser.parse_args()

    raw = args.audit.read_text(encoding="utf-8") if args.audit else sys.stdin.read()
    data = json.loads(raw)
    ok, reasons = check_gate(data, expected_sha=args.expected_sha, min_crease_mm=args.min_crease_mm)
    result = {"allowed": ok, "reasons": reasons}
    print(json.dumps(result, ensure_ascii=False, indent=2))
    return 0 if ok else 2


if __name__ == "__main__":
    raise SystemExit(main())
