"""Inventory source provenance and installed dependency metadata; not a legal ruling."""
from importlib import metadata
from pathlib import Path
import hashlib
import json

ROOT=Path(__file__).resolve().parents[1]
OMIT={"__pycache__",".pytest_cache","node_modules",".venv",".git"}


def main():
    sources=[]
    for directory in ("wenzao","geometry","web","tools","tests"):
        for path in sorted((ROOT/directory).rglob("*")):
            if not path.is_file() or path.is_symlink() or any(part in OMIT for part in path.parts) or path.suffix not in {".py",".js",".mjs",".css",".html"}:
                continue
            relative=path.relative_to(ROOT).as_posix()
            category="existing_user_supplied_geometry" if relative=="geometry/core.js" else ("tests" if directory=="tests" else "new_application_or_tool_code")
            data=path.read_bytes()
            sources.append({"file":relative,"category":category,"nonblank_lines":sum(bool(line.strip()) for line in data.decode().splitlines()),"sha256":hashlib.sha256(data).hexdigest()})
    packages=[]
    for distribution in metadata.distributions():
        item=distribution.metadata
        classifiers=[value for value in item.get_all("Classifier",[]) if value.startswith("License ::")]
        packages.append({"name":item.get("Name"),"version":distribution.version,
                         "license_expression":item.get("License-Expression"),"license_metadata":(item.get("License") or "")[:200],
                         "license_classifiers":classifiers,"project_urls":item.get_all("Project-URL",[])})
    report={"source_inventory":sources,"installed_python_packages":sorted(packages,key=lambda x:(x['name'] or '').lower()),
            "node_dependencies":"Exact packages and upstream license declarations are recorded in package-lock.json.",
            "interpretation":"Nonblank source lines are an inventory, not the competition definition of effective code. External SDKs and installed libraries are not embedded source; their competition accounting remains subject to organizer clarification. Existing geometry reuse and AI assistance are disclosed separately."}
    (ROOT/"docs/SOURCE_AND_DEPENDENCY_INVENTORY.json").write_text(json.dumps(report,ensure_ascii=False,indent=2)+"\n")
    print(json.dumps({"source_files":len(sources),"installed_python_packages":len(packages),"official_30_percent_ruling":"not_asserted"}))


if __name__=="__main__":main()
