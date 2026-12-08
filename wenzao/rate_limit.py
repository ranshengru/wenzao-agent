"""In-memory per-IP rate limiter and daily quota cap for live openJiuwen Agent calls."""
from __future__ import annotations

from collections import deque
from datetime import datetime, timezone
import os
import threading
import time


class AgentQuotaExceeded(RuntimeError):
    """Raised when per-IP RPM or global daily Agent quota is exceeded."""

    def __init__(self, message: str, retry_after_s: int = 60, reason: str = "rate_limit"):
        super().__init__(message)
        self.retry_after_s = retry_after_s
        self.reason = reason


class AgentRateLimiter:
    def __init__(self, rpm_per_ip: int | None = None, daily_cap: int | None = None):
        self.rpm_per_ip = (
            int(os.environ.get("WENZAO_AGENT_RPM_PER_IP", "10"))
            if rpm_per_ip is None
            else int(rpm_per_ip)
        )
        self.daily_cap = (
            int(os.environ.get("WENZAO_AGENT_DAILY_CAP", "200"))
            if daily_cap is None
            else int(daily_cap)
        )
        self._lock = threading.Lock()
        self._ip_hits: dict[str, deque[float]] = {}
        self._day_key = self._today()
        self._daily_used = 0

    @staticmethod
    def _today() -> str:
        return datetime.now(timezone.utc).strftime("%Y-%m-%d")

    def _rollover_if_needed(self) -> None:
        today = self._today()
        if today != self._day_key:
            self._day_key = today
            self._daily_used = 0

    def check_and_consume(self, client_ip: str) -> None:
        now_ts = time.monotonic()
        with self._lock:
            self._rollover_if_needed()
            if self.daily_cap > 0 and self._daily_used >= self.daily_cap:
                raise AgentQuotaExceeded(
                    f"今日公网 openJiuwen Agent 演示配额（{self.daily_cap} 次/天）已用尽。"
                    "系统不会静默降级为规则模式；你可手动切换“本地规则基线”继续体验，或查看已留存的真实轨迹记录。",
                    retry_after_s=3600,
                    reason="daily_cap",
                )
            if self.rpm_per_ip > 0:
                bucket = self._ip_hits.setdefault(client_ip or "unknown", deque())
                cutoff = now_ts - 60.0
                while bucket and bucket[0] < cutoff:
                    bucket.popleft()
                if len(bucket) >= self.rpm_per_ip:
                    wait_s = max(1, int(60.0 - (now_ts - bucket[0])) + 1)
                    raise AgentQuotaExceeded(
                        f"当前 IP 在 1 分钟内调用 openJiuwen Agent 达到上限（{self.rpm_per_ip} 次/分钟），"
                        f"请约 {wait_s} 秒后重试，或手动切换到“本地规则基线”模式（不会自动静默降级）。",
                        retry_after_s=wait_s,
                        reason="rpm_limit",
                    )
                bucket.append(now_ts)
            self._daily_used += 1

    def status(self) -> dict:
        with self._lock:
            self._rollover_if_needed()
            return {
                "day_utc": self._day_key,
                "daily_cap": self.daily_cap,
                "daily_used": self._daily_used,
                "daily_remaining": max(0, self.daily_cap - self._daily_used) if self.daily_cap > 0 else None,
                "rpm_per_ip": self.rpm_per_ip,
            }
