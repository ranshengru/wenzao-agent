---
name: craft-dfm-guard
description: Enforce Design-for-Manufacturing (DFM) closed-loop verification, semantic hero protection, and snapshot-hash export gating for 2D cutout, paper craft, stencil, laser-cutting, and packaging die-line agents. Prevents LLMs from self-certifying unbuildable geometry or relaxing locked user constraints.
---

# Craft DFM Guard (`craft-dfm-guard`)

A domain-agnostic **constraint-enforced manufacturing guard skill** extracted from **Wenzao Agent (纹造智作)**. Use this skill whenever an AI agent generates or edits 2D cutout vector geometry (paper lamps, kirigami/paper-cutting, stencils, laser-cut wood/acrylic panels, greeting cards, bookmarks, or packaging die-lines) that must physically survive cutting, folding, and assembly.

## Core Rules (Non-Negotiable)

1. **Never self-certify geometry in prose**: After any generation or edit, you MUST call a deterministic geometry/DFM audit tool (such as `paper-craft-dfm-mcp`) and read its structured report before claiming a design is ready.
2. **Separate "Designer" from "Auditor"**:
   - The deterministic geometry tool only computes exact metrics (stranded islands, minimum bridge/web width, crease/fold clearance, margin intrusion, sheet bounds) and candidate repair locations.
   - You (the Agent) choose *which* repair preserves the user's semantic intent (e.g., never run a bridge across a character's eyes, a focal silhouette, or readable text strokes when a clean side/base bridge exists).
3. **Never delete protected hero/text elements to fake a green check**: If a protected element (`role: "hero"` or `"text"`) causes an island or crease collision, repair it via bridging, nudging, or scaling—never silently delete it.
4. **Hard constraints cannot be waived**: Physical minimums (such as paper/material minimum bridge width, sheet boundary limits, and zero stranded islands) are hard gates. User confirmation may only unlock *user-set* soft locks (such as locked dimensions), and every unlock must bind to `(task_id, baseline_version, specific_change)` and trigger a fresh re-audit.
5. **Snapshot-hash export gating**: Every printable/cuttable export MUST verify `expected_sha == audited_snapshot_sha256`. Any edit invalidates previous approvals.

## Standard 5-Step Workflow

1. **Lock Constraints**: Extract explicit user locks (sheet size, material grade, locked dimensions, protected hero/text IDs) before generating.
2. **Compose Vector Geometry**: Produce clean, non-overlapping 2D vector cutouts respecting safe zones (keep cutouts clear of fold/crease lines and glue/seam tabs).
3. **Deterministic Audit**: Run the DFM auditor (e.g., `audit_2d_cutout` from `paper-craft-dfm-mcp`) to obtain `full_ready`, `island_count`, `min_crease_clearance_mm`, `min_seam_margin_mm`, and `snapshot_sha256`.
4. **Semantic Repair or Escalate**:
   - If `island_count > 0`, pick a legal candidate bridge that avoids `hero`/`text` focal regions and meets `bridge_width >= material.min_bridge_mm`.
   - If a crease or margin violation occurs, translate/scale the offending element into the safe zone without altering locked dimensions.
   - If a user request directly conflicts with a locked constraint or physical minimum, STOP and ask for explicit confirmation or propose a safe alternative—never silently relax constraints.
5. **Verify Gate Before Export**: Run `scripts/verify_dfm_gate.py` against the audit JSON and requested export SHA before releasing cutting files.

## Bundled Assets

- `scripts/verify_dfm_gate.py`: Zero-dependency Python gatekeeper CLI that validates an audit JSON report against material thresholds and `expected_sha` (exits `0` only when export is legally permitted).
- `references/dfm_checklist.md`: Reference material thresholds (120g / 180g / 250g paper, 3mm plywood/acrylic) and common failure patterns.
