const CACHE='rhythmdna-local-9';
// Cache the essential standalone app shell first. Optional worklet is separate.
const REQUIRED=['./','./index.html'];
const OPTIONAL=['./icon.svg','./manifest.webmanifest','./src/worklet.mjs','./src/dsp.mjs'];
async function cacheWithRetry(cache,path,required){
 for(let i=0;i<4;i++){
  try{const response=await fetch(path,{cache:'reload'});if(!response.ok)throw Error(response.status);await cache.put(path,response);return;}
  catch(e){if(i===3&&required)throw e;await new Promise(r=>setTimeout(r,150*(i+1)));}
 }
}
self.addEventListener('install',e=>{e.waitUntil((async()=>{const c=await caches.open(CACHE);for(const f of REQUIRED)await cacheWithRetry(c,f,true);for(const f of OPTIONAL)await cacheWithRetry(c,f,false);await self.skipWaiting();})());});
self.addEventListener('activate',e=>{e.waitUntil(caches.keys().then(keys=>Promise.all(keys.filter(k=>k.startsWith('rhythmdna-')&&k!==CACHE).map(k=>caches.delete(k)))).then(()=>self.clients.claim()));});
self.addEventListener('fetch',e=>{if(e.request.method!=='GET'||new URL(e.request.url).origin!==location.origin)return;const path=new URL(e.request.url).pathname;if(e.request.mode==='navigate'&&(path==='/'||path==='/index.html')){e.respondWith(fetch(e.request).catch(()=>caches.match('./')));return;}e.respondWith(caches.match(e.request).then(hit=>hit||fetch(e.request)));});

