"""Non-secret public configuration and explicit model credentials."""
from dataclasses import dataclass, field
from importlib import metadata
import os
from urllib.parse import urlsplit


def framework_status():
    try:
        return {"installed": True, "version": metadata.version("openjiuwen")}
    except metadata.PackageNotFoundError:
        return {"installed": False, "version": None}


@dataclass(frozen=True)
class ModelSettings:
    api_base: str = ""
    api_key: str = field(default="", repr=False)
    model: str = ""
    auth_mode: str = "api_key"
    default_mode: str = "rules"
    timeout: float = 180
    task_timeout: float = 230
    fixture: bool = False  # Only supplied directly by protocol tests, never enabled by environment.

    @classmethod
    def from_env(cls):
        return cls(api_base=os.getenv("WENZAO_BASE_URL", "").strip(), api_key=os.getenv("WENZAO_API_KEY", "").strip(),
                   model=os.getenv("WENZAO_MODEL", "").strip(), auth_mode=os.getenv("WENZAO_AUTH_MODE", "api_key"),
                   default_mode=os.getenv("WENZAO_MODE", "rules"), timeout=180, task_timeout=230)

    def problem(self):
        if not self.api_base or not self.model:
            return "在本地 .env 配置 WENZAO_BASE_URL、WENZAO_MODEL 和认证信息后，可启用 Agent。"
        url = urlsplit(self.api_base)
        if url.scheme not in {"https", "http"} or not url.hostname or url.username or url.password or url.query or url.fragment:
            return "模型地址须为不含用户名、密码或查询参数的 HTTP(S) 接口地址。"
        local = url.hostname in {"localhost", "127.0.0.1", "::1"}
        if not local and url.scheme != "https":
            return "远程模型接口须使用 HTTPS。"
        if self.auth_mode not in {"api_key", "none"}:
            return "WENZAO_AUTH_MODE 只支持 api_key 或 none。"
        if self.auth_mode == "none" and not local:
            return "无密钥模式目前仅支持本机模型服务。"
        if self.auth_mode == "api_key" and not self.api_key:
            return "请在本地 .env 配置 WENZAO_API_KEY；密钥不会显示在网页上。"
        if not framework_status()["installed"]:
            return "请先安装 requirements-agent.txt 中的 openJiuwen 依赖。"
        return None

    @property
    def configured(self):
        return self.problem() is None

    def selected_mode(self):
        if self.default_mode == "auto":
            return "openjiuwen" if self.configured else "rules"
        return "openjiuwen" if self.default_mode == "openjiuwen" else "rules"

