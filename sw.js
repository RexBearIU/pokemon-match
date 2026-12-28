const CACHE='pm-shell-58-1',ART='pm-art-10';
const shell=['./','index.html','theme.css','finish.css','plus.css','field.css','terrain.svg','meadow.svg','light.png','icon.svg','manifest.webmanifest','app-192.png','app-512.png','home/7.webp','home/25.webp','home/133.webp',...['extra','opening','mega','features','motifs','vision','person','person-worker','share','data','collection','match-plus','scene','qr','install'].map(x=>x+'.js')];
self.addEventListener('install',e=>e.waitUntil((async()=>{const c=await caches.open(CACHE);await c.addAll(shell.map(f=>new Request(new URL(f,self.registration.scope),{cache:'reload'})));await self.skipWaiting()})()));
self.addEventListener('activate',e=>e.waitUntil((async()=>{for(const k of await caches.keys())if(k.startsWith('pm-')&&k!==CACHE&&k!==ART)await caches.delete(k);await self.clients.claim()})()));
self.addEventListener('fetch',e=>{
 const r=e.request,u=new URL(r.url);
 if(r.method!=='GET'||u.origin!==location.origin)return;
 const art=/\/(art|home)\/\d+\.webp$/.test(u.pathname);
 if(!art&&!shell.some(f=>new URL(f,self.registration.scope).pathname===u.pathname)&&!['multi.bin','portrait-kit.js','portrait-loader.js','person.bin','app-180.png'].includes(u.pathname.split('/').pop()))return;
 e.respondWith((async()=>{
   const c=await caches.open(art?ART:CACHE),saved=await c.match(r,{ignoreSearch:true});
   if(art&&saved)return saved;
   try{
     const response=await fetch(r,art?{}:{cache:'no-cache'});
     if(response.ok&&!response.redirected)try{await c.put(r,response.clone())}catch{}
     return response;
   }catch{
     if(saved)return saved;
     if(art)return (await caches.match('./icon.svg'))||Response.error();
     return Response.error();
   }
 })());
});
