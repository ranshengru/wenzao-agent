"""Small, explicitly real-model scenarios; run manually, consumes configured quota."""
from datetime import datetime, timezone
import json
from pathlib import Path
import sys

ROOT=Path(__file__).resolve().parents[1]
sys.path.insert(0,str(ROOT))
from fastapi.testclient import TestClient
from wenzao.server import create_app
from wenzao.settings import ModelSettings


def main():
    settings=ModelSettings.from_env()
    if not settings.configured:
        print('Real model is not configured; no scenarios were run.')
        return 2
    rows=[]
    with TestClient(create_app(ROOT/'.data/live-scenarios',settings)) as client:
        descriptions=[('natural_cloud','希望像云一样流动的纹样，简单一些，手工剪，连接处粗一些'),
                      ('protected_flower','我要团花纹样，中心图案必须原样保留，连接处3毫米')]
        protected_id=None
        for name,brief in descriptions:
            response=client.post('/api/tasks',json={'request':brief,'execution_mode':'openjiuwen'})
            if response.status_code!=201:
                rows.append({'case':name,'http_status':response.status_code,'matched':False})
                continue
            task=response.json()
            actual_model=task.get('agent',{}).get('verified_live_model') is True
            matched=actual_model and ((task['status']=='passed' and task['params']['pattern']=='cloud') if name=='natural_cloud' else (task['status']=='needs_confirmation' and task['params']['protect'] and task['analysis']['protected_unchanged']))
            if name=='protected_flower':protected_id=task['id']
            rows.append({'case':name,'matched':bool(matched),'task':task})
        if protected_id:
            response=client.post(f'/api/tasks/{protected_id}/revise',json={'unlock_protection':True})
            task=response.json()
            matched=response.status_code==200 and task['status']=='passed' and task['params']['protect'] is False and task['version']==2 and task.get('agent',{}).get('verified_live_model') is True
            rows.append({'case':'explicit_unlock_revision','matched':bool(matched),'task':task})
    report={'kind':'live_model_scenario_smoke','model':settings.model,'created_at':datetime.now(timezone.utc).isoformat(),
            'cases':len(rows),'matched':sum(row['matched'] for row in rows),'rows':rows,
            'notice':'Three authored scenario checks are not a held-out benchmark, a general success rate, a physical fabrication result, or a user-benefit study.'}
    (ROOT/'evidence/live-scenarios.json').write_text(json.dumps(report,ensure_ascii=False,indent=2)+'\n')
    print(json.dumps({'model':settings.model,'cases':report['cases'],'matched':report['matched'],
                      'results':[{'case':row['case'],'status':row.get('task',{}).get('status'),'matched':row['matched']} for row in rows]},ensure_ascii=False))
    return 0 if report['cases']==report['matched'] else 1


if __name__=='__main__':raise SystemExit(main())
