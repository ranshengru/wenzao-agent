import os
import uvicorn
from dotenv import load_dotenv
from .geometry import ROOT

load_dotenv(ROOT / ".env", override=False)
uvicorn.run("wenzao.server:app", host="127.0.0.1", port=int(os.environ.get("WENZAO_PORT", "8767")))
