/* Midad recovery helpers. Legacy keys remain readable and are never removed by migration. */
(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.MidadStorage = api;
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';
  const legacy = 'almanara_exam_lab_v023_qa';
  const exam = 'midad_exam_lab_v026_qa';
  const projectKey = key => /^(almanara[-_]|manara[-_]|midad[-_])/.test(key) &&
    !/(token|secret|password|api[-_]?key)/i.test(key) &&
    !/(storage-probe|print_job|source-handoff|source_handoff)/i.test(key);
  function entries(storage) {
    const result = {};
    for (let i = 0; i < storage.length; i++) {
      const key = storage.key(i);
      if (key && projectKey(key)) result[key] = storage.getItem(key);
    }
    return result;
  }
  function validExam(x) {
    return !!x && typeof x === 'object' && !Array.isArray(x) &&
      (typeof x.paper === 'string' || typeof x.request === 'string') &&
      (x.paper === undefined || typeof x.paper === 'string') &&
      (x.correction === undefined || typeof x.correction === 'string') &&
      (x.skills === undefined || Array.isArray(x.skills));
  }
  function migrateExam(storage) {
    if (storage.getItem(exam) !== null) return 'exists';
    const raw = storage.getItem(legacy);
    if (!raw) return 'empty';
    let data;
    try { data = JSON.parse(raw); } catch { return 'invalid'; }
    if (!validExam(data)) return 'invalid';
    // One atomic localStorage write. The original is retained even on quota failure.
    try { storage.setItem(exam, raw); return 'copied'; }
    catch { return 'blocked'; }
  }
  function database(name, store, mode, action) {
    return new Promise((resolve, reject) => {
      const req = indexedDB.open(name, 1);
      req.onupgradeneeded = () => {
        if (!req.result.objectStoreNames.contains(store))
          req.result.createObjectStore(store, { keyPath: 'id' });
      };
      req.onerror = () => reject(req.error);
      req.onblocked = () => reject(Error('قاعدة البيانات مشغولة'));
      req.onsuccess = () => {
        const db = req.result;
        try {
          const tx = db.transaction(store, mode);
          const result = action(tx.objectStore(store));
          tx.oncomplete = () => { db.close(); resolve(result && result.result); };
          tx.onerror = tx.onabort = () => { db.close(); reject(tx.error || Error('تعذر حفظ قاعدة البيانات')); };
        } catch (e) { db.close(); reject(e); }
      };
    });
  }
  const booksDb = (mode, fn) => database('almanara-private-books-v1', 'books', mode, fn);
  const journalDb = (mode, fn) => database('midad-recovery-v1', 'journal', mode, fn);
  const books = {
    all: () => booksDb('readonly', s => s.getAll()),
    put: items => booksDb('readwrite', s => { for (const item of items) s.put(item); }),
    replace: items => booksDb('readwrite', s => { s.clear(); for (const item of items) s.put(item); })
  };
  const journal = {
    get: () => journalDb('readonly', s => s.get('pending')),
    put: value => journalDb('readwrite', s => s.put({ ...value, id: 'pending' })),
    clear: () => journalDb('readwrite', s => s.delete('pending'))
  };
  async function digest(data) {
    const bytes = new TextEncoder().encode(JSON.stringify(data));
    const hash = await crypto.subtle.digest('SHA-256', bytes);
    return Array.from(new Uint8Array(hash), b => b.toString(16).padStart(2, '0')).join('');
  }
  async function backup(storage, bookStore = books) {
    const data = { local: entries(storage), books: await bookStore.all() };
    return { format: 'midad-backup-v1', created: new Date().toISOString(), data, sha256: await digest(data) };
  }
  async function validate(file) {
    if (!file || file.format !== 'midad-backup-v1' || !file.data ||
        !file.data.local || typeof file.data.local !== 'object' || Array.isArray(file.data.local) ||
        !Array.isArray(file.data.books) || file.data.books.length > 10000)
      throw Error('صيغة النسخة غير مدعومة');
    for (const [key, value] of Object.entries(file.data.local))
      if (!projectKey(key) || typeof value !== 'string' || value.length > 10000000)
        throw Error('مفتاح أو قيمة غير صالحة');
    if (file.data.books.some(b => !b || (typeof b.id !== 'string' && typeof b.id !== 'number')))
      throw Error('سجل كتاب غير صالح');
    if (await digest(file.data) !== file.sha256) throw Error('بصمة النسخة غير مطابقة');
    return file.data;
  }
  async function recover(storage, bookStore = books, log = journal) {
    const pending = await log.get();
    if (!pending) return false;
    for (const [key, value] of Object.entries(pending.before.local)) {
      if (value === null) storage.removeItem(key); else storage.setItem(key, value);
    }
    await bookStore.replace(pending.before.books);
    await log.clear();
    return true;
  }
  // Merge only missing keys and book IDs. Existing work wins on collisions.
  async function planRestore(file, storage, bookStore = books, log = journal) {
    const data = await validate(file);
    if (await log.get()) throw Error('توجد عملية استعادة معلقة. استرجع الحالة السابقة أولًا.');
    const changes = Object.entries(data.local).filter(([k]) => storage.getItem(k) === null);
    const oldBooks = await bookStore.all();
    const ids = new Set(oldBooks.map(b => b.id));
    const newBooks = data.books.filter(b => { if (ids.has(b.id)) return false; ids.add(b.id); return true; });
    return {changes, oldBooks, newBooks};
  }
  async function restore(file, storage, bookStore = books, log = journal, approve) {
    const {changes, oldBooks, newBooks} = await planRestore(file, storage, bookStore, log);
    if (approve && !approve({
      keys: changes.length, books: newBooks.length,
      skippedKeys: Object.keys(file.data.local).length - changes.length,
      skippedBooks: file.data.books.length - newBooks.length
    })) return null;
    if (!changes.length && !newBooks.length) return {keys:0, books:0};
    const before = { local: Object.fromEntries(changes.map(([k]) => [k, null])), books: oldBooks };
    await log.put({ before });
    try {
      for (const [key, value] of changes) storage.setItem(key, value);
      await bookStore.put(newBooks);
      await log.clear();
      return { keys: changes.length, books: newBooks.length };
    } catch (e) {
      try { await recover(storage, bookStore, log); }
      catch { throw Error('تعذر التراجع الكامل. احتُفظ بسجل الاسترداد؛ أعد المحاولة.'); }
      throw e;
    }
  }
  return { legacy, exam, projectKey, entries, validExam, migrateExam, books, journal,
    digest, backup, validate, restore, recover };
});
