const fs=require('node:fs'),path=require('node:path'),cp=require('node:child_process');
const files=fs.readdirSync(__dirname).filter(f=>f.endsWith('.test.cjs')||(f.endsWith('_test.cjs')&&!f.startsWith('pw'))).map(f=>path.join(__dirname,f));
const r=cp.spawnSync(process.execPath,['--test',...files],{stdio:'inherit'});process.exit(r.status??1);
