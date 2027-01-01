import assert from 'node:assert/strict';
import {createGateway,validateItems} from '../scripts/local-ai-gateway-10.mjs';
import fs from 'node:fs';
import path from 'node:path';
assert.throws(()=>validateItems({items:[{text:'سؤال',quote:'شاهد مختلق'}]},'نص عربي'));
assert.throws(()=>validateItems({items:[{text:'صفحة 42',quote:'نص عربي'}]},'نص عربي'));
const server=createGateway();await new Promise(r=>server.listen(0,'127.0.0.1',r));
const url='http://127.0.0.1:'+server.address().port+'/v1/suggest';
const headers={origin:'http://127.0.0.1:8765','content-type':'application/json'};
const results=[];
try{
  assert.equal((await fetch(url,{method:'POST',headers:{...headers,origin:'https://example.org'},body:'{}'})).status,403);
  assert.equal((await fetch(url,{method:'POST',headers,body:'{}'})).status,400);
  const source='تساعد القراءة على تنمية المعرفة. ويحافظ القارئ على كتبه بعناية. ويشارك زملاءه ما تعلمه من القصص.';
  for(const task of ['analysis','objectives','questions','answers','lesson','support','grading','summary']){
    const start=Date.now();
    const context={analysis:'السنة الأولى متوسط',objectives:'السنة الأولى متوسط',questions:'سؤال فهم مباشر',
      answers:'ما أثر القراءة؟',lesson:'فهم المكتوب، السنة الأولى متوسط',support:'الصعوبة في تحديد الفكرة الأساسية',
      grading:'السؤال ما أثر القراءة؟ إجابة المتعلم تنمي المعرفة. الشبكة نقطة واحدة لذكر تنمية المعرفة.',
      summary:'جملة واحدة'};
    const r=await fetch(url,{method:'POST',headers,body:JSON.stringify({task,source,context:context[task]})});
    const data=await r.json();results.push({task,status:r.status,ms:Date.now()-start,items:data.items||[],error:data.error||null});
    if(r.ok){assert.equal(data.needsTeacherReview,true);validateItems(data,source)}
  }
  console.log(JSON.stringify(results,null,2));
  if(process.env.MIDAD_EVIDENCE_DIR){fs.mkdirSync(process.env.MIDAD_EVIDENCE_DIR,{recursive:true});
    fs.writeFileSync(path.join(process.env.MIDAD_EVIDENCE_DIR,process.env.MIDAD_MODEL_LABEL||'local-ai-live.json'),JSON.stringify(results,null,2))}
  if(results.some(x=>x.status!==200))process.exitCode=1;
}finally{server.close()}
