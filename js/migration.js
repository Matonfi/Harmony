import {gradeScale,validPercent} from './grading.js';
export const fields={
 subjects:{name:'name',short:'text',color:'color',teacher:'text',room:'text',order:'order',archived:'bool',startDate:'date?',endDate:'date?'},
 notes:{title:'text',body:'body',subjectId:'id?',tag:'tag',date:'date?',pinned:'bool'},
 tasks:{subjectId:'id?',title:'name',details:'body',due:'date',done:'bool',noteId:'id?'},
 grades:{subjectId:'id',title:'name',percent:'percent?',letter:'letter',date:'date',comment:'body'},
 schedule:{subjectId:'id',weekday:'weekday',start:'time',end:'time',room:'text',startDate:'date?',endDate:'date?'},
 events:{subjectId:'id?',title:'name',date:'date',start:'time',end:'time',room:'text',kind:'kind',comment:'body'},
 periods:{name:'name',startDate:'date',endDate:'date'},
 exams:{subjectId:'id',periodId:'id',required:'bool',percent:'percent?',weightPercent:'percent?',date:'date?',comment:'body'},
 dayOverrides:{date:'date',status:'dayStatus',comment:'text'},
 lessonOverrides:{scheduleId:'id',originalDate:'date',status:'lessonStatus',attendance:'attendance',newDate:'date?',newStart:'time?',newEnd:'time?',room:'text?',comment:'text'},
 settings:{mode:'mode',month:'month',months:'months',startDate:'date',endDate:'date',periodId:'id?'}
};
export const groups=Object.keys(fields);
export const emptyState=()=>Object.fromEntries([['version',3],...groups.map(k=>[k,[]])]);
export const validId=s=>typeof s==='string'&&s.length<=200&&/^[\p{L}\p{N}_-]+$/u.test(s)&&!/^__.*__$/.test(s);
export function validDate(s){
 if(typeof s!=='string'||!/^\d{4}-\d\d-\d\d$/.test(s))return false;
 const d=new Date(s+'T12:00:00Z');
 return !isNaN(d)&&d.toISOString().slice(0,10)===s;
}
const types={text:v=>typeof v==='string'&&v.length<=2000,name:v=>types.text(v)&&v.trim().length>0,body:v=>typeof v==='string'&&new TextEncoder().encode(v).length<=800000,
 id:validId,date:validDate,percent:validPercent,order:v=>Number.isInteger(v)&&v>=0&&v<=1000000,weekday:v=>Number.isInteger(v)&&v>=1&&v<=7,months:v=>Number.isInteger(v)&&v>=1&&v<=120,
 dayStatus:v=>['study','rest','holiday','sick','absent'].includes(v),
 lessonStatus:v=>['scheduled','cancelled'].includes(v),
 attendance:v=>['unmarked','present','sick','absent'].includes(v),
 time:v=>typeof v==='string'&&/^([01]\d|2[0-3]):[0-5]\d$/.test(v),month:v=>validDate(v+'-01'),bool:v=>typeof v==='boolean',color:v=>typeof v==='string'&&/^#[0-9a-f]{6}$/i.test(v),
 letter:v=>gradeScale.some(r=>r.letter===v),tag:v=>['lecture','idea','question'].includes(v),kind:v=>['event','lesson'].includes(v),mode:v=>['months','range','semester'].includes(v)};
export function normalize(group,raw,index=0){
 const defaults={subjects:{order:index,archived:false,startDate:null,endDate:null},grades:{percent:null,comment:''},tasks:{noteId:null},events:{comment:''},schedule:{startDate:null,endDate:null}};
 const row={...defaults[group],...raw};
 if(group==='grades'&&typeof row.letter==='string')row.letter=row.letter.replace('−','-');
 const occurrenceKey=group==='lessonOverrides'&&validId(row.scheduleId)&&row.id===row.scheduleId+'_'+row.originalDate;
 if((!validId(row.id)&&!occurrenceKey)||Object.keys(row).some(k=>!Object.hasOwn(fields[group],k)&&!['id','updatedAt','createdAt'].includes(k)))throw Error('Неизвестные поля или неверный ID в '+group);
 for(const [k,type] of Object.entries(fields[group])){
   if(type.endsWith('?')&&row[k]===null)continue;
   if(!types[type.replace('?','')](row[k]))throw Error('Некорректное поле '+group+'.'+k);
 }
 if(row.startDate&&row.endDate&&row.startDate>row.endDate||row.start&&row.end<=row.start)throw Error('Неверные границы времени');
 for(const k of ['createdAt','updatedAt'])if(row[k]!==undefined&&(typeof row[k]!=='string'||isNaN(Date.parse(row[k]))))throw Error('Неверная метка времени');
 if(group==='notes'&&(!row.createdAt||!row.updatedAt))throw Error('Отсутствует дата заметки');
 if(group==='dayOverrides'&&row.id!==row.date)throw Error('ID статуса дня не совпадает с датой');
 if(group==='lessonOverrides'&&(row.id!==row.scheduleId+'_'+row.originalDate||
   (row.newStart===null)!==(row.newEnd===null)||row.newStart&&row.newStart>=row.newEnd))throw Error('Неверные данные исключения занятия');
 if(group==='settings'&&row.id!=='preferences')throw Error('Неизвестный документ настроек');
 return row;
}
export function migrate(raw){
 if(![1,2,3].includes(raw?.version))throw Error('Неизвестная версия копии Лада');
 const data=emptyState();
 for(const group of groups){
   const rows=raw[group]??((raw.version===1&&['exams','periods','settings'].includes(group)||raw.version<3&&['dayOverrides','lessonOverrides'].includes(group))?[]:null);
   if(!Array.isArray(rows))throw Error('Отсутствует раздел '+group);
   data[group]=rows.map((r,i)=>normalize(group,r,i));
   if(new Set(data[group].map(r=>r.id)).size!==rows.length)throw Error('Повтор ID в '+group);
 }
 const ids=g=>new Set(data[g].map(r=>r.id));
 const subjects=ids('subjects'),notes=ids('notes'),periods=ids('periods'),schedule=ids('schedule'),pairs=new Set();
 for(const group of groups)for(const r of data[group]){
   if(r.subjectId&&!subjects.has(r.subjectId)||r.noteId&&!notes.has(r.noteId)||r.periodId&&!periods.has(r.periodId)||group==='events'&&schedule.has(r.id)||group==='lessonOverrides'&&!schedule.has(r.scheduleId)&&!data.events.some(e=>e.id===r.scheduleId))throw Error('Нарушена связь в '+group);
   if(group==='exams'){const key=JSON.stringify([r.subjectId,r.periodId]);if(pairs.has(key))throw Error('Повтор экзамена');pairs.add(key);}
 }
 return data;
}
export function comparable(row){
 return JSON.stringify(Object.entries(row).filter(([k])=>!['createdAt','updatedAt'].includes(k)).sort(([a],[b])=>a.localeCompare(b)));
}
export function mergePlan(current,incoming){
 const merged=structuredClone(current),added=[],conflicts=[];
 for(const group of groups)for(const row of incoming[group]){
   const existing=merged[group].find(r=>r.id===row.id);
   if(!existing){merged[group].push(row);added.push({group,row});}
   else if(comparable(existing)!==comparable(row))conflicts.push(group+'/'+row.id);
 }
 return {merged:migrate(merged),added,conflicts};
}
