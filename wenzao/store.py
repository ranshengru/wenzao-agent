import json
import os
from pathlib import Path
import re
import tempfile
import threading


class TaskStore:
    def __init__(self, directory):
        self.directory = Path(directory)
        self.directory.mkdir(parents=True, exist_ok=True)
        self.lock = threading.RLock()

    def _path(self, task_id):
        if not re.fullmatch(r"[0-9a-f]{32}", task_id):
            raise KeyError(task_id)
        return self.directory / f"{task_id}.json"

    def load(self, task_id):
        with self.lock:
            path = self._path(task_id)
            if not path.is_file():
                raise KeyError(task_id)
            return json.loads(path.read_text(encoding="utf-8"))

    def save(self, task):
        with self.lock:
            path = self._path(task["id"])
            fd, temporary = tempfile.mkstemp(prefix=".task-", dir=self.directory)
            try:
                with os.fdopen(fd, "w", encoding="utf-8") as output:
                    json.dump(task, output, ensure_ascii=False)
                    output.flush()
                    os.fsync(output.fileno())
                os.replace(temporary, path)
            finally:
                if os.path.exists(temporary):
                    os.unlink(temporary)

    def delete(self, task_id):
        with self.lock:
            path = self._path(task_id)
            if not path.is_file():
                raise KeyError(task_id)
            path.unlink()

    def list_by_product(self, product_type: str, limit: int = 30, client_id: str | None = None):
        with self.lock:
            items = []
            for p in self.directory.glob("*.json"):
                if not re.fullmatch(r"[0-9a-f]{32}", p.stem):
                    continue
                try:
                    data = json.loads(p.read_text(encoding="utf-8"))
                except Exception:
                    continue
                if data.get("product_type") != product_type:
                    continue
                if client_id and data.get("client_id") != client_id:
                    continue
                items.append(data)
            items.sort(key=lambda d: d.get("updated_at") or d.get("created_at") or "", reverse=True)
            return items[:limit]
