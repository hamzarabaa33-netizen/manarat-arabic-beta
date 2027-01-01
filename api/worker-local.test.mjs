import test from 'node:test';
import assert from 'node:assert/strict';
import {createLocalWorker} from '../scripts/worker-local-06.mjs';

test('local HTTP worker accepts loopback, rejects remote origins and stays unconfigured',async()=>{
  const clientFetch=globalThis.fetch;
  globalThis.fetch=()=>{throw Error('External model access is disabled in this test')};
  const server=createLocalWorker();
  await new Promise(r=>server.listen(0,'127.0.0.1',r));
  const url='http://127.0.0.1:'+server.address().port;
  try{
    const origin='http://127.0.0.1:8765';
    const health=await clientFetch(url+'/health',{headers:{Origin:origin}});
    assert.equal(health.status,200);assert.equal((await health.json()).configured,false);
    assert.equal(health.headers.get('access-control-allow-origin'),origin);
    const preflight=await clientFetch(url+'/grade',{method:'OPTIONS',headers:{Origin:origin}});
    assert.equal(preflight.status,204);
    const denied=await clientFetch(url+'/grade',{method:'POST',headers:{Origin:'https://example.com'}});
    assert.equal(denied.status,403);
    const inactive=await clientFetch(url+'/grade',{method:'POST',headers:{Origin:origin}});
    assert.equal(inactive.status,503);
  }finally{globalThis.fetch=clientFetch;await new Promise(r=>server.close(r))}
});
