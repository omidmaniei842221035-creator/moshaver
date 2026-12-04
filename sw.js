const C='shahr-advisor-pc-v44',T='shahr-advisor-tts-v3',A='shahr-advisor-asr-v2';
const WASM='/lib/tts/ort-wasm-simd.wasm',WASM_LEN=10551547;   /* اندازهٔ دقیق هستهٔ WebAssembly */
const SHELL=['./','./index.html','./emotion-engine.js','./lib/emotion-conversation.js','./lib/asr/persian-local-asr.js','./lib/asr/whisper/index.js','./lib/asr/whisper/worker.js','./lib/asr/whisper/wasm/whisper-node.js','./lib/asr/whisper/wasm/whisper-node.wasm','./css/enhancements.css','./js/enhancements.js','./js/super-pdf-advisor.js','./lib/tts/fa-reading-lexicon.js','./lib/tts/tts.js','./lib/collections-coach.js','./lib/tts/uccharan.js','./lib/tts/ort.min.js','./lib/tts/tts-worker.js','./lib/tts/fa-ucd.js','./voices/manifest.js','./manifest.webmanifest','./icon.svg','./lib/pdf.min.js','./lib/pdf.worker.min.js','./lib/ocr-core.js','./lib/ocr-fas.js'];
self.addEventListener('install',e=>{
  /* اگر یکی از فایل‌های پوسته در لحظهٔ نصب دریافت نشود، نصب نباید متوقف شود؛ وگرنه مرورگر روی نسخهٔ قبلی می‌ماند */
  e.waitUntil(caches.open(C).then(c=>Promise.all(SHELL.map(u=>c.add(u).catch(()=>null)))).then(()=>self.skipWaiting()));
});
self.addEventListener('activate',e=>{
  e.waitUntil(caches.keys().then(k=>Promise.all(k.filter(x=>x!==C&&x!==T&&x!==A).map(x=>caches.delete(x)))).then(()=>self.clients.claim()).then(()=>self.clients.matchAll({includeUncontrolled:true})).then(cs=>cs.forEach(c=>{try{c.postMessage({type:'sw-updated'})}catch(err){}})));
});
self.addEventListener('fetch',e=>{
  const u=new URL(e.request.url);
  if(e.request.method!=='GET'||u.origin!==self.location.origin)return;
  /* فایل‌های صدا (تکه‌های مدل و هستهٔ WebAssembly) پس از نخستین بارگذاری در حافظهٔ نهان نگه‌داری می‌شوند تا برنامه آفلاین هم کار کند.
     قواعد این مسیر:
       ۱. پاسخ کامل خوانده و اندازه‌اش سنجیده می‌شود؛ پاسخ ناقص (قطع‌شده در میانهٔ دریافت) پذیرفته نمی‌شود و تا سه بار دوباره دریافت می‌شود.
       ۲. ذخیره در حافظهٔ نهان هرگز نباید باعث شکست پاسخ شود (مثلاً وقتی فضای ذخیره‌سازی مرورگر پر است).
       ۳. اگر شبکه در دسترس نبود، نسخهٔ ذخیره‌شده برگردانده می‌شود.
     کدهای برنامه (tts.js و manifest.js) از مسیر پوسته و همیشه از شبکه خوانده می‌شوند تا کاربرِ قبلی همیشه آخرین نسخه را بگیرد. */
  if(/\/(lib\/tts|voices)\//.test(u.pathname)&&/\.(js|wasm|onnx)$/.test(u.pathname)&&!/\/(lib\/tts\/tts\.js|voices\/manifest\.js)$/.test(u.pathname)){
    e.respondWith((async()=>{
      const isWasm=u.pathname===WASM;
      let c=null,cached=null;
      try{c=await caches.open(T);cached=await c.match(e.request)}catch(err){c=null;cached=null}
      if(cached){
        if(!isWasm)return cached;
        try{const b=await cached.clone().arrayBuffer();if(b.byteLength===WASM_LEN)return cached;await c.delete(e.request);cached=null}catch(err){cached=null}
      }
      let last=null;
      for(let i=0;i<3;i++){
        try{
          /* تلاش دوم و سوم با نشانی تازه انجام می‌شود تا نسخهٔ ناقصِ احتمالی در حافظهٔ نهان مرورگر دور زده شود */
          const req=i?new Request(e.request.url+(u.search?'&':'?')+'swr='+i,{method:'GET',credentials:'same-origin'}):e.request;
          const n=await fetch(req);
          if(!n||!n.ok||n.status!==200){last=new Error('پاسخ نامعتبر از سرور ('+(n?n.status:'بدون پاسخ')+')');await new Promise(r=>setTimeout(r,250*(i+1)));continue}
          const cl=n.headers.get('content-length');
          const b=await n.arrayBuffer();
          if(isWasm?b.byteLength!==WASM_LEN:(cl!==null&&b.byteLength!==+cl)){last=new Error('پاسخ ناقص از سرور ('+b.byteLength+' بایت)');await new Promise(r=>setTimeout(r,250*(i+1)));continue}
          const out=new Response(b,{status:200,statusText:n.statusText,headers:n.headers});
          if(c){try{await c.put(e.request,out.clone())}catch(err){/* ذخیره در حافظهٔ نهان نباید پاسخ را خراب کند */}}
          return out;
        }catch(err){last=err;await new Promise(r=>setTimeout(r,250*(i+1)))}
      }
      if(cached)return cached;
      throw last||new Error('دریافت فایل ناموفق بود');
    })());
    return
  }
  /* پوستهٔ برنامه: ابتدا از شبکه (حداکثر ۴ ثانیه انتظار) تا همیشه آخرین نسخه اجرا شود؛ اگر شبکه در دسترس نبود، از حافظهٔ نهان */
  e.respondWith((async()=>{
    let c=null;
    try{c=await caches.open(C)}catch(err){c=null}
    /* درخواست‌های ناوبری با کلید سادهٔ نشانی ذخیره می‌شوند (ذخیرهٔ خودِ درخواست ناوبری در حافظهٔ نهان مجاز نیست) */
    const key=e.request.mode==='navigate'?new Request(u.pathname):e.request;
    const f=fetch(e.request).then(n=>{if(c&&n&&n.ok)c.put(key,n.clone()).catch(()=>{});return n});
    let tm;const to=new Promise((_,rej)=>{tm=setTimeout(()=>rej(new Error('timeout')),4000)});
    try{
      const n=await Promise.race([f,to]);
      if(n&&n.ok)return n;
      const r=c?await c.match(e.request):null;return r||n;
    }catch(err){
      const r=c?await c.match(e.request):null;if(r)return r;
      throw err;
    }finally{clearTimeout(tm)}
  })());
});
