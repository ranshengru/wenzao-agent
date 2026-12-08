"""Entrypoint shim for packaged paper-craft-dfm-mcp asset."""
from __future__ import annotations

from mcp_server.paper_craft_dfm_mcp import mcp


def main() -> None:
    mcp.run()


if __name__ == "__main__":
    main()
