// Read-only inventory of literal project storage names in the root application files.
const fs=require('node:fs');
const files=fs.readdirSync('.').filter(f=>/\.(html|js)$/.test(f)&&!f.startsWith('midad-precache'));
const keys=new Map();
for(const f of files){
 const s=fs.readFileSync(f,'utf8');
 for(const m of s.matchAll(/["']((?:almanara|manara|midad)[-_][A-Za-z0-9_-]+)["']/g)){
  if(!keys.has(m[1]))keys.set(m[1],new Set());
  keys.get(m[1]).add(f);
 }
}
for(const [key,files] of [...keys].sort(([a],[b])=>a.localeCompare(b)))
 console.log(key+'  '+[...files].join(', '));
