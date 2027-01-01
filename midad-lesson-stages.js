(() => {
  'use strict';
  const details=document.getElementById('lessonStages'), body=document.getElementById('memoTableBody');
  if(!details||!body)return;
  const cards=document.getElementById('lessonStageCards');
  function refresh(){
    cards.replaceChildren();
    for(const cell of body.querySelectorAll('[data-col="1"]')){
      const row=cell.dataset.row, label=document.createElement('label');
      const title=body.querySelector('[data-row="'+row+'"][data-col="0"]')?.innerText.replace(/\n+/g,' · ')||'مرحلة الدرس';
      const input=document.createElement('textarea');
      label.className='lesson-stage-card';label.textContent=title;
      input.rows=5;input.value=cell.innerText;input.disabled=cell.contentEditable!=='true';
      input.addEventListener('input',()=>{
        const current=body.querySelector('[data-row="'+row+'"][data-col="1"]');
        if(!current||current.contentEditable!=='true')return;
        current.replaceChildren(...input.value.split('\n').map(line=>{
          const div=document.createElement('div');div.textContent=line||'\u00a0';return div;
        }));
        current.dispatchEvent(new Event('input',{bubbles:true}));
      });
      label.append(input);cards.append(label);
    }
  }
  details.addEventListener('toggle',()=>{if(details.open)refresh()});
  body.addEventListener('input',e=>{if(details.open&&e.isTrusted)refresh()});
  new MutationObserver(()=>{if(details.open)refresh()}).observe(body,{childList:true});
  refresh();
})();
