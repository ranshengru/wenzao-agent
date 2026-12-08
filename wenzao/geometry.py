"""A serialized, bounded connection to the real JS geometry engine."""
import json
import os
from pathlib import Path
import selectors
import shutil
import subprocess
import threading

ROOT = Path(__file__).resolve().parents[1]


class GeometryError(RuntimeError):
    pass


class GeometryWorker:
    def __init__(self):
        self.process = None
        self.lock = threading.Lock()

    def _start(self):
        node = shutil.which(os.environ.get("WENZAO_NODE", "node"))
        if not node:
            raise GeometryError("没有找到 Node.js，请安装 Node.js 20 或以上版本。")
        self.process = subprocess.Popen(
            [node, str(ROOT / "geometry" / "worker.mjs")], cwd=ROOT,
            stdin=subprocess.PIPE, stdout=subprocess.PIPE, stderr=subprocess.DEVNULL,
            text=True, encoding="utf-8", bufsize=1,
        )

    def _request(self, op, payload):
        with self.lock:
            if self.process is None or self.process.poll() is not None:
                self._start()
            try:
                self.process.stdin.write(json.dumps({"op": op, "payload": payload}, ensure_ascii=False) + "\n")
                self.process.stdin.flush()
                with selectors.DefaultSelector() as selector:
                    selector.register(self.process.stdout, selectors.EVENT_READ)
                    if not selector.select(timeout=15):
                        self._close_unlocked()
                        raise GeometryError("几何计算超时，任务未标记为通过，请稍后重试。")
                line = self.process.stdout.readline()
                if not line:
                    raise GeometryError("几何工具未能启动，请先在项目目录执行 npm ci。")
                response = json.loads(line)
                if not response.get("ok"):
                    raise GeometryError(response.get("error", "几何检查失败"))
                return response["result"]
            except (BrokenPipeError, OSError, json.JSONDecodeError) as exc:
                self._close_unlocked()
                raise GeometryError("几何工具连接中断，本次操作没有提交。") from exc

    def evaluate(self, params, *, repair=False, anchor=None):
        return self._request("evaluate", {"params": params, "repair": repair, "anchor": anchor})

    def evaluate_hexagon(self, params, *, repair=True, anchor=None, task_version=1):
        return self._request(
            "evaluate_hexagon",
            {"params": params, "repair": repair, "anchor": anchor, "task_version": task_version},
        )

    def audit_polygons(self, payload):
        return self._request("audit_polygons", payload)

    def evaluate_vector(self, payload):
        return self._request("evaluate_vector", payload)

    def _close_unlocked(self):
        if self.process:
            self.process.terminate()
            try:
                self.process.wait(timeout=2)
            except subprocess.TimeoutExpired:
                self.process.kill()
                self.process.wait(timeout=2)
            for stream in (self.process.stdin, self.process.stdout):
                if stream:
                    stream.close()
            self.process = None

    def close(self):
        with self.lock:
            self._close_unlocked()
