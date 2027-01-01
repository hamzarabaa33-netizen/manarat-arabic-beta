const test = require('node:test');
const assert = require('node:assert/strict');
const S = require('../midad-storage.js');
class Store {
  constructor(values = {}) { this.values = new Map(Object.entries(values)); }
  get length() { return this.values.size; }
  key(i) { return [...this.values.keys()][i] ?? null; }
  getItem(k) { return this.values.get(k) ?? null; }
  setItem(k,v) { this.values.set(k,String(v)); }
  removeItem(k) { this.values.delete(k); }
}
function stores(initial = []) {
  let items = structuredClone(initial), pending = null;
  return {
    books: { all: async () => structuredClone(items),
      put: async xs => { for (const x of xs) items.push(structuredClone(x)); },
      replace: async xs => { items = structuredClone(xs); } },
    log: { get: async () => pending, put: async x => { pending = structuredClone(x); },
      clear: async () => { pending = null; } }
  };
}
test('legacy exam copied without changing the original or overwriting a newer draft', () => {
  const raw = JSON.stringify({ data:{level:'الرابعة'}, paper:'<p>نص</p>', correction:'', skills:[], output:true });
  const s = new Store({ [S.legacy]:raw });
  assert.equal(S.migrateExam(s),'copied');
  assert.equal(s.getItem(S.legacy),raw);
  assert.equal(s.getItem(S.exam),raw);
  s.setItem(S.exam,'new'); assert.equal(S.migrateExam(s),'exists');
  assert.equal(s.getItem(S.exam),'new');
});
test('invalid or quota-blocked legacy remains intact', () => {
  const s = new Store({ [S.legacy]:'{bad' });
  assert.equal(S.migrateExam(s),'invalid');
  s.setItem(S.legacy,JSON.stringify({paper:'نص'}));
  s.setItem = () => { throw Error('quota'); };
  assert.equal(S.migrateExam(s),'blocked');
  assert.ok(s.getItem(S.legacy));
});
test('backup validates checksum and merges without overwriting', async () => {
  const src = new Store({'almanara-v02-saves':'[1]','manara_exam_bank_v024':'[2]','other-app':'private'});
  const a = stores([{id:'book1',title:'كتاب'}]);
  const file = await S.backup(src,a.books);
  assert.equal(file.data.local['other-app'],undefined);
  const dst = new Store({'almanara-v02-saves':'[3]'}), b = stores([{id:'book1',title:'قديم'}]);
  assert.deepEqual(await S.restore(file,dst,b.books,b.log),{keys:1,books:0});
  assert.equal(dst.getItem('almanara-v02-saves'),'[3]');
  assert.equal((await b.books.all())[0].title,'قديم');
  file.data.local['manara_exam_bank_v024']='[9]';
  await assert.rejects(S.validate(file),/بصمة/);
});
test('failed import rolls back local changes and books', async () => {
  const a=stores([{id:'new'}]), source=new Store({'almanara-v02-saves':'[1]'});
  const file=await S.backup(source,a.books), dst=new Store({'almanara-v04-multimemo-draft':'old'});
  const b=stores([{id:'old'}]); b.books.put=async () => { throw Error('quota'); };
  await assert.rejects(S.restore(file,dst,b.books,b.log),/quota/);
  assert.equal(dst.getItem('almanara-v02-saves'),null);
  assert.equal(dst.getItem('almanara-v04-multimemo-draft'),'old');
  assert.deepEqual(await b.books.all(),[{id:'old'}]);
  assert.equal(await b.log.get(),null);
});
test('interrupted import can be recovered on next launch', async () => {
  const s=new Store({'manara_exam_docs_v024':'partial'}), b=stores([{id:'partial'}]);
  await b.log.put({before:{local:{'manara_exam_docs_v024':null},books:[{id:'original'}]}});
  assert.equal(await S.recover(s,b.books,b.log),true);
  assert.equal(s.getItem('manara_exam_docs_v024'),null);
  assert.deepEqual(await b.books.all(),[{id:'original'}]);
});

test('restore preview counts collisions, cancellation leaves both stores untouched',async()=>{
  const target=new Store({'midad-existing':'local'});
  const {books,log}=stores([{id:'a'}]);
  const file=await S.backup(new Store({'midad-existing':'old','midad-new':'new'}),
    stores([{id:'a'},{id:'b'},{id:'b'}]).books);
  const result=await S.restore(file,target,books,log,plan=>{
    assert.deepEqual(plan,{keys:1,books:1,skippedKeys:1,skippedBooks:2});
    return false;
  });
  assert.equal(result,null);
  assert.equal(target.length,1);
  assert.equal(target.getItem('midad-existing'),'local');
  assert.deepEqual(await books.all(),[{id:'a'}]);
  assert.equal(await log.get(),null);
  assert.deepEqual(await S.restore(file,target,books,log,()=>true),{keys:1,books:1});
  assert.equal(target.getItem('midad-existing'),'local');
  assert.deepEqual(await books.all(),[{id:'a'},{id:'b'}]);
});
