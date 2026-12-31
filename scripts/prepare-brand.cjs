// Run with Playwright available and CHROME_PATH pointing to a Chromium executable.
// Original files are read-only. Output is restricted to docs/brand-2027/clean.
const { chromium } = require('playwright');
const fs = require('node:fs');
const path = require('node:path');
const src = path.resolve('docs/brand-2027/originals');
const dest = path.resolve('docs/brand-2027/clean');
const names = {
  'logo-dark': 'Gemini_Generated_Image_62083bbfa1a87e6e (1)(1).png',
  'logo-gold': 'Gemini_Generated_Image_62083bbfa1a87e6e (2)(1).png',
  'symbol-gold': 'Gemini_Generated_Image_62083bbfa1a87e6e (3)(1).png',
  'logo-light': 'Gemini_Generated_Image_62083bbfa1a87e6e.png',
  'logo-mono': 'Gemini_Generated_Image_d21984a4c5fee0d6 (1)(2).webp',
  'logo-champagne': 'Gemini_Generated_Image_d21984a4c5fee0d6 (2)(1).png',
  'logo-metallic': 'Gemini_Generated_Image_d21984a4c5fee0d6(1).png',
  'app-icon': 'Gemini_Generated_Image_d21984a4c5fee0d6 (1)(1).webp',
  'splash': 'Gemini_Generated_Image_d21984a4c5fee0d6.jpeg'
};
(async () => {
  fs.mkdirSync(dest,{recursive:true});
  const browser=await chromium.launch({executablePath:process.env.CHROME_PATH,headless:true});
  try {
    const page=await browser.newPage();
    for (const [name,file] of Object.entries(names)) {
      const ext=path.extname(file).slice(1).replace('jpg','jpeg');
      const uri='data:image/'+ext+';base64,'+fs.readFileSync(path.join(src,file)).toString('base64');
      const outputs=await page.evaluate(async ({uri,name}) => {
        const image=new Image(); image.src=uri; await image.decode();
        const c=document.createElement('canvas'); c.width=image.width; c.height=image.height;
        const ctx=c.getContext('2d',{willReadFrequently:true}); ctx.drawImage(image,0,0);
        if(name==='splash') {
          const out=document.createElement('canvas');out.width=900;out.height=Math.round(c.height*900/c.width);
          out.getContext('2d').drawImage(c,0,0,out.width,out.height);
          return [['splash.jpg',out.toDataURL('image/jpeg',.92)]];
        }
        const im=ctx.getImageData(0,0,c.width,c.height),d=im.data,w=c.width,h=c.height,n=w*h;
        if(name==='app-icon') {
          // Remove only the near-white background connected to the outer edge.
          const seen=new Uint8Array(n),q=new Int32Array(n);let head=0,tail=0;
          function add(i){if(i<0||i>=n||seen[i])return;const j=i*4;
            if(d[j]>224&&d[j+1]>224&&d[j+2]>224){seen[i]=1;q[tail++]=i;d[j+3]=0}}
          for(let x=0;x<w;x++){add(x);add((h-1)*w+x)}
          for(let y=0;y<h;y++){add(y*w);add(y*w+w-1)}
          while(head<tail){const i=q[head++],x=i%w,y=(i/w)|0;
            if(x)add(i-1);if(x+1<w)add(i+1);if(y)add(i-w);if(y+1<h)add(i+w)}
        } else {
          // Remove tiny detached alpha components while retaining the original strokes.
          const seen=new Uint8Array(n),q=new Int32Array(n);
          for(let i=0;i<n;i++) {
            if(d[i*4+3]<8){d[i*4+3]=0;continue}
            if(seen[i]||d[i*4+3]<24)continue;
            let head=0,tail=0;seen[i]=1;q[tail++]=i;
            while(head<tail){const k=q[head++],x=k%w,y=(k/w)|0;
              for(let dy=-1;dy<=1;dy++)for(let dx=-1;dx<=1;dx++){
                const xx=x+dx,yy=y+dy;if(xx<0||xx>=w||yy<0||yy>=h)continue;
                const j=yy*w+xx;if(!seen[j]&&d[j*4+3]>=24){seen[j]=1;q[tail++]=j}
              }}
            if(tail<12)for(let k=0;k<tail;k++)d[q[k]*4+3]=0;
          }
        }
        ctx.putImageData(im,0,0);
        let l=w,r=0,t=h,b=0;
        for(let y=0;y<h;y++)for(let x=0;x<w;x++)if(d[(y*w+x)*4+3]>=24){
          l=Math.min(l,x);r=Math.max(r,x);t=Math.min(t,y);b=Math.max(b,y)}
        if(l>r)throw Error('Empty image');
        const sw=r-l+1,sh=b-t+1;
        if(name==='app-icon')return [192,512].map(size=>{
          const out=document.createElement('canvas');out.width=out.height=size;
          const scale=(size*.94)/Math.max(sw,sh),ww=sw*scale,hh=sh*scale;
          out.getContext('2d').drawImage(c,l,t,sw,sh,(size-ww)/2,(size-hh)/2,ww,hh);
          return ['icon-'+size+'.png',out.toDataURL('image/png')];
        });
        const out=document.createElement('canvas'),scale=Math.min(1,1200/Math.max(sw,sh));
        out.width=Math.ceil(sw*scale)+12;out.height=Math.ceil(sh*scale)+12;
        out.getContext('2d').drawImage(c,l,t,sw,sh,6,6,sw*scale,sh*scale);
        return [[name+'.png',out.toDataURL('image/png')]];
      },{uri,name});
      for(const [file,url] of outputs)fs.writeFileSync(path.join(dest,file),Buffer.from(url.split(',')[1],'base64'));
    }
  } finally {await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
