"""Operational metrics and AI kill-switch for Wenzao Agent."""
from __future__ import annotations

import os
from pathlib import Path
import threading
import time


class OpsMonitor:
    def __init__(self, pause_file: Path | None = None):
        self._lock = threading.Lock()
        self._pause_file = pause_file
        self._started_at = time.time()
        self._ai_requests = 0
        self._ai_success = 0
        self._ai_errors = 0
        self._manual_edits = 0
        self._rollbacks = 0
        self._rail_blocks = 0
        self._export_denied = 0
        self._durations_s: list[float] = []

    def is_ai_paused(self) -> bool:
        if os.environ.get("WENZAO_AI_ENABLED", "true").strip().lower() in {"0", "false", "no", "off"}:
            return True
        if self._pause_file and self._pause_file.exists():
            return True
        return False

    def record_ai(self, *, ok: bool, duration_s: float, rail_blocks: int = 0) -> None:
        with self._lock:
            self._ai_requests += 1
            if ok:
                self._ai_success += 1
            else:
                self._ai_errors += 1
            self._rail_blocks += max(0, int(rail_blocks))
            self._durations_s.append(round(float(duration_s), 3))
            if len(self._durations_s) > 200:
                self._durations_s = self._durations_s[-200:]

    def record_manual_edit(self) -> None:
        with self._lock:
            self._manual_edits += 1

    def record_rollback(self) -> None:
        with self._lock:
            self._rollbacks += 1

    def record_export_denied(self) -> None:
        with self._lock:
            self._export_denied += 1

    def snapshot(self, quota_status: dict | None = None) -> dict:
        with self._lock:
            durs = sorted(self._durations_s)
            p50 = durs[len(durs) // 2] if durs else 0.0
            p95 = durs[min(len(durs) - 1, int(len(durs) * 0.95))] if durs else 0.0
            fail_rate = round(self._ai_errors / self._ai_requests, 4) if self._ai_requests else 0.0
            return {
                "uptime_s": round(time.time() - self._started_at, 1),
                "ai_paused": self.is_ai_paused(),
                "ai_requests": self._ai_requests,
                "ai_success": self._ai_success,
                "ai_errors": self._ai_errors,
                "ai_failure_rate": fail_rate,
                "ai_latency_p50_s": p50,
                "ai_latency_p95_s": p95,
                "manual_edits": self._manual_edits,
                "rollbacks": self._rollbacks,
                "rail_blocks_total": self._rail_blocks,
                "export_denied_total": self._export_denied,
                "quota": quota_status or {},
            }
