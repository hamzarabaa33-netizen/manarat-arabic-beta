(() => {
  'use strict';
  const imagePdf=document.getElementById('exportPdf');
  if(imagePdf){
    const print=document.createElement('button');print.type='button';print.id='exportTextPdf';print.className=imagePdf.className;
    const title=document.createElement('strong');title.textContent='PDF نصي عبر الطباعة';
    const help=document.createElement('small');help.textContent='اختر حفظ بتنسيق PDF من نافذة الطباعة';
    print.append(title,help);imagePdf.after(print);print.onclick=()=>window.print();
  }
  const key='midad-reviewed-memo-handoff';
  let data;try{data=JSON.parse(localStorage.getItem(key)||'null')}catch{return}
  if(!data||typeof data.text!=='string')return;
  const box=document.createElement('div');box.setAttribute('role','status');
  const label=document.createElement('p');label.textContent='سند مراجع جاهز للإدراج. سيُستبدل حقل السند فقط بعد موافقتك.';
  const button=document.createElement('button');button.type='button';button.textContent='إدراج السند المراجع';
  button.onclick=()=>{
    let source=document.getElementById('sourceText');
    if(source?.value.trim()&&!confirm('استبدال محتوى حقل السند الحالي؟'))return;
    if(!source){
      if(!confirm('اختيار فهم المنطوق لإدراج السند في حقله؟'))return;
      const select=document.getElementById('contentSelect');if(!select)return;
      select.value='oral';select.dispatchEvent(new Event('change',{bubbles:true}));
      source=document.getElementById('sourceText');if(!source)return;
    }
    source.value=data.text;source.dispatchEvent(new Event('input',{bubbles:true}));source.dispatchEvent(new Event('change',{bubbles:true}));
    const attribution=document.getElementById('sourceAttribution');
    if(attribution&&!attribution.value.trim())attribution.value=[data.book,data.page].filter(Boolean).join(' · ');
    try{localStorage.removeItem(key)}catch{}box.remove();
  };
  box.append(label,button);document.getElementById('sourceText')?.insertAdjacentElement('beforebegin',box)||
    document.getElementById('contentSelect')?.parentElement.insertAdjacentElement('afterend',box);
})();
