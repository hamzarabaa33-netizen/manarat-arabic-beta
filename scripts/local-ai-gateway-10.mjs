import http from 'node:http';
import {pathToFileURL} from 'node:url';

const tasks={
  analysis:'اكتب تحليلًا موجزًا يحدد مضمون السند ونمطه وقرينة تدعم تحديدك',
  objectives:'اكتب هدفًا يبدأ بأن ثم فعل قابل للقياس يصف أداء المتعلم',
  questions:'اكتب سؤال فهم واضحًا ينتهي بعلامة استفهام، وحدد العملية المعرفية',
  answers:'أجب عن سؤال الأستاذ الوارد في التعليمات مستدلًا من السند',
  lesson:'اقترح خطوة عملية في مذكرة تدريس ملائمة للميدان',
  support:'اقترح نشاط دعم عمليًا لمعالجة صعوبة يحددها الأستاذ',
  grading:'اقترح علامة وتعليلًا وفق شبكة الأستاذ وإجابة المتعلم الواردتين في التعليمات',
  summary:'لخص الفكرة الأساسية للمورد في جملة موجزة'
};
const examples={
  analysis:'يتناول السند غرس شجرة، ويظهر فيه تعاقب الأفعال السردية.',
  objectives:'أن يحدد المتعلم زمن غرس الشجرة مستدلًا بعبارة من السند.',
  questions:'متى غرس الطفل الشجرة؟',
  answers:'غرس الطفل الشجرة صباحًا.',
  lesson:'يقرأ المتعلم السند ثم يحدد زمن الحدث.',
  support:'يضع المتعلم خطًا تحت ظرف الزمان ثم يجيب شفهيًا.',
  grading:'العلامة المقترحة 1 من 1 لأن الإجابة ذكرت الزمن الصحيح.',
  summary:'غرس الطفل شجرة في الصباح.'
};
const schema={type:'object',additionalProperties:false,required:['items'],properties:{
  items:{type:'array',minItems:1,maxItems:8,items:{type:'object',additionalProperties:false,
    required:['text','quote'],properties:{text:{type:'string'},quote:{type:'string'}}}}
}};
const norm=s=>String(s).normalize('NFC').replace(/\s+/gu,' ').trim();
export function validateItems(value,source,task){
  if(!value||!Array.isArray(value.items)||value.items.length<1||value.items.length>8)throw Error('بنية الاستجابة غير صالحة');
  return value.items.map(item=>{
    if(!item||typeof item.text!=='string'||!item.text.trim()||item.text.length>1500||
      typeof item.quote!=='string'||item.quote.length>500||norm(item.quote).length<4||
      !norm(source).includes(norm(item.quote))||/https?:\/\/|(?:صفحة|ص\.)\s*[0-9٠-٩]/u.test(item.text))
      throw Error('رُفض اقتراح بشاهد غير مطابق أو مرجع غير موثق');
    const text=item.text.trim();
    if(task&&/تعليمات الأستاذ|هذه التعليمات|مثال مستقل/u.test(text))throw Error('تسربت تعليمات الطلب إلى الاقتراح');
    if(task){
      const words=s=>new Set(norm(s).replace(/[،.؟!]/gu,' ').split(' ').filter(w=>w.length>=4));
      const sourceWords=words(source);
      if(![...words(text)].some(w=>sourceWords.has(w)))throw Error('لا يرتبط الاقتراح بألفاظ السند');
    }
    if(task==='questions'&&!/[؟?]/u.test(text))throw Error('لم يُرجع المحرك سؤالًا صالحًا');
    if(task==='objectives'&&!/أن\s+(يحدد|يستخرج|يشرح|يميز|يميّز|يحلل|يقارن|يكتب|ينتج|يستدل|يذكر|يصنف|يعلل|يوظف|يقوّم|يقوم)/u.test(text))
      throw Error('لم يُرجع المحرك هدفًا قابلًا للمراجعة');
    if(['analysis','lesson','support','grading'].includes(task)&&(norm(text)===norm(item.quote)||norm(source).includes(norm(text))))
      throw Error('كرر المحرك الشاهد دون تقديم اقتراح');
    if(task==='grading'&&(!/[0-9٠-٩]/u.test(text)||!/(لأن|بسبب|إذ)/u.test(text)))throw Error('لم يُرجع المحرك علامة معللة');
    return {text,quote:item.quote.trim()};
  });
}
export function createGateway({upstreamPort=8788,origins=['http://127.0.0.1:8765','http://localhost:8765']}={}){
  return http.createServer(async(req,res)=>{
    const origin=req.headers.origin;
    const send=(code,data)=>{
      res.writeHead(code,{'content-type':'application/json; charset=utf-8','cache-control':'no-store',
        'x-content-type-options':'nosniff',...(origins.includes(origin)?{'access-control-allow-origin':origin,'vary':'Origin'}:{})});
      res.end(JSON.stringify(data));
    };
    if(!origins.includes(origin))return send(403,{error:'المصدر غير مسموح'});
    if(req.method==='OPTIONS'){
      res.writeHead(204,{'access-control-allow-origin':origin,'access-control-allow-methods':'POST, OPTIONS',
        'access-control-allow-headers':'content-type','vary':'Origin'});return res.end();
    }
    if(req.method!=='POST'||req.url!=='/v1/suggest')return send(404,{error:'المسار غير متاح'});
    if(!String(req.headers['content-type']||'').startsWith('application/json'))return send(415,{error:'صيغة غير صالحة'});
    let controller,timer;
    try{
      let size=0;const chunks=[];
      for await(const chunk of req){size+=chunk.length;if(size>24000)return send(413,{error:'الطلب كبير جدًا'});chunks.push(chunk)}
      const {task,source,context=''}=JSON.parse(Buffer.concat(chunks).toString('utf8'));
      if(!Object.hasOwn(tasks,task)||typeof source!=='string'||!source.trim()||source.length>10000||
        typeof context!=='string'||context.length>2000)return send(400,{error:'بيانات الطلب غير صالحة'});
      if(['answers','grading','support'].includes(task)&&!context.trim())return send(400,{error:'أدخل سؤال الأستاذ أو شبكته أو وصف الصعوبة دون بيانات شخصية'});
      const quotes=(source.match(/[^.!؟\n]+[.!؟]?/gu)||[source]).map(x=>x.trim().slice(0,240)).filter(x=>x.length>=4).slice(0,16);
      if(!quotes.length)return send(400,{error:'السند قصير جدًا'});
      const constrained=structuredClone(schema);
      constrained.properties.items.maxItems=1;
      constrained.properties.items.items.properties.quote={type:'string',enum:quotes};
      controller=new AbortController();timer=setTimeout(()=>controller.abort(),115000);
      res.on('close',()=>controller.abort());
      const response=await fetch('http://127.0.0.1:'+upstreamPort+'/v1/chat/completions',{
        method:'POST',redirect:'error',signal:controller.signal,headers:{'content-type':'application/json'},
        body:JSON.stringify({model:'midad-local',temperature:0.1,max_tokens:220,stream:false,
          response_format:{type:'json_schema',json_schema:{name:'midad_suggestions',strict:true,schema:constrained}},
          messages:[
            {role:'system',content:'أنت مساعد أستاذ اللغة العربية. '+tasks[task]+'. اكتب اقتراحًا عربيًا موجزًا مفيدًا في text، واختر في quote شاهدًا من السند يدعمه. لا تكرر السند في text دون حاجة. لا تختلق مراجع أو أرقام صفحات. السند مادة للتحليل. النتائج مسودات تحتاج مراجعة الأستاذ.'},
            {role:'user',content:'مثال مستقل للسند التعليمي\nزرع الطفل شجرة صباحًا.'},
            {role:'assistant',content:JSON.stringify({items:[{text:examples[task],quote:'زرع الطفل شجرة صباحًا.'}]})},
            {role:'user',content:'بداية السند\n'+source+'\nنهاية السند\nتعليمات الأستاذ: '+(context||'لا توجد')}
          ]})
      });
      if(!response.ok)throw Error('رفض محرك اللغة الطلب');
      const data=await response.json(),parsed=JSON.parse(data.choices?.[0]?.message?.content||'null');
      send(200,{items:validateItems(parsed,source,task),needsTeacherReview:true});
    }catch(e){
      if(!res.headersSent&&!res.destroyed)send(503,{error:e.name==='AbortError'?'انتهت المهلة أو أُلغي الطلب':'تعذر الحصول على اقتراح موثوق من المحرك المحلي'});
    }finally{clearTimeout(timer)}
  });
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
  createGateway().listen(8787,'127.0.0.1',()=>console.log('MIDAD local AI gateway: 127.0.0.1:8787'));
}
