import {dateKey,shiftDate,weekdayFor,eventsOn,dayOverride} from './calendar.js';
import {normalize} from './migration.js';

export function dateRange(first,last){
  if(!dateKey(first)||!dateKey(last)||last<first)throw Error('Проверьте границы периода.');
  const days=[];
  for(let date=first;date<=last;date=shiftDate(date,1)){
    if(days.length===366)throw Error('За один раз можно выбрать до 366 дней.');
    days.push(date);
  }
  return days;
}

// Merge consecutive occurrences of the same weekday without filling gaps in a selection.
function recurrenceRuns(dates){
  const runs=[],previous=new Map();
  for(const date of dates){
    const weekday=weekdayFor(date),run=previous.get(weekday);
    if(run&&shiftDate(run.endDate,7)===date)run.endDate=date;
    else{
      const next={weekday,startDate:date,endDate:date};
      runs.push(next);previous.set(weekday,next);
    }
  }
  return runs;
}

export function planCalendar(state,selection,options,makeId){
  const dates=Array.from(new Set(selection)).sort();
  const writes=[],skipped=[],collisions=[],accepted=[];
  function put(group,row){
    normalize(group,row);
    writes.push({group,row});
  }
  const isAdd=['lesson','repeat'].includes(options.action);
  const linked=state.subjects.find(s=>s.id===options.subjectId);
  if(isAdd&&!linked)throw Error('Выберите предмет.');
  if((isAdd||options.action==='time')&&(!options.start||!options.end||options.start>=options.end))throw Error('Проверьте начало и окончание занятия.');
  for(const date of dates){
    const entries=eventsOn(state,date,{includeCancelled:true});
    if(options.action==='status'){
      if(options.cancelExtras&&['rest','holiday'].includes(options.status)){
        for(const lesson of entries.filter(e=>!e.cancelled&&!e.recurring&&e.kind==='lesson')){
          const old=state.lessonOverrides.find(r=>r.id===lesson.occurrence);
          put('lessonOverrides',{id:lesson.occurrence,scheduleId:lesson.id,originalDate:lesson.originalDate,
            attendance:'unmarked',newDate:null,newStart:null,newEnd:null,room:null,comment:'',...old,status:'cancelled'});
        }
      }
      const previous=dayOverride(state,date);
      if(options.status==='study'&&!options.comment){
        if(previous)writes.push({group:'dayOverrides',remove:previous.id});
      }else if(previous?.status!==options.status||previous?.comment!==options.comment)
        put('dayOverrides',{id:date,date,status:options.status,comment:options.comment});
      continue;
    }
    if(isAdd){
      if(!options.weekdays.includes(weekdayFor(date))||
        (options.skipHolidays&&['rest','holiday'].includes(dayOverride(state,date)?.status))||
        (options.action==='repeat'&&(linked.startDate>date||linked.endDate&&linked.endDate<date||linked.archived))||
        entries.some(e=>e.kind==='lesson'&&e.subjectId===linked.id&&e.start===options.start&&e.end===options.end)||
        (options.action==='repeat'&&state.schedule.some(r=>r.weekday===weekdayFor(date)&&r.subjectId===linked.id&&r.start===options.start&&r.end===options.end&&(!r.startDate||r.startDate<=date)&&(!r.endDate||r.endDate>=date)))){
        skipped.push(date);continue;
      }
      if(entries.some(e=>!e.cancelled&&options.start<e.end&&e.start<options.end))collisions.push(date);
      accepted.push(date);
      if(options.action==='lesson')put('events',{id:makeId('event'),subjectId:linked.id,title:'Дополнительное занятие',kind:'lesson',date,start:options.start,end:options.end,room:options.room,comment:options.comment});
      continue;
    }
    const targets=entries.filter(e=>e.kind==='lesson'&&!e.cancelled&&(!options.subjectId||e.subjectId===options.subjectId));
    for(const lesson of targets){
      const previous=state.lessonOverrides.find(r=>r.id===lesson.occurrence);
      const row={id:lesson.occurrence,scheduleId:lesson.id,originalDate:lesson.originalDate,status:'scheduled',attendance:'unmarked',newDate:null,newStart:null,newEnd:null,room:null,comment:'',...previous};
      if(options.action==='cancel')row.status='cancelled';
      if(options.action==='room'){if(lesson.room===options.room)continue;row.room=options.room;}
      if(options.action==='time'){
        if(lesson.start===options.start&&lesson.end===options.end)continue;
        row.newStart=options.start;row.newEnd=options.end;
        if(targets.length>1||entries.some(e=>!e.cancelled&&e.occurrence!==lesson.occurrence&&options.start<e.end&&e.start<options.end))collisions.push(date);
      }
      put('lessonOverrides',row);
    }
  }
  if(options.action==='repeat')for(const run of recurrenceRuns(accepted))
    put('schedule',{id:makeId('schedule'),subjectId:linked.id,start:options.start,end:options.end,room:options.room,...run});
  return {writes,skipped,collisions:[...new Set(collisions)],accepted};
}

export function planCopy(state,source,target,count,makeId){
  const writes=[],skipped=[],collisions=[],accepted=[];
  for(let i=0;i<count;i++){
    const date=shiftDate(target,i),entries=eventsOn(state,date,{includeCancelled:true});
    for(const e of eventsOn(state,shiftDate(source,i)).filter(e=>e.kind==='lesson')){
      if(entries.some(r=>r.kind==='lesson'&&r.subjectId===e.subjectId&&r.start===e.start&&r.end===e.end)){skipped.push(date);continue;}
      if(entries.some(r=>!r.cancelled&&e.start<r.end&&r.start<e.end))collisions.push(date);
      const row={id:makeId('event'),date,subjectId:e.subjectId,title:'Дополнительное занятие',kind:'lesson',room:e.room,start:e.start,end:e.end,comment:e.comment};
      normalize('events',row);writes.push({group:'events',row});entries.push(row);accepted.push(date);
    }
  }
  return {writes,skipped,collisions,accepted};
}
