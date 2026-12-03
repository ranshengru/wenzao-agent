"""Build and verify local creative or DEMO ZIPs without publishing anything."""
from datetime import datetime, timezone, timedelta
import argparse
from pathlib import Path
import hashlib
import io
import json
import zipfile

from dotenv import dotenv_values

ROOT=Path(__file__).resolve().parents[1]
TOP_FILES={"README.md","THIRD_PARTY.md","VALIDATION.md","LICENSE","NOTICE",".env.example",".gitignore",
           "package.json","package-lock.json","requirements.txt","requirements-test.txt","requirements-agent.txt","requirements-lock.txt","requirements-video.txt","启动纹造智作.command"}
FOLDERS={"wenzao","geometry","web","tools","tests","docs","evidence"}
OMIT={".git",".data",".venv","node_modules","__pycache__",".pytest_cache","logs",".build"}
SUFFIXES={".py",".js",".mjs",".html",".css",".json",".md",".txt",".csv",".jpg",".png",".svg"}


def source_files():
    for path in sorted(ROOT.rglob("*")):
        if path.is_symlink() or not path.is_file():continue
        relative=path.relative_to(ROOT)
        if any(part in OMIT for part in relative.parts):continue
        if len(relative.parts)==1:
            if relative.name in TOP_FILES:yield path
        elif relative.parts[0] in FOLDERS and path.suffix in SUFFIXES:
            yield path


def check_payload(name,data,secrets):
    for secret in secrets:
        if secret in data:raise ValueError("Local model credential detected; packaging aborted without disclosure.")
    if name.endswith('.pptx'):
        with zipfile.ZipFile(io.BytesIO(data)) as ppt:
            for part in ppt.namelist():
                if part.endswith('.xml'):
                    check_payload(part,ppt.read(part),secrets)


def main():
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--stage',choices=['creative','demo'],default='creative')
    stage=parser.parse_args().stage
    ppt=ROOT/("submission/纹造智作_猫猫队_创意方案.pptx" if stage=='creative' else "submission/纹造智作_猫猫队_答辩方案.pptx")
    intro=ROOT/"submission/提交说明.md"
    if not ppt.is_file() or not intro.is_file():raise ValueError("Creative PPT or submission notes missing.")
    config=dotenv_values(ROOT/'.env') if (ROOT/'.env').exists() else {}
    secrets=[str(value).encode() for key,value in config.items() if value and any(marker in key.upper() for marker in ['KEY','TOKEN','SECRET','PASSWORD']) and len(str(value))>=8]
    presentation_folder="01_创意方案/" if stage=='creative' else "01_答辩方案/"
    payloads={presentation_folder+ppt.name:ppt.read_bytes(),"提交说明.md":intro.read_bytes()}
    if stage=='demo':
        video=ROOT/'submission/纹造智作_猫猫队_演示视频.mp4'
        subtitles=video.with_suffix('.srt')
        report_path=ROOT/'evidence/demo-video-report.json'
        report=json.loads(report_path.read_text())
        if not 0<report.get('actual_duration_seconds',0)<180 or report.get('decode_check')!='passed':
            raise ValueError('Demo video duration or decoding has not passed verification.')
        if hashlib.sha256(video.read_bytes()).hexdigest()!=report['sha256']['video']:
            raise ValueError('Demo video has changed since verification.')
        if hashlib.sha256(subtitles.read_bytes()).hexdigest()!=report['sha256']['subtitles']:
            raise ValueError('Demo subtitles have changed since verification.')
        payloads['02_演示视频/'+video.name]=video.read_bytes()
        payloads['02_演示视频/'+subtitles.name]=subtitles.read_bytes()
        for document in ['TECHNICAL_REPORT.md','CONTRIBUTIONS.md']:
            payloads['03_项目文档/'+document]=(ROOT/'docs'/document).read_bytes()
    source_folder='02_项目源码/' if stage=='creative' else '04_项目源码/'
    for path in source_files():payloads[source_folder+path.relative_to(ROOT).as_posix()]=path.read_bytes()
    for name,data in payloads.items():check_payload(name,data,secrets)
    manifest={"stage":stage,"team":"猫猫队","project":"纹造智作","version":"0.2.0",
              "created_at":datetime.now(timezone(timedelta(hours=8))).isoformat(),
              "notice":"Local attachment only. No website upload, identity verification, publication, physical fabrication, or organizer eligibility confirmation is implied.",
              "files":[{"path":name,"bytes":len(data),"sha256":hashlib.sha256(data).hexdigest()} for name,data in sorted(payloads.items())]}
    rehearsal_path=ROOT/'evidence/package-rehearsal.json'
    runtime_match=None
    if rehearsal_path.is_file():
        rehearsal=json.loads(rehearsal_path.read_text())
        runtime_match=rehearsal.get('result')=='passed' and bool(rehearsal.get('runtime_sources')) and all(
            (ROOT/item['path']).is_file() and hashlib.sha256((ROOT/item['path']).read_bytes()).hexdigest()==item['sha256']
            for item in rehearsal.get('runtime_sources',[]))
    manifest['rehearsed_runtime_sources_unchanged']=runtime_match
    payloads["MANIFEST.json"]=json.dumps(manifest,ensure_ascii=False,indent=2).encode()
    target=ROOT/('submission/openJiuwen创新大赛创意作品_猫猫队.zip' if stage=='creative' else 'submission/【openJiuwen创新大赛DEMO作品】猫猫队.zip')
    temporary=target.with_suffix('.zip.tmp')
    with zipfile.ZipFile(temporary,'w',zipfile.ZIP_DEFLATED) as archive:
        for name,data in sorted(payloads.items()):archive.writestr(name,data)
    if temporary.stat().st_size>500_000_000:raise ValueError("Archive exceeds conservative 500MB limit.")
    with zipfile.ZipFile(temporary) as archive:
        if archive.testzip():raise ValueError("Archive CRC failed.")
        for item in manifest['files']:
            if hashlib.sha256(archive.read(item['path'])).hexdigest()!=item['sha256']:raise ValueError("Archive content digest mismatch.")
        if any(Path(name).name=='.env' for name in archive.namelist()):raise ValueError("Private environment file included.")
    temporary.replace(target)
    report={"stage":stage,"file":target.name,"bytes":target.stat().st_size,"sha256":hashlib.sha256(target.read_bytes()).hexdigest(),
            "members":len(payloads),"secret_scan":"passed","private_directories_excluded":True,
            "rehearsed_runtime_sources_unchanged":runtime_match,"uploaded":False}
    report_name='package-report.json' if stage=='creative' else 'demo-package-report.json'
    (ROOT/'submission'/report_name).write_text(json.dumps(report,ensure_ascii=False,indent=2)+'\n')
    print(json.dumps(report,ensure_ascii=False))


if __name__=='__main__':main()
