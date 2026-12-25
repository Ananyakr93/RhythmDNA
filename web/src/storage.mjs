const name='RhythmDNA-local-v1';let dbPromise;
function open(){
 if(!dbPromise)dbPromise=new Promise((resolve,reject)=>{
  if(!('indexedDB'in globalThis)){reject(Error('Local IndexedDB unavailable'));return;}
  const request=indexedDB.open(name,1);
  request.onupgradeneeded=()=>{const db=request.result;const s=db.createObjectStore('sessions',{keyPath:'id'});s.createIndex('date','date');db.createObjectStore('calibrations',{keyPath:'id'});db.createObjectStore('settings',{keyPath:'id'});};
  request.onsuccess=()=>resolve(request.result);request.onerror=()=>reject(request.error);
 });
 return dbPromise;
}
export async function saveSession(session){
 const db=await open();return new Promise((resolve,reject)=>{const tx=db.transaction('sessions','readwrite');tx.objectStore('sessions').put(session);tx.oncomplete=resolve;tx.onerror=()=>reject(tx.error);});
}
export async function sessions(limit=100){
 const db=await open();return new Promise((resolve,reject)=>{const tx=db.transaction('sessions','readonly'),r=tx.objectStore('sessions').index('date').openCursor(null,'prev');const rows=[];r.onsuccess=()=>{const c=r.result;if(c&&rows.length<limit){rows.push(c.value);c.continue();}else resolve(rows);};r.onerror=()=>reject(r.error);});
}
export async function clearSessions(){
 const db=await open();return new Promise((resolve,reject)=>{const tx=db.transaction(['sessions','calibrations','settings'],'readwrite');for(const k of ['sessions','calibrations','settings'])tx.objectStore(k).clear();tx.oncomplete=resolve;tx.onerror=()=>reject(tx.error);});
}
