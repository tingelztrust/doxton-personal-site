import json,re
from pathlib import Path

def needs_baseline(expected,actual,applied,name):
    if not actual or name in applied:return False
    missing=set(expected)-set(actual)
    if missing:raise RuntimeError('Refusing to adopt an unknown database schema; missing: '+', '.join(sorted(missing)[:10]))
    return True

def migrate_schema(state,compose,root):
    def query(sql):
        result=compose(state,'exec','-T','postgres','psql','-X','-v','ON_ERROR_STOP=1','-U','site','-d','site','-Atc',sql,capture_output=True,text=True)
        return result.stdout.strip()
    directory=root/'apps/cms/src/migrations'
    baseline=next(directory.glob('*_baseline.json'))
    name=baseline.stem
    if not re.fullmatch(r'[a-zA-Z0-9_]+',name):raise RuntimeError('Invalid migration name')
    snapshot=json.loads(baseline.read_text())
    expected={table['name']+'.'+column['name'] for table in snapshot['tables'].values() for column in table['columns'].values()}
    actual=set(json.loads(query("SELECT coalesce(json_agg(table_name||'.'||column_name),'[]') FROM information_schema.columns WHERE table_schema='public'")))
    rows=json.loads(query("SELECT coalesce(json_agg(t),'[]') FROM (SELECT name,batch FROM payload_migrations) t")) if 'payload_migrations.name' in actual else []
    applied=[row['name'] for row in rows if row['batch']!=-1]
    adopt=needs_baseline(expected,actual,applied,name)
    if adopt or any(row['batch']==-1 for row in rows):
        missing=expected-actual
        if missing:raise RuntimeError('Legacy database baseline validation failed')
        statement="BEGIN; SELECT pg_advisory_xact_lock(739145810); "
        if adopt:statement+="INSERT INTO payload_migrations(name,batch) VALUES ('"+name+"',0); "
        statement+="DELETE FROM payload_migrations WHERE batch=-1; COMMIT;"
        query(statement)
        print('Existing schema matched the complete legacy baseline; content preserved.')
    compose(state,'run','--rm','--no-deps','-e','INIT_EMPTY_DATABASE=0','cms','node','--import=tsx/esm','/app/scripts/migrate.ts')
