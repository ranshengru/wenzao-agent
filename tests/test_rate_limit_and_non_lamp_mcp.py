"""Phase 2 tests: Agent rate limiting / daily quota (no silent downgrade) & non-lamp MCP DFM audits."""
from __future__ import annotations

import json
from pathlib import Path

from fastapi.testclient import TestClient

from mcp_server.paper_craft_dfm_mcp import audit_2d_cutout_dfm
from wenzao.rate_limit import AgentRateLimiter
from wenzao.server import create_app
from wenzao.settings import ModelSettings


def test_non_lamp_hollow_bookmark_dfm_audit():
    """Non-lamp case 1: 50x150 mm hollow bookmark with ring island vs safe single slot."""
    bad = audit_2d_cutout_dfm(
        sheet_width_mm=50,
        sheet_height_mm=150,
        cutouts=[
            [
                [[12, 35], [38, 35], [38, 95], [12, 95]],
                [[18, 45], [32, 45], [32, 85], [18, 85]],
            ],
        ],
        fold_lines_x_mm=[],
        min_margin_mm=6.0,
        require_a4=True,
    )
    assert bad["dfm_passed"] is False
    assert bad["island_count"] >= 1
    assert bad["a4_fit"] is True

    good = audit_2d_cutout_dfm(
        sheet_width_mm=50,
        sheet_height_mm=150,
        cutouts=[
            [[14, 35], [36, 35], [36, 95], [14, 95]],
        ],
        fold_lines_x_mm=[],
        min_margin_mm=6.0,
        require_a4=True,
    )
    assert good["dfm_passed"] is True
    assert good["island_count"] == 0
    assert good["a4_fit"] is True


def test_non_lamp_folded_greeting_card_segment_crease_audit():
    """Non-lamp case 2: 140x100 mm folded greeting card with center fold at x=70 mm."""
    # Diagonal slot whose vertices are >=15 mm from x=70, yet its segment crosses x=70
    bad = audit_2d_cutout_dfm(
        sheet_width_mm=140,
        sheet_height_mm=100,
        cutouts=[
            [[55, 25], [85, 75], [80, 78], [50, 28]],
        ],
        fold_lines_x_mm=[70],
        min_crease_clearance_mm=4.0,
        min_margin_mm=8.0,
        require_a4=True,
    )
    assert bad["dfm_passed"] is False
    assert bad["min_crease_clearance_mm"] == 0

    # Safe window on left half of the greeting card (x in [20, 56], >=14 mm from fold x=70)
    good = audit_2d_cutout_dfm(
        sheet_width_mm=140,
        sheet_height_mm=100,
        cutouts=[
            [[20, 25], [56, 25], [56, 75], [20, 75]],
        ],
        fold_lines_x_mm=[70],
        min_crease_clearance_mm=4.0,
        min_margin_mm=8.0,
        require_a4=True,
    )
    assert good["dfm_passed"] is True
    assert good["min_crease_clearance_mm"] >= 14.0


def test_agent_rate_limit_and_daily_cap_never_downgrade_silently(tmp_path: Path):
    """Per-IP RPM and daily quota return HTTP 429 and never silently fall back to rules."""
    settings = ModelSettings(
        default_mode="openjiuwen",
        api_key="fixture-key",
        api_base="https://api.example.com/v1",
        model="fixture-model",
        fixture=True,
    )
    limiter = AgentRateLimiter(rpm_per_ip=1, daily_cap=2)
    app = create_app(data_dir=tmp_path / "tasks", model_settings=settings, rate_limiter=limiter)
    with TestClient(app) as client:
        # First Agent request from IP A succeeds
        r1 = client.post(
            "/api/tasks",
            json={"product_type": "hexagon_lamp", "request": "月下竹影六棱灯", "execution_mode": "openjiuwen"},
            headers={"X-Forwarded-For": "203.0.113.10"},
        )
        assert r1.status_code == 201
        assert r1.json()["mode"] == "openjiuwen"

        # Second Agent request from same IP A within 60s -> HTTP 429 (no silent downgrade!)
        r2 = client.post(
            "/api/tasks",
            json={"product_type": "hexagon_lamp", "request": "月下竹影六棱灯", "execution_mode": "openjiuwen"},
            headers={"X-Forwarded-For": "203.0.113.10"},
        )
        assert r2.status_code == 429
        assert r2.json()["reason"] == "rpm_limit"
        assert "不会自动静默降级" in r2.json()["detail"]

        # Rules mode still works explicitly when user switches manually
        r_rules = client.post(
            "/api/tasks",
            json={"product_type": "hexagon_lamp", "request": "月下竹影六棱灯", "execution_mode": "rules"},
            headers={"X-Forwarded-For": "203.0.113.10"},
        )
        assert r_rules.status_code == 201
        assert r_rules.json()["mode"] == "rules"

        # Different IP B consumes daily cap #2
        r3 = client.post(
            "/api/tasks",
            json={"product_type": "hexagon_lamp", "request": "月下竹影六棱灯", "execution_mode": "openjiuwen"},
            headers={"X-Forwarded-For": "203.0.113.11"},
        )
        assert r3.status_code == 201

        # Third IP C hits global daily cap (2/2) -> HTTP 429
        r4 = client.post(
            "/api/tasks",
            json={"product_type": "hexagon_lamp", "request": "月下竹影六棱灯", "execution_mode": "openjiuwen"},
            headers={"X-Forwarded-For": "203.0.113.12"},
        )
        assert r4.status_code == 429
        assert r4.json()["reason"] == "daily_cap"

        health = client.get("/api/health").json()
        assert health["quota"]["daily_cap"] == 2
        assert health["quota"]["daily_used"] == 2
        assert health["quota"]["daily_remaining"] == 0
