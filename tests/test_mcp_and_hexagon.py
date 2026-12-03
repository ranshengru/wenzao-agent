"""Tests for hexagonal paper lamp Python bridge and paper-craft-dfm-mcp server."""
import asyncio
import json

from fastmcp import Client

from mcp_server.paper_craft_dfm_mcp import mcp
from wenzao.geometry import GeometryWorker


def test_geometry_worker_hexagon_and_generic_dfm():
    worker = GeometryWorker()
    try:
        res = worker.evaluate_hexagon({"form": "bamboo", "density": "balanced", "height": 200, "width": 100})
        assert res["product_type"] == "hexagon_lamp"
        assert res["analysis"]["geometry_clear"] is True
        assert res["analysis"]["pages_trial"] == 2
        assert res["analysis"]["pages_full"] == 5

        audit = worker.audit_polygons({
            "sheet_width_mm": 100,
            "sheet_height_mm": 150,
            "fold_lines_x_mm": [50],
            "min_crease_clearance_mm": 4.0,
            "cutouts": [[[15, 20], [48, 20], [48, 60], [15, 60]]],
        })
        assert audit["dfm_passed"] is False
        assert any(w["code"] == "crease_violation" for w in audit["warnings"])
    finally:
        worker.close()


def test_mcp_server_tools_end_to_end():
    async def run():
        async with Client(mcp) as client:
            tools = await client.list_tools()
            names = {t.name for t in tools}
            assert {"audit_2d_cutout_dfm", "evaluate_hexagon_lamp", "export_hexagon_print_pack"} <= names

            dfm_res = await client.call_tool(
                "audit_2d_cutout_dfm",
                {
                    "sheet_width_mm": 120,
                    "sheet_height_mm": 180,
                    "fold_lines_x_mm": [60],
                    "min_crease_clearance_mm": 4.0,
                    "cutouts": [[[15, 20], [50, 20], [50, 70], [15, 70]]],
                },
            )
            data = json.loads(dfm_res.content[0].text)
            assert data["dfm_passed"] is True
            assert data["island_count"] == 0

            hex_res = await client.call_tool(
                "evaluate_hexagon_lamp",
                {"form": "window", "density": "balanced", "bridge_width": 1.4, "repair": True},
            )
            hex_data = json.loads(hex_res.content[0].text)
            assert hex_data["ok"] is True
            assert hex_data["analysis"]["full_ready"] is False
            assert any(w["code"] == "bridge_too_narrow" for w in hex_data["analysis"]["warnings"])

            # Full export must be blocked when bridge_width=1.4 triggers warning
            blocked = await client.call_tool(
                "export_hexagon_print_pack",
                {"form": "window", "bridge_width": 1.4, "mode": "full"},
            )
            blocked_data = json.loads(blocked.content[0].text)
            assert blocked_data["ok"] is False

            # Trial export (2-page blank shell) is allowed and returns 2 pages
            trial = await client.call_tool(
                "export_hexagon_print_pack",
                {"form": "bamboo", "mode": "trial"},
            )
            trial_data = json.loads(trial.content[0].text)
            assert trial_data["ok"] is True
            assert trial_data["page_count"] == 2
            assert 'data-print-mode="trial"' in trial_data["print_html"]

    asyncio.run(run())
