(() => {
  'use strict';
  const references=[
    {title:'المخططات السنوية للغة العربية، الثانية متوسط',page:2,edition:'سبتمبر 2018',
      url:'https://education.gov.dz/wp-content/uploads/2015/04/2-AM-lang-arabe.pdf#page=2'},
    {title:'تكييف كتاب السنة الرابعة متوسط',page:15,edition:'الإصدار غير مثبت',
      url:'https://education.gov.dz/wp-content/uploads/2015/04/TAK-4-AM-lang-ar.pdf#page=15'},
    {title:'مقدمة الوثيقة المرافقة للتعليم المتوسط',page:1,edition:'الإصدار غير مثبت',
      url:'https://education.gov.dz/wp-content/uploads/2015/04/مقدمة-الوثيقة-المرافقة-للتعليم-المتوسط.pdf#page=1'}
  ];
  const domains={
    'فهم المنطوق وإنتاجه':'هيّئ للاستماع، وكرر الإسماع حسب الهدف، واطلب قرائن مسموعة وإنتاجًا شفويًا مناسبًا. راجع عدد الإسماعات.',
    'فهم المكتوب':'حدد المعنى والعلاقات ومؤشرات النمط، واطلب الاستدلال من النص.',
    'القراءة ودراسة النص':'وازن بين الأداء القرائي وفهم النص وتحليل بنيته حسب هدف الحصة.',
    'الظواهر اللغوية':'استخرج شاهدًا صحيحًا، وصغ القاعدة، ثم اطلب توظيفها في سياق جديد.',
    'الإنتاج الكتابي':'حدد سياق التواصل والمنتوج ومعايير المراجعة، ثم خطط للكتابة والتحسين.',
    'الإدماج':'حدد الموارد المدروسة والكفاءة والمعايير التي تسمح بتعبئتها.',
    'التقويم والمعالجة':'اربط نشاط الدعم بالصعوبة المرصودة، ثم تحقق من أثر المعالجة.',
    'المشاريع':'حدد المنتوج والمهام ومراحل الإنجاز ومعايير العرض.'
  };
  if(typeof document==='undefined')return;
  const list=document.getElementById('referenceList'),select=document.getElementById('domainReview');
  for(const ref of references){
    const li=document.createElement('li'),a=document.createElement('a');
    a.href=ref.url;a.target='_blank';a.rel='noopener noreferrer';a.textContent=ref.title;
    li.append(a,document.createTextNode(' · صفحة PDF '+ref.page+' · '+ref.edition));list.append(li);
  }
  for(const name of Object.keys(domains)){const option=document.createElement('option');option.textContent=name;select.append(option)}
  const update=()=>document.getElementById('domainAdvice').textContent=domains[select.value];
  select.onchange=update;update();
})();
