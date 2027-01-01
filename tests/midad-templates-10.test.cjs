const test=require('node:test'),assert=require('node:assert/strict');
const {rows,kinds}=require('../midad-templates-10.js');
test('domain activities and strategies remain distinct',()=>{
  assert.equal(kinds.length,6);
  const signatures=new Set();
  for(const kind of kinds){
    const result=rows(kind,'عنوان تجريبي','سند اصطناعي');
    assert.equal(result.length,3);assert.ok(result.flat(2).includes('سند اصطناعي')||
      JSON.stringify(result).includes('سند اصطناعي'));
    signatures.add(JSON.stringify(result[1][1]));
  }
  assert.equal(signatures.size,kinds.length);
  assert.equal(rows('oral','عنوان',''),null);
});
