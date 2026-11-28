import {firebaseMessage} from './feedback.js';
import {sdk} from './auth.js';
import {groups,normalize,emptyState,comparable} from './migration.js';
export async function connect(session,state,onChange,status){
 const f=await sdk('firestore');
 let persistent=session.trusted;
 if(persistent){try{const name='lad-idb-check';await new Promise((ok,no)=>{const r=indexedDB.open(name);r.onerror=()=>no(r.error);r.onsuccess=()=>{r.result.close();indexedDB.deleteDatabase(name);ok();};});}catch{persistent=false;}}
 const cache=persistent?f.persistentLocalCache({tabManager:f.persistentMultipleTabManager()}):f.memoryLocalCache();
 const db=f.initializeFirestore(session.app,{localCache:cache},'(default)');
 const base=emptyState(),pending=new Set(),errors=new Map(),acknowledged=new Map(),unsub=[],cached=new Set(groups);
 const ref=(g,id)=>f.doc(db,'users',session.user.uid,g,id);
 const col=g=>f.collection(db,'users',session.user.uid,g);
 const serverPending=new Set(),unavailable=new Set();
 let closed=false,lastSaved=null,validationError=false,imports=0;
 let connectionError=null;
 const diagnostics=()=>({lastSaved,pending:pending.size>0||serverPending.size>0||imports>0,
   failed:errors.size>0||validationError, connectionError:connectionError?firebaseMessage(connectionError):'',
   error:validationError?'Проверьте заполнение полей.':errors.size?firebaseMessage(errors.values().next().value):''});
 function report(){
   if(closed)return;
   const info=diagnostics();
   const message=info.failed?'Ошибка сохранения':!navigator.onLine?'Офлайн':
     connectionError?'Нет связи с облаком':info.pending?'Ожидает синхронизации':
     cached.size?'Подключение…':lastSaved?'Сохранено в облаке':'Синхронизация активна';
   status(message,info);
 }
 function decode(group,snap){
   const row={...snap.data({serverTimestamps:'estimate'}),id:snap.id};
   for(const k of ['createdAt','updatedAt'])if(row[k]?.toDate)row[k]=row[k].toDate().toISOString();
   return normalize(group,row);
 }
 function replace(rows,id,row){const i=rows.findIndex(r=>r.id===id);if(i>=0){if(row)rows.splice(i,1,structuredClone(row));else rows.splice(i,1);}else if(row)rows.push(structuredClone(row));}
 function payload(row){const {id,createdAt,updatedAt,...data}=row;return data;}
 function save(){
   try{return saveChanges();}
   catch(error){
     validationError=true;
     report();return false;
   }
 }
 function saveChanges(){
   if(closed||pending.size||errors.size)return false;
   validationError=false;
   const changes=[];
   for(const group of groups){
     const rows=state[group].map((row,index)=>normalize(group,row,index));
     const originals=new Map(base[group].map(row=>[row.id,row]));
     if(unavailable.has(group)&&rows.length)throw Error('Для сохранения исключений нужны новые правила.');
     for(const row of rows){
       const prior=originals.get(row.id);originals.delete(row.id);
       if(!prior||comparable(prior)!==comparable(row))changes.push({group,id:row.id,prior,row});
     }
     for(const [id,prior] of originals)changes.push({group,id,prior,row:null});
   }
   if(!changes.length){report();return true;}
   const batch=f.writeBatch(db),part=changes.slice(0,400);
   for(const {group,id,prior,row} of part){
     const target=ref(group,id);
     if(!row)batch.delete(target);
     else if(!prior)batch.set(target,{...payload(row),createdAt:f.serverTimestamp(),updatedAt:f.serverTimestamp()});
     else{
       const fields=Object.fromEntries(Object.entries(payload(row)).filter(([k,v])=>prior[k]!==v));
       batch.update(target,{...fields,updatedAt:f.serverTimestamp()});
     }
     pending.add(group+'/'+id);replace(base[group],id,row);
   }
   status(navigator.onLine?'Сохранение…':'Офлайн',diagnostics());
   return batch.commit().then(()=>{
     for(const {group,id,row} of part){
       const key=group+'/'+id;
       if(!acknowledged.has(key))continue;
       const remote=acknowledged.get(key),local=state[group].find(r=>r.id===id);
       acknowledged.delete(key);
       const edits=row&&local?Object.fromEntries(Object.entries(local).filter(([k,v])=>row[k]!==v)):{};
       replace(base[group],id,remote);
       if(local&&remote)replace(state[group],id,{...remote,...edits});
     }
     pending.clear();
     lastSaved=new Date();
     if(!closed)save();
     report();return true;
   },err=>{
     for(const {group,id,prior} of part){replace(base[group],id,prior);errors.set(group+'/'+id,err);acknowledged.delete(group+'/'+id);}
     pending.clear();report();return false;
   });
 }
 function close(){closed=true;unsub.forEach(fn=>fn());window.removeEventListener('online',report);window.removeEventListener('offline',report);}
 try{
 await Promise.all(groups.map(g=>new Promise((ok,no)=>{
   unsub.push(f.onSnapshot(g==='settings'?ref(g,'preferences'):col(g),{includeMetadataChanges:true},snap=>{
     if(closed)return;
     try{
       if(snap.metadata.hasPendingWrites)serverPending.add(g);else serverPending.delete(g);
       if(snap.metadata.fromCache)cached.add(g);else cached.delete(g);
       let changed=false;
       const changes=g==='settings'?[{doc:snap,type:snap.exists()?'modified':'removed'}]:snap.docChanges({includeMetadataChanges:true});
       for(const change of changes){
         const id=change.doc.id,key=g+'/'+id;
         const prior=base[g].find(r=>r.id===id),local=state[g].find(r=>r.id===id);
         if(errors.has(key)||change.doc.metadata.hasPendingWrites)continue;
         if(pending.has(key)){
           if(!snap.metadata.fromCache)acknowledged.set(key,change.type==='removed'?null:decode(g,change.doc));
           continue;
         }
         // Keep edits made during the debounce interval; accept unrelated remote fields.
         const dirty=local&&prior?Object.fromEntries(Object.entries(local).filter(([k,v])=>v!==prior[k])):null;
         const row=change.type==='removed'?null:decode(g,change.doc);
         replace(base[g],id,row);replace(state[g],id,row&&dirty?{...row,...dirty}:row);changed=true;
       }
       if(!snap.metadata.fromCache||persistent)ok();
       else if(!navigator.onLine)no(new Error('Cloud data unavailable offline'));
       if(changed)onChange();report();
     }catch(e){status('Ошибка структуры облачных данных');no(e);}
   },err=>{
     if(['dayOverrides','lessonOverrides'].includes(g)&&err.code==='permission-denied'){
       unavailable.add(g);cached.delete(g);ok();report();return;
     }
     connectionError=err;report();no(err);
   }));
 })));
 }catch(e){close();throw e;}
 window.addEventListener('online',report);window.addEventListener('offline',report);
 return {save,close,persistent,get exceptionsReady(){return unavailable.size===0;},
 async clearCache() {
   close();
   await f.terminate(db);
   await f.clearIndexedDbPersistence(db);
 },
 retry(){errors.clear();save();},get dirty(){const info=diagnostics();return info.pending||info.failed;},
 async importRows(items){
   if(items.some(item=>unavailable.has(item.group)))throw Error('Для импорта исключений нужны новые правила.');
   if(diagnostics().pending||diagnostics().failed)throw Error('Сначала завершите синхронизацию');
   imports++;report();
   try{
   for(let i=0;i<items.length;i+=100){
     const part=items.slice(i,i+100);
     const written=await f.runTransaction(db,async tx=>{
       let hasWrites=false;
       const snaps=await Promise.all(part.map(x=>tx.get(ref(x.group,x.row.id))));
       part.forEach(({group,row},j)=>{
         if(snaps[j].exists()){if(comparable(decode(group,snaps[j]))!==comparable(row))throw Error('Конфликт '+group+'/'+row.id);return;}
         tx.set(ref(group,row.id),{...payload(row),createdAt:f.serverTimestamp(),updatedAt:f.serverTimestamp()});
         hasWrites=true;
       });
       return hasWrites;
     });
     await Promise.all(part.map(async({group,row})=>{
       const snap=await f.getDocFromServer(ref(group,row.id));
       if(!snap.exists()||comparable(decode(group,snap))!==comparable(row))throw Error('Проверка импорта не завершена');
     }));
     if(written)lastSaved=new Date();
   }
   }finally{imports--;report();}
 }};
}
