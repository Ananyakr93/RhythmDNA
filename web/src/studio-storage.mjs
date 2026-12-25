const DB='RhythmDNA-studio-v2';let promise;
function open(){if(!promise)promise=new Promise((resolve,reject)=>{const r=indexedDB.open(DB,1);r.onupgradeneeded=()=>r.result.createObjectStore('items',{keyPath:'id'});r.onsuccess=()=>resolve(r.result);r.onerror=()=>reject(r.error)});return promise}
export async function studioGet(id){const db=await open();return new Promise((resolve,reject)=>{const r=db.transaction('items').objectStore('items').get(id);r.onsuccess=()=>resolve(r.result);r.onerror=()=>reject(r.error)})}
export async function studioPut(item){const db=await open();return new Promise((resolve,reject)=>{const tx=db.transaction('items','readwrite');tx.objectStore('items').put(item);tx.oncomplete=resolve;tx.onerror=()=>reject(tx.error);tx.onabort=()=>reject(tx.error||Error('Local save aborted'))})}
export async function studioList(prefix=''){const db=await open();return new Promise((resolve,reject)=>{const r=db.transaction('items').objectStore('items').getAll();r.onsuccess=()=>resolve(r.result.filter(x=>x.id.startsWith(prefix)));r.onerror=()=>reject(r.error)})}
export async function studioRemove(id){const db=await open();return new Promise((resolve,reject)=>{const tx=db.transaction('items','readwrite');tx.objectStore('items').delete(id);tx.oncomplete=resolve;tx.onerror=()=>reject(tx.error)})}
export async function studioClear(){const db=await open();return new Promise((resolve,reject)=>{const tx=db.transaction('items','readwrite');tx.objectStore('items').clear();tx.oncomplete=resolve;tx.onerror=()=>reject(tx.error)})}

