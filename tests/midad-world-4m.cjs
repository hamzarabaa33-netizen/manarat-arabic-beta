const assert=require('node:assert/strict');
const {chromium}=require('playwright');
const {serve}=require('./local-server.cjs');
const path=require('node:path');
const fs=require('node:fs');
async function main(){
  const {server,url}=await serve();
  let browser;
  try{
    browser=await chromium.launch({executablePath:process.env.CHROME_PATH});
    const p=await browser.newPage({serviceWorkers:'block'});
    const errors=[];
    p.on('pageerror',e=>errors.push(e.message));
    p.setDefaultTimeout(9000);
    await p.route('**/*',r=>r.request().url().startsWith(url+'/')?r.continue():r.abort());
    await p.goto(url+'/#memo');
    const f=p.frameLocator('iframe.frame:not([hidden])');
    const choose=(id,v)=>f.locator('#'+id).selectOption(v);
    await choose('levelSelect','4m');
    await choose('segmentSelect','4');
    const options=await f.locator('#contentSelect option[value^="world4-"]').evaluateAll(nodes=>nodes.map(o=>o.value));
    assert.equal(new Set(options).size,19);
    const out=process.env.MIDAD_WORLD_OUT;
    if(out)fs.mkdirSync(out,{recursive:true});
    const titles=[];
    for(const [i,id] of options.entries()){
      await choose('contentSelect',id);
      await f.locator('#generateBtn').click();
      const state=await f.locator('#paper').evaluate(el=>el.ownerDocument.defaultView.ALMANARA_GET_STATE());
      assert.equal(state.sourceType,'world4');
      assert.ok(state.rows.length===3&&state.rows.every(r=>r.length===4));
      assert.ok(!JSON.stringify(state.rows).includes('undefined'));
      assert.ok(state.rows[1][1].some(s=>s.startsWith('دعم د')));
      assert.ok(state.rows[1][1].some(s=>s.startsWith('دعم ج')));
      titles.push(state.title);
      await p.locator('#memoSave').click();
      if(out){
        for(const [button,ext] of [['exportWord','docx'],['exportPdf','pdf']]){
          const event=p.waitForEvent('download',{timeout:16000});
          await f.locator('#'+button).click();
          const dl=await event;
          await dl.saveAs(path.join(out,String(i+1).padStart(2,'0')+'.'+ext));
        }
      }
      console.log(i+1,state.title);
    }
    assert.equal(new Set(titles).size,19);
    if(out)fs.writeFileSync(path.join(out,'titles.json'),JSON.stringify(titles));
    await choose('levelSelect','3m');
    assert.equal(await f.locator('#contentSelect option[value^="world4-"]').count(),0);
    await p.reload();
    await f.locator('#paper').waitFor();
    const saved=await p.evaluate(()=>JSON.parse(localStorage.getItem('almanara-v02-saves')));
    assert.equal(saved.filter(x=>x.state.sourceType==='world4').length,19);
    assert.deepEqual(errors,[]);
    console.log('PASS');
  }finally{await browser?.close();server.close()}
}
main().catch(e=>{console.error(e);process.exitCode=1});
