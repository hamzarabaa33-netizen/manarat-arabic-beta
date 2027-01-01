(() => {
  'use strict';
  const $=id=>document.getElementById(id);
  const status=(id,msg)=>$(id).textContent=msg;
  let pages=[],index=0,job=0,worker=null,aiController=null,stopExtraction=null;
  $('ocrFile').onchange=()=>{$('fileName').textContent=$('ocrFile').files[0]?.name||'لم يُختر ملف'};
  function canvas(w,h){const c=document.createElement('canvas');c.width=Math.ceil(w);c.height=Math.ceil(h);return c}
  function drawImage(img){
    const scale=Math.min(1,2200/Math.max(img.width,img.height));
    const c=canvas(img.width*scale,img.height*scale);c.getContext('2d').drawImage(img,0,0,c.width,c.height);return c;
  }
  // Estimate small rotations on a reduced image using horizontal ink projections.
  function prepare(input){
    const scale=Math.min(1,420/Math.max(input.width,input.height));
    const small=canvas(input.width*scale,input.height*scale),s=small.getContext('2d',{willReadFrequently:true});
    s.drawImage(input,0,0,small.width,small.height);
    const pixels=s.getImageData(0,0,small.width,small.height).data;
    const ink=[];
    for(let y=0;y<small.height;y++)for(let x=0;x<small.width;x++){
      const p=(y*small.width+x)*4;
      if((pixels[p]+pixels[p+1]+pixels[p+2])/3<160)ink.push([x,y]);
    }
    let angle=0,best=-1;
    for(let a=-3;a<=3;a+=0.5){
      const rad=a*Math.PI/180,rows=new Uint32Array(small.height+50);
      for(const [x,y] of ink){const row=Math.floor(y*Math.cos(rad)+x*Math.sin(rad)+25);if(row>=0&&row<rows.length)rows[row]++}
      const score=rows.reduce((n,v)=>n+v*v,0);if(score>best){best=score;angle=a}
    }
    const rad=angle*Math.PI/180,output=canvas(Math.abs(input.width*Math.cos(rad))+Math.abs(input.height*Math.sin(rad)),
      Math.abs(input.height*Math.cos(rad))+Math.abs(input.width*Math.sin(rad)));
    const ctx=output.getContext('2d',{willReadFrequently:true});
    ctx.fillStyle='white';ctx.fillRect(0,0,output.width,output.height);
    ctx.translate(output.width/2,output.height/2);ctx.rotate(rad);ctx.drawImage(input,-input.width/2,-input.height/2);ctx.resetTransform();
    const image=ctx.getImageData(0,0,output.width,output.height),d=image.data;
    const hist=new Uint32Array(256);
    for(let i=0;i<d.length;i+=4){const g=Math.round(.299*d[i]+.587*d[i+1]+.114*d[i+2]);hist[g]++;d[i]=d[i+1]=d[i+2]=g}
    let lo=0,hi=255,total=d.length/4,n=0;
    while(lo<254&&n+hist[lo]<total*.01)n+=hist[lo++];
    n=0;while(hi>lo+1&&n+hist[hi]<total*.01)n+=hist[hi--];
    for(let i=0;i<d.length;i+=4){const v=Math.max(0,Math.min(255,(d[i]-lo)*255/Math.max(1,hi-lo)));d[i]=d[i+1]=d[i+2]=v}
    // Remove isolated single dark pixels while retaining connected Arabic dots.
    const original=new Uint8ClampedArray(d);
    for(let y=1;y<output.height-1;y++)for(let x=1;x<output.width-1;x++){
      const p=(y*output.width+x)*4;if(original[p]>100)continue;
      let neighbours=0;
      for(let dy=-1;dy<=1;dy++)for(let dx=-1;dx<=1;dx++)
        if((dx||dy)&&original[p+(dy*output.width+dx)*4]<180)neighbours++;
      if(!neighbours)d[p]=d[p+1]=d[p+2]=255;
    }
    ctx.putImageData(image,0,0);return output;
  }
  function show(){
    const p=pages[index];if(!p)return;
    $('review').hidden=false;$('pageNumber').textContent='الصفحة '+p.number+' من '+pages.length;
    $('reviewText').value=p.text;$('approved').checked=p.approved;
    $('prev').disabled=index===0;$('next').disabled=index===pages.length-1;
    const img=new Image();img.onload=()=>{if(p!==pages[index])return;const c=$('original');c.width=img.width;c.height=img.height;c.getContext('2d').drawImage(img,0,0)};img.src=p.image;
  }
  $('reviewText').oninput=()=>{if(pages[index]){pages[index].text=$('reviewText').value;pages[index].approved=false;$('approved').checked=false}};
  $('approved').onchange=()=>{if(pages[index])pages[index].approved=$('approved').checked};
  $('prev').onclick=()=>{if(index>0){index--;show()}};
  $('next').onclick=()=>{if(index<pages.length-1){index++;show()}};
  function finish(){worker?.terminate();worker=null;$('extract').disabled=false;$('cancel').disabled=true}
  $('cancel').onclick=()=>{job++;stopExtraction?.();stopExtraction=null;finish();status('ocrStatus','أُلغي الاستخراج. لم تُحفظ النتائج الجزئية.');$('progress').value=0};
  $('extract').onclick=async()=>{
    const file=$('ocrFile').files[0];if(!file||file.size>65*1024*1024){status('ocrStatus','اختر ملفًا لا يتجاوز 65 ميغابايت.');return}
    const ext=file.name.split('.').pop().toLowerCase();
    if(!['pdf','png','jpg','jpeg','webp'].includes(ext)){status('ocrStatus','صيغة غير مدعومة.');return}
    const current=++job;pages=[];index=0;$('review').hidden=true;$('extract').disabled=true;$('cancel').disabled=false;
    $('progress').value=0;status('ocrStatus','جارٍ قراءة الملف…');
    let doc=null,loading=null;
    const cancelled=new Promise(resolve=>{stopExtraction=resolve});
    const wait=p=>Promise.race([p,cancelled.then(()=>{throw Error('cancelled')})]);
    try{
      if(ext==='pdf'){
        pdfjsLib.GlobalWorkerOptions.workerSrc='vendor/pdfjs/pdf.worker.min.js';
        loading=pdfjsLib.getDocument({data:new Uint8Array(await file.arrayBuffer()),isEvalSupported:false});
        doc=await wait(loading.promise);
        if(doc.numPages>100)throw Error('قسّم الملف إلى أجزاء لا تتجاوز 100 صفحة.');
      }
      const count=doc?doc.numPages:1;
      for(let n=1;n<=count;n++){
        if(current!==job)return;
        let image,text='';
        if(doc){
          const page=await wait(doc.getPage(n)),content=await wait(page.getTextContent());
          text=content.items.map(x=>String(x.str||'')+(x.hasEOL?'\n':' ')).join('').trim();
          const base=page.getViewport({scale:1}),v=page.getViewport({scale:Math.min(2.5,2000/Math.max(base.width,base.height))});
          image=canvas(v.width,v.height);await wait(page.render({canvasContext:image.getContext('2d'),viewport:v}).promise);
        }else{
          const bitmap=await createImageBitmap(file);image=drawImage(bitmap);bitmap.close();
        }
        if(!text.trim()){
          if(!worker){
            const creation=Tesseract.createWorker($('ocrLang').value,1,{
              workerPath:'vendor/ocr/worker.min.js',corePath:'vendor/ocr/tesseract-core-lstm.wasm.js',
              langPath:'vendor/ocr',gzip:false,cacheMethod:'none',workerBlobURL:false,
              logger:m=>{if(current===job&&m.status==='recognizing text'){
                $('progress').value=(n-1+m.progress)/count;status('ocrStatus','استخراج الصفحة '+n+' من '+count+' · '+Math.round(m.progress*100)+'٪');
              }}
            }).then(created=>{if(current!==job){created.terminate();throw Error('cancelled')}return created});
            worker=await wait(creation);
          }
          const result=await wait(worker.recognize(prepare(image)));text=result.data.text.trim();
        }
        if(current!==job)return;
        pages.push({number:n,text,approved:false,image:image.toDataURL('image/jpeg',.75)});
        $('progress').value=n/count;status('ocrStatus','اكتملت '+n+' من '+count+' صفحة.');
      }
      if(current===job){show();status('ocrStatus','اكتمل الاستخراج. راجع الصفحات قبل الحفظ.');if(!$('sourceTitle').value)$('sourceTitle').value=file.name.replace(/\.[^.]+$/,'')}
    }catch(e){if(current===job){pages=[];status('ocrStatus','تعذر الاستخراج: '+e.message)}}
    finally{if(loading)await loading.destroy().catch(()=>{});if(current===job){stopExtraction=null;finish()}}
  };
  function reviewed(){
    const p=pages[index],title=$('sourceTitle').value.trim();
    if(!p?.approved||!p.text.trim()||!title){status('ocrStatus','أدخل عنوان المصدر وراجع النص وفعّل الموافقة أولًا.');return null}
    return {p,title,author:$('sourceAuthor').value.trim()};
  }
  $('saveBook').onclick=async()=>{
    const r=reviewed();if(!r)return;
    const approved=pages.filter(p=>p.approved&&p.text.trim()).map(({number,text})=>({number,text}));
    try{
      const all=await MidadStorage.books.all(),signature=await MidadStorage.digest(approved);
      if(all.some(b=>b.ocrSignature===signature&&b.title===r.title)){status('ocrStatus','هذه الصفحات محفوظة بالفعل.');return}
      await MidadStorage.books.put([{id:crypto.randomUUID(),title:r.title,originalAuthor:r.author,pages:approved,
        total:approved.length,pageNumbersReal:true,format:'OCR',createdAt:new Date().toISOString(),ocrSignature:signature}]);
      status('ocrStatus','حُفظت الصفحات المراجعة في المكتبة الرقمية.');
    }catch(e){status('ocrStatus','تعذر الحفظ: '+e.message)}
  };
  function payload(r){return {title:r.title,author:r.author,book:r.title,page:'صفحة '+r.p.number,text:r.p.text,country:'الجزائر',year:'',topics:''}}
  $('saveExcerpt').onclick=()=>{
    const r=reviewed();if(!r)return;
    if(!r.author||r.p.text.trim().length<80){status('ocrStatus','أدخل المؤلف المؤكد ونصًا لا يقل عن 80 حرفًا لحفظ السند.');return}
    try{const key='almanara-local-sources-v1',a=JSON.parse(localStorage.getItem(key)||'[]'),p=payload(r);
      if(!Array.isArray(a))throw Error('بنية التخزين غير صالحة');
      if(!a.some(x=>x.book===p.book&&x.page===p.page&&x.text===p.text))a.push(p);
      localStorage.setItem(key,JSON.stringify(a));status('ocrStatus','حُفظ السند في سنداتي.');
    }catch(e){status('ocrStatus','تعذر الحفظ: '+e.message)}
  };
  function transfer(memo){
    const r=reviewed();if(!r)return;
    try{localStorage.setItem(memo?'midad-reviewed-memo-handoff':'almanara-exam-source-handoff-v1',JSON.stringify(payload(r)));
      window.top.location.href=new URL('index.html#'+(memo?'memo':'exams'),location.href).href;
    }catch(e){status('ocrStatus','تعذر النقل: '+e.message)}
  }
  $('toExam').onclick=()=>transfer(false);$('toMemo').onclick=()=>transfer(true);
  $('saveQuestion').onclick=()=>{
    const r=reviewed();if(!r)return;
    const q=$('bankQuestion').value.trim(),answer=$('bankAnswer').value.trim(),quote=$('bankQuote').value.trim();
    if(q.length<8||!answer||quote.length<4||!r.p.text.includes(quote)){
      status('ocrStatus','أدخل سؤالًا وإجابة وشاهدًا حرفيًا من الصفحة المراجعة.');return;
    }
    try{
      const key='manara_exam_bank_v024',old=JSON.parse(localStorage.getItem(key)||'[]');
      if(!Array.isArray(old)||old.length>=200)throw Error('البنك غير متاح أو ممتلئ');
      if(old.some(x=>x.q?.trim()===q))throw Error('السؤال موجود مسبقًا');
      old.unshift({id:crypto.randomUUID(),q,answer,domain:$('bankDomain').value,
        sourceTitle:r.title+' · صفحة '+r.p.number,evidence:quote,date:new Date().toISOString()});
      localStorage.setItem(key,JSON.stringify(old));status('ocrStatus','حُفظ السؤال والشاهد في بنك الأسئلة.');
    }catch(e){status('ocrStatus','تعذر الحفظ: '+e.message)}
  };
  $('ask').onclick=async()=>{
    const source=$('aiSource').value.trim();if(!source){status('aiStatus','أدخل السند أولًا.');return}
    aiController=new AbortController();const timer=setTimeout(()=>aiController?.abort(),120000);
    $('ask').disabled=true;$('stopAI').disabled=false;status('aiStatus','جارٍ طلب اقتراح من المحرك المحلي…');
    try{
      const res=await fetch('http://127.0.0.1:8787/v1/suggest',{method:'POST',redirect:'error',
        headers:{'content-type':'application/json'},body:JSON.stringify({task:$('task').value,source,context:$('aiContext').value}),signal:aiController.signal});
      const data=await res.json();if(!res.ok)throw Error(data.error||'المحرك غير متاح');
      $('aiResult').value=data.items.map(x=>x.text+(x.quote?'\nالشاهد '+x.quote:'')).join('\n\n');
      status('aiStatus','مسودة محلية تحتاج مراجعة الأستاذ.');
    }catch(e){status('aiStatus',e.name==='AbortError'?'أُلغي الطلب أو انتهت مهلته.':'تعذر الاتصال بالمحرك المحلي: '+e.message)}
    finally{clearTimeout(timer);aiController=null;$('ask').disabled=false;$('stopAI').disabled=true}
  };
  $('stopAI').onclick=()=>aiController?.abort();
  $('copyResult').onclick=async()=>{try{await navigator.clipboard.writeText($('aiResult').value);status('aiStatus','نُسخت المسودة.')}catch{ $('aiResult').select();status('aiStatus','حدد النص وانسخه يدويًا.') }};
})();
