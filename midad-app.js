/* Shared navigation over the existing editors. All document data stays on this origin. */
(() => {
  'use strict';
  const $=id=>document.getElementById(id), S=window.MidadStorage;
  const paths={
    dashboard:['لوحة القيادة','dashboard'], memo:['محرر المذكرات','memo','memo-editor.html'],
    exams:['الفروض والاختبارات','exam','exam-lab-v026.html'], print:['معاينة A4','print'],
    bank:['بنك الأسئلة','bank'], grade:['التصحيح الذكي','grade','correction-lab-v001.html'],
    resources:['المصادر والموارد','book','sources-library-v02.html'],
    schoolbooks:['فهرس كتب القراءة','book','schoolbooks-v022.html'],
    references:['الوثائق التربوية','book','pedagogical-references-v1.html'],
    archive:['الأرشيف والوثائق','archive'], library:['المكتبة الرقمية','folder','my-books.html'],
    studio:['الاستخراج والمساعد المحلي','spark','local-studio.html'],
    settings:['الإعدادات','settings'], splash:['شاشة البدء','spark']
  };
  const shapes={
    dashboard:'M3 3h7v7H3z M14 3h7v7h-7z M3 14h7v7H3z M14 14h7v7h-7z',
    memo:'M5 3h11l3 3v15H5z M8 9h8 M8 13h8 M8 17h5',
    exam:'M8 4h8v3H8z M7 6H4v15h16V6h-3 M8 11h8 M8 15h8',
    print:'M7 3h10v5H7z M6 16H3V9h18v7h-3 M7 14h10v7H7z',
    bank:'M4 5h13v15H4z M8 2h13v15 M8 9h5 M8 13h5',
    grade:'M4 4h16v16H4z M8 12l3 3 6-7',
    book:'M3 5q5-2 9 2v14q-4-4-9-2z M12 7q4-4 9-2v14q-5-2-9 2',
    archive:'M3 4h18v5H3z M5 9v12h14V9 M9 13h6',
    folder:'M3 6h7l2 3h9v11H3z',
    settings:'M12 3l3 2 3-1 2 3-1 3 2 2-2 3 1 3-3 2-3-1-2 2-3-2-3 1-2-3 1-3-2-2 2-3-1-3 3-2 3 1z M12 9a3 3 0 1 0 0 6 3 3 0 1 0 0-6',
    spark:'M12 2l2.5 7.5L22 12l-7.5 2.5L12 22l-2.5-7.5L2 12l7.5-2.5z',
    moon:'M20 15A9 9 0 0 1 9 4a9 9 0 1 0 11 11',
    menu:'M3 6h18 M3 12h18 M3 18h18',close:'M5 5l14 14 M19 5L5 19'
  };
  const svg=name=>'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.65" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="'+(shapes[name]||shapes.book)+'"/></svg>';
  const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const read=(key,fallback)=>{try{return JSON.parse(localStorage.getItem(key)||'null')??fallback}catch{return fallback}};
  const list=key=>{const x=read(key,[]);return Array.isArray(x)?x:[]};
  const save=(key,value)=>{try{localStorage.setItem(key,JSON.stringify(value));return true}catch{toast('تعذر الحفظ. تحقق من مساحة التخزين وصدّر نسخة احتياطية.');return false}};
  const uid=()=>crypto.randomUUID?.()||Date.now()+'-'+Math.random().toString(36).slice(2);
  let toastTimer;
  function toast(message){$('toast').textContent=message;$('toast').hidden=false;clearTimeout(toastTimer);toastTimer=setTimeout(()=>$('toast').hidden=true,4000)}
  function date(v){const d=new Date(v);return Number.isNaN(d.getTime())?'—':d.toLocaleDateString('ar-DZ')}
  function heading(title,desc,actions=''){return '<div class="page-heading"><div><div class="eyebrow">استوديو مداد</div><h1>'+esc(title)+'</h1><p>'+esc(desc)+'</p></div><div class="actions">'+actions+'</div></div>'}
  const link=(route,label,primary=false)=>'<a class="action '+(primary?'primary':'')+'" href="#'+route+'">'+esc(label)+'</a>';
  function modal(title,html){$('dialogTitle').textContent=title;$('dialogBody').innerHTML=html;$('dialog').showModal()}
  function download(name,data){const url=URL.createObjectURL(new Blob([JSON.stringify(data,null,2)],{type:'application/json'}));const a=document.createElement('a');a.href=url;a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(url),1000)}
  function fileInput(callback){const i=document.createElement('input');i.type='file';i.accept='.json,application/json';i.onchange=async()=>{try{if(i.files[0]){if(i.files[0].size>80*1024*1024)throw Error('الملف كبير جدًا');await callback(JSON.parse(await i.files[0].text()))}}catch(e){toast(e.message||'تعذر قراءة الملف')}};i.click()}
  const memoKey='almanara-v02-saves',docKey='manara_exam_docs_v024',bankKey='manara_exam_bank_v024',gradeKey='midad-correction-records-v1';
  const memos=()=>list(memoKey).filter(x=>x&&x.state);
  const docs=()=>list(docKey).filter(x=>x&&typeof x.title==='string');
  const bank=()=>list(bankKey).filter(x=>x&&typeof x.q==='string');
  const grades=()=>list(gradeKey);
  const settings=()=>read('almanara-v02-settings',{});
  const allFrames=new Map();
  let route='',bookCount=0,frameRequest=null;
  function memoAssistant(){
    let panel=$('memoAssist');if(panel)return;
    panel=document.createElement('aside');panel.id='memoAssist';panel.className='panel memo-assist';
    panel.innerHTML='<h2>مساعد مداد للمراجعة</h2><p>اختر خلية في المذكرة ثم أدرج اقتراحًا قابلًا للتعديل.</p>'+
      '<label class="field"><span>نوع الاقتراح</span><select id="assistKind"><option value="start">وضعية انطلاق</option><option value="build">بناء التعلمات</option><option value="review">تقويم تكويني</option></select></label>'+
      '<textarea id="assistText" rows="5"></textarea><button class="action primary" id="assistInsert">إدراج في الخلية المحددة</button>'+
      '<div class="assist-note">راجع الصياغة وملاءمتها للمستوى قبل اعتمادها.</div>';
    $('frames').append(panel);
    const prompts={start:'يستحضر المتعلم مكتسباته السابقة من خلال سؤال تمهيدي، ثم يناقش الإجابات مع زملائه.',
      build:'يقرأ المتعلم التعليمة، ويقترح حلًا معللًا، ثم يقارن خطواته بحلول زملائه.',
      review:'ينجز المتعلم نشاطًا فرديًا قصيرًا، ويتحقق الأستاذ من مدى تحقق الكفاءة المستهدفة.'};
    const update=()=>$('assistText').value=prompts[$('assistKind').value];
    $('assistKind').onchange=update;update();
    $('assistInsert').onclick=()=>{
      const d=allFrames.get('memo')?.contentDocument;
      const cell=d?._midadCell;
      if(!cell?.isConnected||cell.getAttribute('contenteditable')!=='true'){toast('حدد خلية قابلة للتحرير في المذكرة أولًا.');return}
      const value=$('assistText').value.trim();if(!value)return;
      cell.append(d.createElement('br'),d.createTextNode(value));
      cell.dispatchEvent(new Event('input',{bubbles:true}));toast('أُدرج الاقتراح في الخلية المحددة.');
    };
  }
  function nav(){
    $('navigation').innerHTML=Object.entries(paths).filter(([k])=>!['settings','splash','schoolbooks','references'].includes(k)).map(([k,[label,icon]])=>
      '<a class="nav-link '+(route===k||k==='resources'&&['schoolbooks','references'].includes(route)?'active':'')+'" href="#'+k+'" data-route="'+k+'"><span class="nav-icon">'+svg(icon)+'</span>'+label+'</a>').join('');
    document.querySelectorAll('.rail-bottom .nav-link').forEach(e=>e.classList.toggle('active',e.dataset.route===route));
    document.querySelectorAll('[data-icon]').forEach(e=>e.innerHTML=svg(e.dataset.icon));
    $('themeToggle').innerHTML=svg('moon');
  }
  function theme(value){
    const t=value==='dark'?'dark':'light';document.documentElement.dataset.theme=t;
    for(const f of allFrames.values())try{f.contentDocument.documentElement.dataset.midadTheme=t;
      if(f.title===paths.studio[0])f.contentDocument.documentElement.dataset.theme=t}catch{}
  }
  function profile(){const name=settings().teacher||'الأستاذ';$('teacherName').textContent=name;$('avatar').textContent=name.trim()[0]||'م'}
  function closeNav(){document.body.classList.remove('nav-open');$('menu').setAttribute('aria-expanded','false');$('scrim').hidden=true}
  async function refreshBooks(){try{bookCount=(await S.books.all()).length}catch{bookCount=0}}
  function recent(){
    return [...memos().map(x=>({id:x.id,title:x.state.title||'مذكرة بيداغوجية',level:x.state.level||'',date:x.date,type:'memo'})),
      ...docs().map(x=>({id:x.id,title:x.title,level:'',date:x.date,type:'exam'})),
      ...grades().map(x=>({id:x.id,title:x.examTitle||'محضر تصحيح',level:'',date:x.approvedAt,type:'grade'}))]
      .sort((a,b)=>new Date(b.date)-new Date(a.date));
  }
  const typeName={memo:'مذكرة',exam:'فرض أو اختبار',grade:'محضر تصحيح'};
  function rows(items){
    if(!items.length)return '<div class="empty">لا توجد وثائق محفوظة بعد. ابدأ بإنشاء مذكرة أو اختبار.</div>';
    return '<div class="table-wrap"><table><thead><tr><th>الوثيقة</th><th>النوع</th><th>المستوى</th><th>آخر حفظ</th><th>إجراء</th></tr></thead><tbody>'+
      items.map(x=>'<tr><td><strong>'+esc(x.title)+'</strong></td><td><span class="badge">'+typeName[x.type]+'</span></td><td>'+esc(x.level||'—')+'</td><td>'+date(x.date)+'</td><td><button class="btn open-doc" data-type="'+x.type+'" data-id="'+esc(x.id)+'">فتح</button></td></tr>').join('')+'</tbody></table></div>';
  }
  function dashboard(){
    const stats=[['المذكرات المحفوظة',memos().length,'memo','memo'],['الفروض والاختبارات',docs().length,'exam','exams'],['بنك الأسئلة',bank().length,'bank','bank'],['محاضر التصحيح',grades().length,'grade','grade']];
    $('native').innerHTML=heading('لوحة القيادة','مساحة عملك البيداغوجية، وكل وثائقك في مكان واحد.',link('memo','مذكرة جديدة',true)+link('exams','إعداد فرض أو اختبار'))+
      '<div class="stats">'+stats.map(([label,n,icon,r])=>'<a href="#'+r+'" class="stat"><div class="stat-top"><span>'+label+'</span><span class="card-icon">'+svg(icon)+'</span></div><strong>'+n.toLocaleString('ar-DZ')+'</strong><span class="muted">عرض التفاصيل ←</span></a>').join('')+'</div>'+
      '<div class="dashboard-grid"><section class="panel"><h2>آخر الوثائق المحفوظة</h2>'+rows(recent().slice(0,6))+'<div class="actions" style="margin-top:12px">'+link('archive','عرض الأرشيف')+'</div></section>'+
      '<section class="panel"><h2>وصول سريع</h2><a class="quick-link" href="#library">المكتبة الرقمية <span class="badge">'+bookCount+'</span></a><a class="quick-link" href="#resources">المصادر والموارد ←</a><a class="quick-link" href="#print">معاينة الطباعة ←</a><a class="quick-link" href="#settings">إعدادات الأستاذ ←</a></section></div>';
  }
  function searchable(value){
    return String(value).normalize('NFKC').replace(/[ـً-ْ]/g,'').trim().toLowerCase();
  }
  function bindSearch(prefix,selectId,render){
    const field=$(prefix+'Search'), select=$(selectId);
    field.type='search';
    field.setAttribute('aria-label',field.placeholder);
    select.setAttribute('aria-label',select.options[0].text);
    const clear=document.createElement('button'), count=document.createElement('span');
    clear.className='action';
    clear.textContent='مسح الفلاتر';
    count.className='badge';
    count.setAttribute('role','status');
    count.id=prefix+'Count';
    field.parentElement.append(clear,count);
    const refresh=()=>{
      clear.disabled=!field.value&&!select.value;
      render();
    };
    clear.onclick=()=>{field.value='';select.value='';refresh();field.focus()};
    field.oninput=select.onchange=refresh;
    refresh();
  }
  function archive(){
    $('native').innerHTML=heading('الوثائق المحفوظة والأرشيف','ابحث في النسخ المحلية وافتح الوثائق السابقة.')+
      '<section class="panel"><div class="filters"><input id="archiveSearch" placeholder="البحث في الوثائق"><select id="archiveType"><option value="">كل الأنواع</option><option value="memo">المذكرات</option><option value="exam">الفروض والاختبارات</option><option value="grade">محاضر التصحيح</option></select></div><div id="archiveRows"></div></section>';
    bindSearch('archive','archiveType',()=>{
      const q=searchable($('archiveSearch').value),t=$('archiveType').value;
      const all=recent();
      const matches=all.filter(x=>(!t||x.type===t)&&searchable([x.title,x.level].join(' ')).includes(q));
      $('archiveCount').textContent='الوثائق المطابقة '+matches.length+' من '+all.length;
      $('archiveRows').innerHTML=all.length&&!matches.length?'<div class="empty">لا توجد وثائق تطابق البحث. جرّب مسح الفلاتر.</div>':rows(matches);
    });
  }
  function bankPage(){
    $('native').innerHTML=heading('بنك الأسئلة','أسئلة الأستاذ المحفوظة مع الشواهد والإجابات.',
      '<button class="action" id="bankExport">تصدير البنك</button><button class="action" id="bankImport">استيراد</button><button class="action primary" id="bankAdd">إضافة سؤال</button>')+
      '<div class="filters"><input id="bankSearch" placeholder="السؤال أو الإجابة أو المورد"><select id="bankDomain"><option value="">كل المجالات</option><option>فهم</option><option>لغة</option><option>إدماج</option><option>أخرى</option></select></div><div class="tiles" id="bankList"></div>';
    const render=()=>{const q=searchable($('bankSearch').value),d=$('bankDomain').value;
      const all=bank();
      const xs=all.filter(x=>(!d||(x.domain||'أخرى')===d)&&searchable([x.q,x.skill,x.sourceTitle,x.answer].join(' ')).includes(q));
      $('bankCount').textContent='الأسئلة المطابقة '+xs.length+' من '+all.length;
      $('bankList').innerHTML=xs.length?xs.map(x=>'<article class="tile"><span class="badge">'+esc(x.domain||'أخرى')+'</span><h3>'+esc(x.q)+'</h3><p>'+esc(x.answer||'لا توجد إجابة مسجلة')+'</p><p>'+esc([x.skill,x.sourceTitle].filter(Boolean).join(' · '))+'</p><div class="actions"><button class="btn" data-bank="insert" data-id="'+esc(x.id)+'">إدراج في اختبار</button><button class="btn" data-bank="edit" data-id="'+esc(x.id)+'">تعديل</button><button class="btn" data-bank="delete" data-id="'+esc(x.id)+'">حذف</button></div></article>').join(''):'<div class="empty">لا توجد أسئلة مطابقة.</div>';};
    bindSearch('bank','bankDomain',render);
    $('bankAdd').onclick=()=>editQuestion();
    $('bankExport').onclick=()=>download('midad-question-bank.json',{format:'midad-bank-v1',questions:bank()});
    $('bankImport').onclick=()=>fileInput(async data=>{
      const xs=data.format==='midad-bank-v1'?data.questions:data.schema==='manara-exams-v024'?data.bank:null;
      if(!Array.isArray(xs)||xs.length>200||xs.some(x=>!x||typeof x.q!=='string'||x.q.trim().length<8||typeof x.id!=='string'))throw Error('ملف بنك غير صالح');
      if(!confirm('استيراد الأسئلة غير الموجودة مع الاحتفاظ بالأسئلة الحالية؟'))return;
      const old=bank(),ids=new Set(old.map(x=>x.id));const added=xs.filter(x=>{if(ids.has(x.id))return false;ids.add(x.id);return true});
      if(old.length+added.length>200)throw Error('يتجاوز البنك حد 200 سؤال');
      if(save(bankKey,[...old,...added])){render();toast('استُورد '+added.length+' سؤالًا')}});
    $('bankList').onclick=e=>{const b=e.target.closest('[data-bank]');if(!b)return;const x=bank().find(y=>String(y.id)===b.dataset.id);if(!x)return;
      if(b.dataset.bank==='edit')editQuestion(x);
      if(b.dataset.bank==='delete'&&confirm('حذف السؤال من البنك؟')){if(save(bankKey,bank().filter(y=>y.id!==x.id)))render()}
      if(b.dataset.bank==='insert'){frameRequest={type:'question',value:x};location.hash='exams';if(route==='exams')deliver(allFrames.get('exams'))}};
  }
  function editQuestion(x={}){
    modal(x.id?'تعديل السؤال':'إضافة سؤال','<form id="questionForm"><div class="field"><label for="qText">نص السؤال</label><textarea id="qText" required minlength="8"></textarea></div><div class="field"><label for="qAnswer">الإجابة المقترحة</label><textarea id="qAnswer"></textarea></div><div class="field"><label for="qDomain">المجال</label><select id="qDomain"><option>فهم</option><option>لغة</option><option>إدماج</option><option>أخرى</option></select></div><div class="field"><label for="qSource">المصدر</label><input id="qSource"></div><div class="field"><label for="qEvidence">الشاهد</label><input id="qEvidence"></div><button class="action primary">حفظ السؤال</button></form>');
    $('qText').value=x.q||'';$('qAnswer').value=x.answer||'';$('qDomain').value=x.domain||'فهم';$('qSource').value=x.sourceTitle||'';$('qEvidence').value=x.evidence||'';
    $('questionForm').onsubmit=e=>{e.preventDefault();const q=$('qText').value.trim();if(q.length<8)return;
      const old=bank();if(!x.id&&old.length>=200){toast('البنك ممتلئ');return}
      if(old.some(y=>y.id!==x.id&&y.q.trim()===q)){toast('السؤال موجود مسبقًا');return}
      const item={...x,id:x.id||uid(),q,answer:$('qAnswer').value,domain:$('qDomain').value,sourceTitle:$('qSource').value,evidence:$('qEvidence').value,date:x.date||new Date().toISOString()};
      if(save(bankKey,[item,...old.filter(y=>y.id!==item.id)])){$('dialog').close();bankPage();toast('حُفظ السؤال')}};
  }
  function settingsPage(){
    const s=settings();
    $('native').innerHTML=heading('الإعدادات ومعلومات التطبيق','بيانات الأستاذ، المظهر، والنسخ الاحتياطي.')+
      '<section class="panel"><h2>بيانات الأستاذ والمؤسسة</h2><form id="settingsForm"><div class="settings-fields"><div class="field"><label for="teacher">اسم الأستاذ</label><input id="teacher"></div><div class="field"><label for="school">المؤسسة</label><input id="school"></div><div class="field"><label for="subject">المادة الدراسية</label><input id="subject"></div><div class="field"><label for="directorate">مديرية التربية</label><input id="directorate"></div><div class="field"><label for="font">خط الطباعة</label><select id="font"><option>Simplified Arabic</option><option>Arial</option><option>Tahoma</option></select></div></div><button class="action primary">حفظ الإعدادات</button></form></section>'+
      '<section class="panel"><h2>النسخ الاحتياطي والاسترداد</h2><p>تحتوي النسخة على الوثائق المحلية وفهارس الكتب. احتفظ بها في مكان آمن. الاستيراد يضيف البيانات المفقودة ويحافظ على النسخ الموجودة.</p><div class="actions"><button class="action" id="backup">تصدير نسخة كاملة</button><button class="action" id="restore">استيراد نسخة</button><button class="action" id="recover">استرداد عملية منقطعة</button></div></section>'+
      '<section class="panel"><h2>المظهر والهوية</h2><div class="actions"><button class="action" id="toggleSettings">تبديل المظهر</button>'+link('splash','معاينة شاشة البدء')+'</div><p>مداد — الاستوديو البيداغوجي للأستاذ</p><p>BM DIGITAL · فكرة وتطوير بن مزوز حمزة</p></section>'+
      '<section class="panel"><h2>العمل دون اتصال</h2><p id="offlineStatus">'+(navigator.onLine?'متصل بالشبكة':'غير متصل')+' · البحث الخارجي والذكاء الاصطناعي يحتاجان اتصالًا.</p><button class="action" id="offlinePrepare">تهيئة الملفات المحلية</button></section>';
    $('teacher').value=s.teacher||'';$('school').value=s.school||'';$('font').value=s.font||'Simplified Arabic';
    $('subject').value=s.subject||'';$('directorate').value=s.directorate||'';
    $('settingsForm').onsubmit=e=>{e.preventDefault();if(save('almanara-v02-settings',{...s,teacher:$('teacher').value,school:$('school').value,font:$('font').value,subject:$('subject').value,directorate:$('directorate').value})){profile();toast('حُفظت الإعدادات')}};
    $('toggleSettings').onclick=()=>$('themeToggle').click();
    $('backup').onclick=async()=>{try{download('midad-backup.json',await S.backup(localStorage));toast('أُعدت النسخة الاحتياطية')}catch(e){toast(e.message)}};
    $('restore').onclick=()=>fileInput(async data=>{
      const r=await S.restore(data,localStorage,S.books,S.journal,plan=>{
        if(!plan.keys&&!plan.books){toast('لا توجد بيانات جديدة للاستعادة');return false}
        return confirm('ستُضاف مفاتيح تخزين: '+plan.keys+'، وفهارس كتب: '+plan.books+
          '\nسيُتجاهل من النسخة مفاتيح: '+plan.skippedKeys+'، وفهارس: '+plan.skippedBooks+
          '\nيُحتفظ بالمفاتيح الموجودة كاملة دون دمج السجلات داخلها. هل تتابع؟');
      });
      if(r){await refreshBooks();profile();toast('استُعيدت '+r.keys+' مفاتيح و'+r.books+' كتب')}
    });
    $('recover').onclick=async()=>{try{toast(await S.recover(localStorage)?'استُعيدت الحالة السابقة':'لا توجد عملية معلقة')}catch(e){toast(e.message)}};
    $('offlinePrepare').onclick=async()=>{try{const reg=await navigator.serviceWorker.ready;const channel=new MessageChannel();channel.port1.onmessage=e=>toast(e.data.ok?'اكتملت تهيئة الملفات':'تعذر تهيئة بعض الملفات');reg.active.postMessage({type:'PRECACHE'},[channel.port2])}catch{toast('التخزين المؤقت غير متاح')}};
  }
  function printPage(){
    const raw=localStorage.getItem('manara_print_job_v023');
    let job;try{job=JSON.parse(raw)}catch{}
    if(!job||!Array.isArray(job.blocks))job=null;
    const saved=read('midad-print-edits-v1',null);
    if(job&&saved?.base===raw&&Array.isArray(saved.job?.blocks))job=saved.job;
    $('native').innerHTML=heading('معاينة وطباعة A4','راجع ورقة الاختبار قبل الطباعة.')+
      (job?'<section class="panel"><div class="actions"><button class="action primary" id="showPrint">طباعة / حفظ PDF</button>'+link('exams','العودة إلى الاختبارات')+'</div></section>':'<section class="panel"><div class="empty">لا توجد معاينة اختبار محفوظة بعد.</div><div class="actions">'+link('exams','فتح مختبر الاختبارات',true)+link('memo','طباعة مذكرة')+'</div></section>')+
      (job?'<div class="print-layout"><section class="panel print-controls"><h2>تحرير محتوى الورقة</h2><p class="muted">تُحفظ تعديلات المعاينة محليًا مع إبقاء المسودة الأصلية.</p><div id="printFields"></div></section><div id="printFrame"></div></div>':'');
    if($('showPrint')){
      const f=document.createElement('iframe');f.className='frame';f.title='معاينة A4';f.src='exam-print-v023.html';
      f.style.visibility='hidden';
      f.addEventListener('load',()=>{embed(f);f.contentWindow.MIDAD_RENDER_PRINT?.(job);f.style.visibility='visible'});
      $('printFrame').append(f);fit(f);$('showPrint').onclick=()=>f.contentWindow.print();
      const holder=$('printFrame'),scale=()=>{f.style.width='794px';f.style.zoom=String(Math.min(1,holder.clientWidth/794||1))};
      const observer=new ResizeObserver(()=>{if(!holder.isConnected){observer.disconnect();return}scale()});
      observer.observe(holder);scale();
      const labels={head:'الترويسة',title:'عنوان الورقة',section:'عنوان القسم',source:'السند', 'source-ref':'مرجع السند',
        'author-line':'بيانات المؤلف',bio:'التعريف',note:'ملاحظة',question:'سؤال',writing:'وضعية إدماجية',paragraph:'فقرة'};
      for(const [i,b] of job.blocks.entries()){
        if(typeof b.text!=='string'||!labels[b.kind])continue;
        const label=document.createElement('label');label.className='field';
        const text=document.createElement('span');text.textContent=labels[b.kind]+' '+(i+1);
        const input=document.createElement('textarea');input.rows=b.text.length>100?4:2;input.value=b.text;
        input.oninput=()=>{
          b.text=input.value;
          save('midad-print-edits-v1',{base:raw,job});
          clearTimeout(input._timer);input._timer=setTimeout(()=>f.contentWindow.MIDAD_RENDER_PRINT?.(job),180);
        };
        label.append(text,input);$('printFields').append(label);
      }
    }
  }
  function splash(){
    $('native').innerHTML='<div class="splash-screen"><div class="splash"><img src="docs/brand-2027/clean/splash.jpg" alt="شاشة بدء مداد"></div><div class="splash-actions">'+link('dashboard','فتح لوحة القيادة',true)+link('settings','الإعدادات')+'</div></div>';
  }
  const internal={'memo-editor.html':'memo','index.html':'dashboard','exam-lab-v026.html':'exams','exam-lab-v023.html':'exams','exam-lab-v024.html':'exams','correction-lab-v001.html':'grade','my-books.html':'library','sources-library.html':'resources','sources-library-v02.html':'resources','schoolbooks-v022.html':'schoolbooks','pedagogical-references-v1.html':'references','exam-print-v023.html':'print'};
  function fit(f){
    let observer,scheduled=false;
    const resize=()=>{
      if(scheduled)return;scheduled=true;
      requestAnimationFrame(()=>{
        scheduled=false;
        try{
          const body=f.contentDocument?.body;if(!body||f.hidden)return;
          const height=Math.min(100000,Math.max(650,Math.ceil(body.getBoundingClientRect().height)));
          if(f.style.height!==height+'px')f.style.height=height+'px';
        }catch{}
      });
    };
    f.addEventListener('load',()=>{
      observer?.disconnect();resize();
      try{observer=new ResizeObserver(resize);observer.observe(f.contentDocument.body)}catch{}
    });
    setTimeout(resize,300);
  }
  function gradeLayout(d){
    const main=d.querySelector('main'),panels=[...main.querySelectorAll(':scope > section.panel')];
    if(panels.length!==4||d.getElementById('midadGradeSetup'))return;
    const setup=d.createElement('details');setup.id='midadGradeSetup';setup.className='no-print grade-setup';
    const summary=d.createElement('summary');summary.textContent='إعداد الفرض وسلم التنقيط واتصال الخادم';setup.append(summary);
    for(const node of [...main.querySelectorAll(':scope > .notice'),panels[0],panels[1]])setup.append(node);
    const grid=d.createElement('div');grid.className='grade-layout';
    const side=d.createElement('div');side.append(panels[2]);grid.append(side,panels[3]);
    main.append(setup,grid);
  }
  function embed(f){
    try{
      const d=f.contentDocument,w=f.contentWindow;if(!d?.body)return;
      d.documentElement.dataset.midadTheme=document.documentElement.dataset.theme;
      if(f.title===paths.studio[0])d.documentElement.dataset.theme=document.documentElement.dataset.theme;
      d.documentElement.dataset.midadPage=new URL(f.src).pathname.split('/').pop();
      d.documentElement.classList.add('midad-embedded');
      if(f.title===paths.grade[0])gradeLayout(d);
      if(f.title===paths.memo[0])d.addEventListener('focusin',e=>{
        if(e.target.matches('.editable-cell'))d._midadCell=e.target;
      });
      if(!d.querySelector('link[data-midad]')){const css=d.createElement('link');css.rel='stylesheet';css.href=new URL('midad-embed.css',location.href).href;css.dataset.midad='1';d.head.append(css)}
      d.title=d.title.replaceAll('المنارة','مداد');
      // Only fixed interface text, never document content or editable fields.
      const walk=d.createTreeWalker(d.body,NodeFilter.SHOW_TEXT);let n;
      while((n=walk.nextNode()))if(!n.parentElement.closest('script,style,textarea,input,select,pre,[contenteditable],.paper,#paper,#correction,#savedItems,#results,#students,#searchResults,#savedList'))
        n.nodeValue=n.nodeValue.replaceAll('المنارة','مداد');
      d.addEventListener('click',e=>{const a=e.target.closest('a[href]');if(!a)return;let u;try{u=new URL(a.href)}catch{return}
        const name=u.pathname.split('/').pop();if(u.origin===location.origin&&internal[name]){e.preventDefault();location.hash=internal[name]}},true);
      const open=w.open.bind(w);w.open=(url,...args)=>{if(typeof url==='string'&&url.includes('exam-print-v023.html')){location.hash='print';return null}return open(url,...args)};
      if(f.title===paths.exams[0]||f.title===paths.memo[0])deliver(f);
    }catch(e){toast('تعذر تهيئة الواجهة: '+e.message)}
  }
  function deliver(f){
    if(!f||!frameRequest)return;
    try{
      const d=f.contentDocument,req=frameRequest;if(!d?.body)return;
      if(req.type==='question'){
        const paper=d.getElementById('paper'),out=d.getElementById('output');if(!paper||!out)return;
        if(!paper.children.length){const h=d.createElement('h2');h.textContent='مسودة اختبار من بنك الأسئلة';paper.append(h)}
        const sec=d.createElement('section');sec.className='question';sec.contentEditable='true';const p=d.createElement('p');p.textContent=req.value.q;sec.append(p);sec.dataset.answer=req.value.answer||'';sec.dataset.evidence=req.value.evidence||'';paper.append(sec);out.hidden=false;d.body.classList.add('exam-generated');d.getElementById('save')?.click();toast('أُدرج السؤال في مسودة الاختبار');
      } else if(req.type==='memo'){
        d.querySelector('[data-sub="saved-list"]')?.click();
        const btn=[...d.querySelectorAll('[data-load]')].find(b=>b.dataset.load===String(req.value));if(!btn)return;
        const current=f.contentWindow.ALMANARA_GET_STATE?.();
        if(current&&!memos().some(x=>JSON.stringify(x.state)===JSON.stringify(current))){
          d.getElementById('topSaveBtn')?.click();
          if(!memos().some(x=>JSON.stringify(x.state)===JSON.stringify(current))){toast('تعذر حفظ المسودة الحالية. أُوقف الفتح لحمايتها.');return}
        }
        btn.click();
      } else if(req.type==='exam'){
        const item=docs().find(x=>String(x.id)===String(req.value)),paper=d.getElementById('paper'),cor=d.getElementById('correction');if(!item||!paper||!cor)return;
        const draft=read(S.exam,null);
        if(draft?.paper&&!docs().some(x=>x.paper===draft.paper)){
          const title=new DOMParser().parseFromString(draft.paper,'text/html').querySelector('h2')?.textContent||'مسودة اختبار';
          if(!save(docKey,[{id:uid(),title,date:new Date().toISOString(),paper:draft.paper,cor:draft.correction||'',template:'classic'},...docs()])){
            toast('تعذر حفظ المسودة الحالية. أُوقف الفتح لحمايتها.');return
          }
        }
        const clean=html=>{const t=d.createElement('template');t.innerHTML=String(html||'');t.content.querySelectorAll('script,iframe,object,embed,style,link,form,svg,math').forEach(e=>e.remove());
          t.content.querySelectorAll('*').forEach(e=>{for(const a of [...e.attributes])if(!['class','contenteditable','dir','colspan','rowspan','data-answer','data-evidence','data-skill','data-domain','data-points'].includes(a.name))e.removeAttribute(a.name)});return t.innerHTML};
        paper.innerHTML=clean(item.paper);cor.innerHTML=clean(item.cor);d.getElementById('output').hidden=false;d.body.classList.add('exam-generated');d.getElementById('save')?.click();toast('فُتح الاختبار المحفوظ');
      }
      frameRequest=null;
    }catch(e){toast(e.message)}
  }
  function framePage(k){
    let f=allFrames.get(k);
    $('native').hidden=false;
    $('native').innerHTML=heading(paths[k][0],({memo:'إعداد المذكرة وتحريرها وتصديرها.',exams:'إعداد الفروض والاختبارات ومراجعة الأسئلة.',grade:'راجع اقتراحات التصحيح واعتمدها بنفسك.',resources:'استعرض المراجع ومصادر النصوص.',library:'فهرسة الكتب والبحث فيها على هذا الجهاز.'})[k]||'');
    if(k==='memo'){
      $('native').querySelector('.actions').innerHTML='<button class="action primary" id="memoSave">حفظ نسخة</button><button class="action" id="memoPrint">طباعة المذكرة</button>';
      $('memoSave').onclick=()=>allFrames.get('memo')?.contentDocument.getElementById('topSaveBtn')?.click();
      $('memoPrint').onclick=()=>allFrames.get('memo')?.contentWindow.print();
    }
    if(k==='library'){
      const actions=$('native').querySelector('.actions');
      for(const [id,label] of [['bookFilter','كتبي المفهرسة'],['querySegment','بحث داخل الكتب'],['bookFile','إضافة كتاب']]){
        const button=document.createElement('button');
        button.type='button';
        button.className='action';
        button.textContent=label;
        button.onclick=()=>{
          const input=f.contentDocument?.getElementById(id);
          if(!input)return;
          const section=input.closest('section');
          input.focus({preventScroll:true});
          const top=f.getBoundingClientRect().top+section.getBoundingClientRect().top;
          window.scrollBy(0,top-document.querySelector('.topbar').offsetHeight-12);
        };
        actions.append(button);
      }
    }
    if(k==='exams'){
      $('native').querySelector('.actions').innerHTML='<button class="action primary" id="examArchiveSave">حفظ في الأرشيف</button>';
      $('examArchiveSave').onclick=()=>{
        const d=allFrames.get('exams')?.contentDocument;
        const b=[...(d?.querySelectorAll('#examSuite button')||[])].find(x=>x.textContent.trim()==='حفظ الاختبار الحالي');
        if(b&&d.getElementById('paper')?.children.length){
          d.getElementById('save')?.click();b.click();
        }else toast('أنشئ ورقة اختبار أولًا');
      };
    }
    if(k==='resources')$('native').querySelector('.actions').innerHTML=link('schoolbooks','فهرس كتب القراءة')+link('references','الوثائق التربوية');
    for(const [key,frame] of allFrames)frame.hidden=key!==k;
    if(!f){
      f=document.createElement('iframe');f.className='frame';f.title=paths[k][0];f.style.visibility='hidden';f.src=paths[k][2];allFrames.set(k,f);
      f.addEventListener('load',()=>{embed(f);f.style.visibility='visible'});fit(f);$('frames').append(f);
    } else {f.hidden=false;deliver(f)}
    if(k==='memo'){
      memoAssistant();
      const toggle=document.createElement('button');
      toggle.type='button';
      toggle.id='memoFocus';
      toggle.className='action';
      const sync=()=>{
        const panel=f.contentDocument?.getElementById('selectionArea');
        const focused=!!panel?.hidden;
        if(f.hidden)return;
        $('memoAssist').hidden=focused;
        $('frames').classList.toggle('memo-layout',!focused);
        toggle.disabled=!panel;
        toggle.textContent=focused?'إظهار الإعدادات والمساعد':'التركيز على المذكرة';
        toggle.setAttribute('aria-expanded',String(!focused));
      };
      toggle.onclick=()=>{
        const panel=f.contentDocument?.getElementById('selectionArea');
        if(panel){panel.hidden=!panel.hidden;sync()}
      };
      $('native').querySelector('.actions').append(toggle);
      sync();
      if(toggle.disabled)f.addEventListener('load',sync,{once:true});
    }
  }
  async function go(){
    const next=location.hash.slice(1)||'dashboard';route=paths[next]?next:'dashboard';
    closeNav();nav();profile();$('pageTitle').textContent=paths[route][0];document.title='مداد — '+paths[route][0];
    document.body.classList.toggle('splash-view',route==='splash');
    $('frames').classList.toggle('memo-layout',route==='memo');
    if($('memoAssist'))$('memoAssist').hidden=route!=='memo';
    $('native').hidden=false;for(const f of allFrames.values())f.hidden=true;
    if(paths[route][2]){framePage(route);return}
    if(route==='dashboard'){dashboard();await refreshBooks();if(route==='dashboard')dashboard()}
    if(route==='archive')archive();if(route==='bank')bankPage();if(route==='settings')settingsPage();if(route==='print')printPage();if(route==='splash')splash();
  }
  document.addEventListener('click',e=>{const b=e.target.closest('.open-doc');if(!b)return;
    if(b.dataset.type==='grade'){const x=grades().find(y=>String(y.id)===b.dataset.id);if(x)modal('محضر التصحيح','<pre style="white-space:pre-wrap">'+esc(JSON.stringify(x,null,2))+'</pre>');return}
    if(!confirm('فتح النسخة قد يستبدل المسودة الحالية. هل تريد المتابعة؟'))return;
    frameRequest={type:b.dataset.type,value:b.dataset.id};location.hash=b.dataset.type==='memo'?'memo':'exams';
    if(route===(b.dataset.type==='memo'?'memo':'exams'))deliver(allFrames.get(route));
  });
  $('themeToggle').onclick=()=>{const t=document.documentElement.dataset.theme==='dark'?'light':'dark';theme(t);try{localStorage.setItem('midad-theme-v1',t)}catch{}};
  $('menu').onclick=()=>{document.body.classList.add('nav-open');$('menu').setAttribute('aria-expanded','true');$('scrim').hidden=false};
  $('scrim').onclick=closeNav;
  $('bootSkip').onclick=()=>{$('boot').hidden=true;location.hash='dashboard'};
  window.addEventListener('hashchange',go);
  window.addEventListener('storage',()=>{profile();if(['dashboard','archive','bank'].includes(route))go()});
  window.addEventListener('message',e=>{if(e.origin!==location.origin)return;if(e.data?.type==='midad-data-changed'){profile();if(route==='dashboard')go()}});
  try{theme(localStorage.getItem('midad-theme-v1'))}catch{theme('light')}
  // Recovery is attempted before normal navigation. A failed recovery remains available in settings.
  (async()=>{try{await S.recover(localStorage)}catch(e){toast('تعذر استرداد العملية المعلقة. راجع الإعدادات.')}finally{$('boot').hidden=true}await go()})();
  if('serviceWorker' in navigator&&location.protocol.startsWith('http'))window.addEventListener('load',()=>navigator.serviceWorker.register('./sw.js').catch(()=>{}));
})();
