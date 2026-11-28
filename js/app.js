import {notify,decision,confirmAction,firebaseMessage} from './feedback.js';
import './disclosure.js';
import {dateRange,planCalendar,planCopy} from './calendar-plan.js';
import * as D from './calendar.js';
import {gradeScale,category,badge,summary,result,validPercent} from './grading.js';
import {migrate,mergePlan,emptyState,validDate,normalize,comparable} from './migration.js';
import {journal,attention,preferences} from './journal.js';
import {journalForms} from './journal-forms.js';
import {enter,paintAvatar} from './auth.js';
import {connect} from './database.js';
import {blocksFor,encodeBody,markdownBody,noteHasStaff,plainBody,templates} from './note-content.js';
import {downloadNote,mountNote} from './note-editor.js';
const session=await enter();
let database=null, ready=false, cloudStatus='Подключение…', lowOnly=false;
let cloudInfo={lastSaved:null,pending:false,failed:false};
let composer,editorBody,noteScroll=0,noteSort='updatedAt',editorConflict=null;
const noteHistory=new Map(),noteIndex=new WeakMap();
let agendaDate, calendarSection='calendar', attendancePeriod;
const LEGACY='lad-theory-personal-v1';
  var STORAGE_KEY = 'lad-theory-personal-v2';
  var main = document.getElementById('main');
  var modal = document.getElementById('modal');
  var modalBody = document.getElementById('modal-body');
  var invalidLocalData=false, storageProblem = false, saveTimer = null, modalReturnFocus = null, modalContext = null;
  var importCandidate = null, migrationSource = null;
  const draftKey=session?.trusted?'lad-draft-'+session.user.uid:null;
  function writeDraft(note){
    if(!draftKey)return;
    try{localStorage.setItem(draftKey,JSON.stringify(note));}catch{toast('Черновик доступен только во вкладке. Скачайте JSON.');}
  }
  async function restoreDraft(){
    if(!draftKey)return;
    try{
      const raw=localStorage.getItem(draftKey);if(!raw)return;
      const note=normalize('notes',JSON.parse(raw));
      const cloud=state.notes.find(n=>n.id===note.id);
      if(cloud&&comparable(note)===comparable(cloud)){localStorage.removeItem(draftKey);return;}
      if(await confirmAction('Есть локальный черновик заметки. Открыть восстановленную копию?')){
        note.id=uid('note');if(note.subjectId&&!subject(note.subjectId))note.subjectId=null;
        state.notes.unshift(note);database.save();openNote(note.id);
      }
    }catch{toast('Черновик не удалось прочитать.');}
  }
  var palette = ['#7464d2','#dc9964','#558e85','#6588bd','#bc7e9c','#9a9460'];
  var weekdays = ['Понедельник','Вторник','Среда','Четверг','Пятница','Суббота','Воскресенье'];
  var shortDays = ['Пн','Вт','Ср','Чт','Пт','Сб','Вс'];
  var navItems = [{id:'today',name:'Сегодня',icon:'home'},{id:'subjects',name:'Предметы',icon:'book'},{id:'notes',name:'Заметки',icon:'note'},{id:'calendar',name:'Календарь',icon:'calendar'},{id:'journal',name:'Журнал',icon:'grade'}];
  var state = session?emptyState():readState();
  var ui = {view:'today',subjectId:state.subjects[0] ? state.subjects[0].id : null,subjectTab:'overview',noteId:null,noteFilter:'all',noteQuery:'',noteSubject:'all',preview:false,taskFilter:'open',calendarDate:D.dateKey(new Date()),calendarMode:window.innerWidth<=680?'day':'week'};
  function esc(value) { return String(value==null?'':value).replace(/[&<>"']/g,function(c){return {'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c];}); }
  function icon(name, size) { return '<svg class="icon'+(size?' '+size:'')+'" aria-hidden="true"><use href="#i-'+name+'"/></svg>'; }
  function btn(label,action,kind,extra,symbol) { return '<button type="button" class="button '+(kind||'')+'" data-action="'+action+'" '+(extra||'')+'>'+(symbol?icon(symbol,'sm'):'')+label+'</button>'; }
  function ibtn(label,action,symbol,extra,active) {var extraClass=(extra||'').match(/^class="([^"]+)"$/);return '<button type="button" class="icon-button'+(active?' active':'')+(extraClass?' '+esc(extraClass[1]):'')+'" data-action="'+action+'" '+(extraClass?'':(extra||''))+' aria-label="'+esc(label)+'" title="'+esc(label)+'">'+icon(symbol,'sm')+'</button>';}
  function textBtn(label,action,extra) {return '<button type="button" class="text-button" data-action="'+action+'" '+(extra||'')+'>'+label+'</button>';}
  function uid(prefix) {return prefix+'-'+(window.crypto&&crypto.randomUUID?crypto.randomUUID():Date.now().toString(36)+'-'+Math.random().toString(36).slice(2,9));}
  function localDate(key) {var p=String(key).split('-').map(Number); return new Date(p[0],p[1]-1,p[2]);}
  function dateLabel(key,options) {if(!key)return '';return localDate(key).toLocaleDateString('ru-RU',options||{day:'numeric',month:'long'});}
  function todayKey(){return D.dateKey(new Date());}
  function plural(n,one,few,many) {var a=Math.abs(n)%100,b=a%10;return n+' '+(a>10&&a<20?many:b===1?one:b>=2&&b<=4?few:many);}
  function score(value){return value==null?'—':value.toFixed(2).replace('.',',');}
  function subject(id){return state.subjects.find(function(s){return s.id===id;})||null;}
  function subjectName(id){var s=subject(id);return s?s.name:'Без предмета';}
  function subjectColor(id){var s=subject(id);return s?s.color:'var(--muted)';}
  function colorAttr(id){return 'style="--subject-color:'+subjectColor(id)+'"';}
  function subjectPill(id){if(!subject(id))return '<span class="chip neutral">Без предмета</span>';return '<span class="chip" '+colorAttr(id)+'>'+esc(subjectName(id))+'</span>';}
  function noteInfo(note){
    const prior=noteIndex.get(note);
    if(prior?.body===note.body)return prior;
    const info={body:note.body,text:plainBody(note.body),staff:noteHasStaff(note.body)};
    noteIndex.set(note,info);return info;
  }
  function noteSummary(note){return noteInfo(note).text.replace(/\s+/g,' ').slice(0,180);}
  function updatedLabel(note){var key=D.dateKey(new Date(note.updatedAt));return key===todayKey()?'Сегодня':dateLabel(key,{day:'numeric',month:'short'});}
  function footer(){return '<footer class="page-footnote"><span>'+icon('lock','sm')+(session?'Личное пространство · Firestore':'Локальный режим · данные в этом браузере')+'</span><span>Лад / кабинет теоретика</span></footer>';}
  function empty(title,body,button,small){return '<div class="empty'+(small?' small-empty':'')+'"><div class="empty-icon">'+icon('note')+'</div><h3>'+esc(title)+'</h3><p>'+esc(body)+'</p>'+(button||'')+'</div>';}
  function warn(){return storageProblem?'<div class="storage-warning" role="alert">Не удалось сохранить данные в браузере. Текущие изменения доступны в этой вкладке — скачай резервную копию в настройках.</div>':'';}
  function validTime(s){return typeof s==='string'&&/^([01]\d|2[0-3]):[0-5]\d$/.test(s);}
  function readState(){
    try{const raw=localStorage.getItem(STORAGE_KEY)||localStorage.getItem(LEGACY);return raw?migrate(JSON.parse(raw)):emptyState();}
    catch(e){invalidLocalData=true;storageProblem=true;toast('Не удалось прочитать записи: '+e.message);return emptyState();}
  }
  function persist(){
    clearTimeout(saveTimer);saveTimer=null;
    if(session){try{database?.save();return true;}catch(e){notify(firebaseMessage(e),'error');return false;}}
    if(invalidLocalData){toast('Исходный файл повреждён. Новые записи можно скачать в JSON.');return false;}
    try{localStorage.setItem(STORAGE_KEY,JSON.stringify(state));storageProblem=false;updateSidebarSync('Сохранено в браузере');var el=document.getElementById('save-status');if(el)el.textContent='Сохранено в браузере';return true;}
    catch(e){storageProblem=true;updateSidebarSync('Ошибка сохранения');var el=document.getElementById('save-status');if(el)el.textContent='Не сохранено · скачай копию';toast('Браузер не сохранил изменения. Скачай копию в настройках.');return false;}
  }
  function queueSave(){
    clearTimeout(saveTimer);
    saveTimer=setTimeout(persist,800);
    if(session)showCloudStatus(cloudStatus,cloudInfo);
    else{const status=document.getElementById('save-status');if(status)status.textContent='Сохраняется…';}
  }
  function showCloudStatus(text,info){
    if(saveTimer&&info&&!info.failed&&!info.connectionError){
      info={...info,pending:true};
      text=navigator.onLine?'Ожидает синхронизации':'Офлайн';
    }
    cloudStatus=text;
    if(info)cloudInfo=info;
    const banner=document.getElementById('connection-status');
    banner.textContent=cloudInfo.error||(!navigator.onLine?
      (cloudInfo.pending?'Офлайн · изменения ожидают подключения':'Офлайн'):cloudInfo.connectionError||'');
    banner.hidden=!banner.textContent;
    refreshProfileStatus();
    updateSidebarSync(text);
    document.getElementById('top-storage-status').textContent=text;
    const noteStatus=document.getElementById('save-status');
    if(noteStatus)noteStatus.textContent=text;
  }
  function flush(){if(saveTimer)persist();}
  function toast(message){
    const level=/ошибк|не удалось|отклон|заблокир/i.test(message)?'error':/дождитесь|лимит|сначала|несинхрониз/i.test(message)?'warning':/сохранен|удален|добавлен|обновл|скопирован|создан|закрепл/i.test(message)?'success':'info';
    notify(message,level);
  }
  function activeSubjects(){return state.subjects.filter(s=>!s.archived).sort((a,b)=>(a.order??0)-(b.order??0));}
  function renderNav(){
    document.getElementById('desktop-nav').innerHTML=navItems.map(function(n){var active=ui.view===n.id||(ui.view==='subject'&&n.id==='subjects');return '<button class="nav-item" data-action="navigate" data-view="'+n.id+'" title="'+esc(n.name)+'" aria-label="'+esc(n.name)+'"'+(active?' aria-current="page"':'')+'>'+icon(n.icon)+'<span>'+n.name+'</span>'+(n.id==='notes'?'<span class="nav-count">'+state.notes.length+'</span>':'')+'</button>';}).join('');
    document.getElementById('mobile-nav').innerHTML=navItems.map(function(n){var active=ui.view===n.id||(ui.view==='subject'&&n.id==='subjects');return '<button data-action="navigate" data-view="'+n.id+'"'+(active?' aria-current="page"':'')+'>'+icon(n.icon)+'<span>'+n.name+'</span></button>';}).join('');
    const subjectList=document.getElementById('sidebar-subjects');
    const scrollTop=subjectList.scrollTop;
    subjectList.innerHTML=activeSubjects().map(function(s){return '<button class="side-subject'+(ui.view==='subject'&&ui.subjectId===s.id?' active':'')+'" data-action="open-subject" data-id="'+esc(s.id)+'" title="'+esc(s.name)+'" aria-label="'+esc(s.name)+'" style="--subject-color:'+s.color+'"><span class="subject-dot"></span><span>'+esc(s.name)+'</span></button>';}).join('');
    subjectList.scrollTop=scrollTop;
    document.getElementById('topbar-section').textContent=ui.view==='subject'?subjectName(ui.subjectId):(navItems.find(function(n){return n.id===ui.view;})||navItems[0]).name;
  }
  function render(){
    document.body.classList.toggle('editing-note',ui.view==='notes'&&!!ui.noteId);
    renderNav();
    var content=ui.view==='today'?renderToday():ui.view==='subjects'?renderSubjects():ui.view==='subject'?renderSubject():ui.view==='notes'?renderNotes():ui.view==='journal'?journal(state,todayKey(),lowOnly):renderCalendar();
    const previousList=document.getElementById('note-list-items');
    if(previousList?.offsetHeight)noteScroll=previousList.scrollTop;
    main.innerHTML=warn()+content+footer();
    composer=null;
    if(ui.view==='notes')attachComposer();
    var titleInput=document.getElementById('note-title');
    if(titleInput){titleInput.style.height='auto';titleInput.style.height=titleInput.scrollHeight+'px';}
    document.title=(ui.view==='subject'?subjectName(ui.subjectId):document.getElementById('topbar-section').textContent)+' — Лад';
  }
  function navigate(view){
    flush();ui.view=view;
    if(view==='notes'){ui.noteQuery='';ui.noteFilter='all';ui.noteSubject='all';if(window.innerWidth<=680)ui.noteId=null;else if(!state.notes.some(function(n){return n.id===ui.noteId;}))ui.noteId=state.notes[0]?state.notes[0].id:null;}
    render();window.scrollTo(0,0);
  }
  function openSubject(id,tab){flush();ui.subjectId=id;ui.subjectTab=tab||'overview';ui.view='subject';render();window.scrollTo(0,0);}
  function openNote(id){flush();ui.view='notes';ui.noteId=id;ui.noteSubject='all';ui.noteFilter='all';ui.noteQuery='';ui.preview=true;render();window.scrollTo(0,0);}
  function subjectCard(s){
    var count=state.notes.filter(function(n){return n.subjectId===s.id;}).length;
    var avg=summary(state.grades.filter(function(g){return g.subjectId===s.id;}));
    return '<article class="subject-card" style="--subject-color:'+s.color+'"><div class="subject-card-top"><span class="subject-symbol">'+icon(s.id==='solfege'?'music':'book')+'</span></div><button class="subject-card-title" data-action="open-subject" data-id="'+esc(s.id)+'">'+esc(s.name)+(s.archived?' · Архив':'')+'</button><div class="meta">'+esc(s.teacher||'Личный предмет')+'</div><div class="subject-card-footer"><span>'+plural(count,'запись','записи','записей')+'</span><span class="score">'+badge(avg.mean)+(avg.partial?' · неполные данные':'')+'</span></div></article>';
  }
  function taskRows(tasks,limit){
    if(!tasks.length)return empty('Здесь всё сделано','Можно спокойно перейти к следующему предмету.',null,true);
    return tasks.slice(0,limit||tasks.length).map(function(t){
      var isPast=t.due<todayKey(),isToday=t.due===todayKey();
      var due=t.done?'Готово':isToday?'Сегодня':t.due===D.dateKey(D.addDays(new Date(),1))?'Завтра':dateLabel(t.due,{day:'numeric',month:'short'});
      return '<div class="task-row'+(t.done?' done':'')+'"><input class="task-check" type="checkbox" data-task-check="'+esc(t.id)+'"'+(t.done?' checked':'')+' aria-label="'+esc((t.done?'Вернуть в работу: ':'Отметить выполненным: ')+t.title)+'"><div class="task-body"><button class="task-title" data-action="edit-task" data-id="'+esc(t.id)+'">'+esc(t.title)+'</button><div class="task-subline"><span class="task-subject" '+colorAttr(t.subjectId)+'><span class="subject-dot"></span>'+esc(subjectName(t.subjectId))+'</span>'+(isPast&&!t.done?'<span class="chip neutral">Срок прошёл</span>':'')+'</div></div><span class="task-due'+(isPast&&!t.done?' overdue':isToday&&!t.done?' urgent':'')+'">'+esc(due)+'</span></div>';
    }).join('');
  }
  function eventButton(e,kind){
    var attrs='data-action="open-event" data-id="'+esc(e.occurrence)+'" data-date="'+e.date+'" '+colorAttr(e.subjectId);
    if(kind==='week')return '<button class="week-event" draggable="true" '+attrs+'><span class="event-time">'+e.start+'–'+e.end+'</span><strong>'+esc(e.title)+'</strong><span class="event-room">'+esc([e.teacher,D.formatRoom(e.room),!e.recurring&&e.kind==='lesson'?'Дополнительное занятие':''].filter(Boolean).join(' · '))+'</span>'+lessonBadge(e.status)+(e.kind==='lesson'?lessonBadge(e.attendance):'')+'</button>';
    return '<div class="schedule-item"><div class="schedule-time">'+e.start+'<small>'+e.end+'</small></div><button class="schedule-event" '+attrs+'><strong>'+esc(e.title)+'</strong><span class="meta">'+esc([e.teacher,D.formatRoom(e.room),!e.recurring&&e.kind==='lesson'?'Доп. занятие':''].filter(Boolean).join(' · '))+'</span></button></div>';
  }
  function recentNotes(notes){
    return notes.map(function(n){return '<button class="recent-note" data-action="open-note" data-id="'+esc(n.id)+'">'+subjectPill(n.subjectId)+'<h3>'+esc(n.title||'Без названия')+'</h3><p>'+esc(noteSummary(n))+'</p></button>';}).join('');
  }
  function dateAttrs(date,subjectId){
    return 'data-date="'+esc(date)+'" data-subject="'+esc(subjectId||'')+'"';
  }
  function dayStatusLine(date){
    const day=D.dayOverride(state,date);
    return day?'<span class="day-status day-'+esc(day.status)+'">'+D.dayLabels[day.status]+(day.comment?' · '+esc(day.comment):'')+'</span>':'';
  }
  function weekStrip(date){
    const start=D.dateKey(D.startOfWeek(date));
    return '<div class="agenda-navigation"><div class="button-row">'+
      btn('Предыдущая неделя','agenda-shift','compact','data-delta="-7"')+
      btn('Сегодня','agenda-shift','compact','data-delta="0"')+
      btn('Следующая неделя','agenda-shift','compact','data-delta="7"')+
      '</div><div class="agenda-days">'+shortDays.map((day,i)=>{
        const key=D.shiftDate(start,i);
        return '<button data-action="agenda-date" data-date="'+key+'" aria-label="'+esc(dateLabel(key,{weekday:'long',day:'numeric',month:'long'}))+
          '" aria-pressed="'+(key===date)+'">'+day+'<strong>'+Number(key.slice(-2))+'</strong></button>';
      }).join('')+'</div></div>';
  }
  function lessonBadge(key){
    const labels={...D.attendanceLabels,scheduled:'Запланировано',cancelled:'Отменено',moved:'Перенесено'};
    return '<span class="lesson-badge badge-'+key+'">'+labels[key]+'</span>';
  }
  function lessonCard(lesson){
    const date=lesson.date,sid=lesson.subjectId;
    const attrs=dateAttrs(date,sid),ref=attrs+' data-id="'+esc(lesson.occurrence)+'"';
    const notes=state.notes.filter(n=>n.date===date&&n.subjectId===sid);
    const tasks=sid?state.tasks.filter(t=>t.subjectId===sid&&(!t.done||t.due===date)):[];
    const grades=state.grades.filter(g=>g.date===date&&g.subjectId===sid);
    return '<article class="agenda-lesson" '+colorAttr(sid)+'><time>'+esc(lesson.start)+'<small>'+esc(lesson.end)+'</small></time>'+
      '<lad-fold><button type="button" class="fold-trigger" aria-expanded="false"><span><strong>'+esc(lesson.title)+'</strong><small>'+esc([!lesson.recurring&&lesson.kind==='lesson'?'Дополнительное занятие':'',lesson.teacher,D.formatRoom(lesson.room),notes.length?'Конспекты: '+notes.length:''].filter(Boolean).join(' · '))+'</small></span>'+
      lessonBadge(lesson.status)+'</button>'+
      (lesson.cancelled?'<p class="meta">Причина отмены · '+esc(lesson.cancelReason)+'</p>'+btn('Провести занятие в этот день','lesson-set','compact',ref+' data-value="restore"')+btn('Изменить статус дня','day-override','compact',attrs):'')+
      (lesson.comment?'<p>'+esc(lesson.comment)+'</p>':'')+
      (tasks.length?'<h4>Домашние задания</h4>'+taskRows(tasks,5):'')+
      (notes.length?'<h4>Конспекты</h4>'+noteRows(notes):'')+
      (grades.length?'<h4>Оценки за день</h4>'+grades.map(g=>'<p>'+esc(g.title)+' · '+badge(g.percent,g.letter)+'</p>').join(''):'')+
      '<div class="button-row">'+(sid?btn('Предмет','open-subject','compact','data-id="'+esc(sid)+'"','book'):'')+
      btn('Конспект','new-note','compact',attrs,'note')+btn('Задание','new-task','compact',attrs,'tasks')+
      (sid?btn('Оценка','new-grade','compact',attrs,'grade'):'')+
      '</div><div class="button-row lesson-management">'+btn('Изменить','open-event','compact',ref)+btn('Перенести','lesson-override','compact',ref)+
      (!lesson.cancelled?btn('Отменить','lesson-set','compact',ref+' data-value="cancel"'):'')+'</div></lad-fold>'+
      (lesson.kind==='lesson'&&!lesson.cancelled?btn(lessonBadge(lesson.attendance),'lesson-marks','mark-trigger',ref+' aria-label="Посещение · '+D.attendanceLabels[lesson.attendance]+'"'):'')+'</article>';
  }
  function agendaTimeline(date,events){
    const active=events.filter(e=>!e.cancelled);
    const day=D.dayOverride(state,date)?.status;
    const now=new Date(),clock=String(now.getHours()).padStart(2,'0')+':'+String(now.getMinutes()).padStart(2,'0');
    const next=date===todayKey()?active.find(e=>e.start>=clock):null;
    const cancelled=events.filter(e=>e.cancelled);
    const title=day==='holiday'?'Праздничный день. Занятия отменены':day==='rest'?(date===todayKey()?'Сегодня выходной':'Выходной'):
      !state.schedule.length&&!state.events.length?'Расписание ещё не составлено':date===todayKey()?'Сегодня занятий нет':'На этот день занятий нет';
    return '<section class="surface padded agenda-timeline"><div class="section-heading"><h2>Занятия</h2>'+
      btn('Настроить день','day-override','compact',dateAttrs(date))+'</div>'+dayStatusLine(date)+
      (active.length?'<p class="meta">'+plural(active.length,'занятие','занятия','занятий')+(next?' · Ближайшее '+esc(next.start+' · '+next.title):'')+'</p>':
      session&&cloudStatus==='Подключение…'?'<p class="meta">Загрузка расписания…</p>':
      day==='rest'||day==='holiday'||cancelled.length?'':!state.schedule.length&&!state.events.length?
      empty(title,'',btn('Настроить расписание','calendar-section','soft','data-mode="schedule"'),true):
      '<p>На этот день занятий нет.</p>'+btn('Добавить занятие','new-event','compact',dateAttrs(date)))+
      active.map(lessonCard).join('')+(cancelled.length?'<lad-fold class="cancelled-lessons"><button type="button" class="fold-trigger">Отменённые занятия · '+cancelled.length+'</button><div>'+cancelled.map(lessonCard).join('')+'</div></lad-fold>':'')+'</section>';
  }
  function renderToday(){
    const date=agendaDate||todayKey();
    const events=D.eventsOn(state,date,{includeCancelled:true});
    const due=state.tasks.filter(t=>t.due===date);
    const other=state.tasks.filter(t=>!t.done&&t.due!==date).sort((a,b)=>a.due.localeCompare(b.due));
    const recent=state.notes.filter(n=>n.date===date);
    return '<div class="page-heading"><div><div class="eyebrow">Учебный ежедневник</div><h1>'+esc(dateLabel(date,{weekday:'long',day:'numeric',month:'long'}))+'</h1></div>'+
      btn('Календарь','navigate','','data-view="calendar"','calendar')+'</div>'+weekStrip(date)+
      '<div class="dashboard"><div class="dashboard-main">'+agendaTimeline(date,events)+
      '<section class="surface padded"><div class="section-heading"><h2>Задания на этот день</h2>'+ibtn('Добавить задание','new-task','plus',dateAttrs(date))+'</div>'+
      taskRows(due)+(other.length?'<lad-fold><button type="button" class="fold-trigger" aria-expanded="false">Другие актуальные задания</button>'+taskRows(other)+'</lad-fold>':'')+'</section>'+
      '<section><div class="section-heading"><h2>Предметы</h2>'+textBtn('Все предметы','navigate','data-view="subjects"')+'</div><div class="subject-grid">'+activeSubjects().slice(0,3).map(subjectCard).join('')+'</div></section></div>'+
      '<aside class="dashboard-aside">'+attention(state,todayKey())+'<section class="surface padded"><div class="section-heading"><h2>Заметки дня</h2>'+
      ibtn('Новая заметка','new-note','plus',dateAttrs(date))+'</div>'+(recent.length?recentNotes(recent):empty('Нет заметок за день','',null,true))+'</section></aside></div>';
  }
  function renderSubjects(){
    return '<div class="page-heading"><div><div class="eyebrow">Моя учёба</div><h1>Предметы</h1><p>Каждая дисциплина — своя тетрадь, задания и результаты.</p></div><div class="heading-actions">'+btn('<span class="desktop-label" aria-hidden="true">Добавить предмет</span><span class="sr-only">Добавить предмет</span>','new-subject','primary','','plus')+'</div></div><div class="subject-grid full">'+[...activeSubjects(),...state.subjects.filter(s=>s.archived)].map(subjectCard).join('')+'<button class="subject-create" data-action="new-subject">'+icon('plus')+'Добавить предмет</button></div><div class="scale-box" style="margin-top:25px">На карточке показана средняя по точным процентам работ. Каждый предмет хранит свои заметки, задания и расписание.</div>';
  }
  function noteRows(notes){
    return notes.map(function(n){return '<button class="note-row" data-action="open-note" data-id="'+esc(n.id)+'"><span class="note-row-symbol">'+icon('note')+'</span><span class="note-row-content"><h3>'+esc(n.title||'Без названия')+'</h3><span class="meta"><span>'+updatedLabel(n)+'</span><span>'+plural(noteInfo(n).text.trim().split(/\s+/u).filter(Boolean).length,'слово','слова','слов')+'</span></span></span>'+(n.pinned?'<span class="pin">'+icon('pin','sm')+'</span>':'')+'</button>';}).join('');
  }
  function renderSubject(){
    var s=subject(ui.subjectId);if(!s){ui.view='subjects';return renderSubjects();}
    var notes=state.notes.filter(function(n){return n.subjectId===s.id;}).sort(function(a,b){return Number(b.pinned)-Number(a.pinned)||b.updatedAt.localeCompare(a.updatedAt);});
    var tasks=state.tasks.filter(function(t){return t.subjectId===s.id;}).sort(function(a,b){return Number(a.done)-Number(b.done)||a.due.localeCompare(b.due);});
    var grades=state.grades.filter(function(g){return g.subjectId===s.id;}).sort(function(a,b){return b.date.localeCompare(a.date);});
    var avg=summary(grades);
    var head='<div class="breadcrumbs">'+textBtn('Предметы','navigate','data-view="subjects"')+'<span>/</span><span>'+esc(s.name)+'</span></div><div class="page-heading"><div class="subject-header"><span class="subject-symbol" style="--subject-color:'+s.color+'">'+icon('book')+'</span><div><h1>'+esc(s.name)+'</h1><p>'+esc([s.teacher,D.formatRoom(s.room)].filter(Boolean).join(' · '))+'</p></div></div>'+ibtn('Редактировать предмет','edit-subject','edit','data-id="'+esc(s.id)+'"')+'</div><div class="tabs subject-tabs" role="group" aria-label="Разделы предмета">'+[['overview','Обзор'],['notes','Заметки'],['tasks','Задания'],['grades','Оценки']].map(function(t){return '<button class="tab'+(ui.subjectTab===t[0]?' active':'')+'" data-action="subject-tab" data-tab="'+t[0]+'" aria-pressed="'+(ui.subjectTab===t[0])+'">'+t[1]+'</button>';}).join('')+'</div>';
    if(ui.subjectTab==='notes')return head+'<div class="section-heading"><h2>'+plural(notes.length,'запись','записи','записей')+'</h2>'+btn('Новая заметка','new-note','primary','data-subject="'+esc(s.id)+'"','plus')+'</div>'+(notes.length?'<div class="note-list-grid">'+notes.map(function(n){return '<button class="note-tile" data-action="open-note" data-id="'+esc(n.id)+'"><span class="chip neutral">'+(n.tag==='question'?'Вопрос':n.tag==='idea'?'Идея':'Конспект')+'</span><h3>'+esc(n.title||'Без названия')+'</h3><p>'+esc(noteSummary(n))+'</p><div class="meta">'+updatedLabel(n)+(n.pinned?' · закреплено':'')+'</div></button>';}).join('')+'</div>':empty('Начни свою тетрадь','Правило, музыкальный пример или мысль — всё может стать первой записью.',btn('Создать заметку','new-note','primary','data-subject="'+esc(s.id)+'"','plus')));
    if(ui.subjectTab==='tasks')return head+'<div class="section-heading"><h2>Домашние задания</h2>'+btn('Добавить','new-task','primary','data-subject="'+esc(s.id)+'"','plus')+'</div><section class="surface"><div class="task-list">'+taskRows(tasks)+'</div></section>';
    if(ui.subjectTab==='grades')return head+'<section class="surface padded"><h2>Текущая средняя</h2>'+badge(avg.mean)+(avg.partial?' · неполные данные':'')+'<div class="section-heading"><h2>История работ</h2>'+btn('Добавить оценку','new-grade','primary','data-subject="'+esc(s.id)+'"')+'</div>'+grades.map(g=>'<article class="journal-tools"><b>'+esc(g.title)+'</b> · '+dateLabel(g.date)+' '+badge(g.percent,g.letter)+' '+ibtn('Редактировать работу','edit-grade','edit','data-id="'+esc(g.id)+'"')+'<p>'+esc(g.comment)+'</p></article>').join('')+textBtn('Шкала оценок','grade-scale')+'</section>';
    var next=[];for(var i=0;i<7;i++){var key=D.dateKey(D.addDays(D.startOfWeek(todayKey()),i));D.eventsOn(state,key).filter(function(e){return e.subjectId===s.id&&e.kind==='lesson';}).forEach(function(e){next.push(e);});}
    return head+'<div class="stat-grid"><div class="surface stat-card"><div class="small muted">Текущая средняя</div><div class="stat-number">'+badge(avg.mean)+(avg.partial?' · неполные данные':'')+'</div><div class="meta">'+plural(grades.length,'оценка','оценки','оценок')+' по работам</div></div><div class="surface stat-card"><div class="small muted">Мои записи</div><div class="stat-number">'+notes.length+'</div><div class="meta">Конспекты и мысли</div></div><div class="surface stat-card"><div class="small muted">Нужно сделать</div><div class="stat-number">'+tasks.filter(function(t){return !t.done;}).length+'</div><div class="meta">Домашние задания</div></div></div><div class="subject-overview"><div><section class="surface padded"><div class="section-heading"><h2>Последние заметки</h2>'+ibtn('Новая заметка по предмету','new-note','plus','data-subject="'+esc(s.id)+'"')+'</div>'+(notes.length?noteRows(notes.slice(0,4)):empty('Чистая страница','Добавь конспект занятия.',null,true))+'</section><section class="surface" style="margin-top:24px"><div class="task-heading"><div class="section-heading"><h2>Ближайшие задания</h2>'+ibtn('Добавить задание по предмету','new-task','plus','data-subject="'+esc(s.id)+'"')+'</div></div><div class="task-list">'+taskRows(tasks.filter(function(t){return !t.done;}),4)+'</div></section></div><aside><section class="surface padded"><div class="section-heading"><h2>На этой неделе</h2>'+ibtn('Добавить занятие','new-event','plus','data-subject="'+esc(s.id)+'"')+'</div>'+(next.length?next.map(function(e){return '<div class="meta" style="margin-top:19px">'+dateLabel(e.date,{weekday:'short',day:'numeric',month:'long'})+'</div>'+eventButton(e);}).join(''):session&&cloudStatus==='Подключение…'?'<p class="meta">Загрузка расписания…</p>':empty('На этой неделе занятий нет','',btn('Добавить занятие','new-event','compact','data-subject="'+esc(s.id)+'"'),true))+'</section></aside></div>';
  }
  const noteTags={lecture:'Конспект',idea:'Идея',question:'Вопрос'};
  function filteredNotes(){
    const query=ui.noteQuery.trim().toLocaleLowerCase('ru');
    const recent=D.shiftDate(todayKey(),-7);
    return state.notes.filter(n=>
      (ui.noteFilter!=='pinned'||n.pinned)&&(ui.noteFilter!=='free'||!n.subjectId)&&
      (ui.noteFilter!=='subjects'||!!n.subjectId)&&(ui.noteFilter!=='music'||noteInfo(n).staff)&&
      (ui.noteFilter!=='recent'||D.dateKey(new Date(n.updatedAt))>=recent)&&
      (ui.noteSubject==='all'||n.subjectId===ui.noteSubject)&&
      (!query||(n.title+' '+noteInfo(n).text+' '+subjectName(n.subjectId)).toLocaleLowerCase('ru').includes(query))
    ).sort((a,b)=>Number(b.pinned)-Number(a.pinned)||(noteSort==='title'?a.title.localeCompare(b.title,'ru'):b[noteSort].localeCompare(a[noteSort])));
  }
  function noteListMarkup(){
    const notes=filteredNotes();
    return notes.length?notes.map(n=>'<button class="note-list-button'+(n.id===ui.noteId?' active':'')+
      '" data-action="open-note-list" data-id="'+esc(n.id)+'"'+(n.id===ui.noteId?' aria-current="true"':'')+'>'+
      '<span class="note-list-subject">'+subjectPill(n.subjectId)+(n.pinned?icon('pin','sm'):'')+'</span>'+
      '<h3>'+esc(n.title||'Без названия')+'</h3><p>'+esc(noteSummary(n)||'Пустая заметка')+'</p><div class="meta">'+
      updatedLabel(n)+' · '+noteTags[n.tag]+(noteInfo(n).staff?' · Ноты':'')+'</div></button>').join(''):
      empty('Заметок нет','Измените фильтры или создайте новую заметку.',null,true);
  }
  function noteActions(note){
    const attrs='data-id="'+esc(note.id)+'"';
    return '<lad-fold class="composer-menu note-actions print-hide"><button type="button" class="fold-trigger" aria-expanded="false" aria-label="Действия с заметкой">⋯</button><div>'+
      btn(note.pinned?'Открепить':'Закрепить','pin-note','',attrs)+btn('Переименовать','note-rename','',attrs)+
      btn('Дублировать','note-duplicate','',attrs)+btn('Создать задание','note-to-task','',attrs)+
      btn('Копировать текст','note-copy','',attrs)+btn('Скачать заметку JSON','note-download','',attrs)+btn('Текст в Markdown','note-markdown','',attrs)+
      btn('Печать / PDF','note-print','',attrs)+(note.subjectId?btn('Открыть предмет','open-subject','', 'data-id="'+esc(note.subjectId)+'"'):'')+
      btn('Удалить','delete-note','danger',attrs)+'</div></lad-fold>';
  }
  function subjectOptions(selected,allowFree){return (allowFree?'<option value="">Без предмета</option>':'')+state.subjects.filter(s=>!s.archived||s.id===selected).map(function(s){return '<option value="'+esc(s.id)+'"'+(selected===s.id?' selected':'')+'>'+esc(s.name)+'</option>';}).join('');}
  function renderNotes(){
    let n=state.notes.find(x=>x.id===ui.noteId);
    if(!n&&window.innerWidth>680){n=filteredNotes()[0];ui.noteId=n?.id||null;}
    const filters=[['all','Все заметки'],['pinned','Закреплённые'],['free','Личные'],['subjects','По предметам'],['music','Нотные заметки'],['recent','Недавно изменённые']];
    const side='<aside class="notes-sidebar" aria-label="Список заметок"><div class="note-list-head"><h1>Заметки</h1>'+
      ibtn('Новая заметка','new-note','plus')+'</div><label class="notes-search">'+icon('search','sm')+
      '<input id="note-search" type="search" placeholder="Найти в заметках" value="'+esc(ui.noteQuery)+'" aria-label="Поиск в заметках"></label>'+
      '<div class="note-list-fields"><label>Фильтр'+choice('note-view-filter',filters,ui.noteFilter)+'</label>'+
      '<label>Сортировка'+choice('note-sort',[['updatedAt','Дата изменения'],['createdAt','Дата создания'],['title','Название']],noteSort)+'</label>'+
      '<label>Предмет<select name="note-subject-filter"><option value="all">Все предметы</option>'+subjectOptions(ui.noteSubject,false)+'</select></label></div>'+
      '<div id="note-list-items" class="note-list-items">'+noteListMarkup()+'</div></aside>';
    const editor=n?'<section class="editor notebook-editor" aria-label="Открытая заметка"><header class="notebook-head">'+
      '<div class="notebook-top print-hide">'+ibtn('К списку заметок','note-back','list','class="mobile-back"')+

      '<span class="notebook-top-spacer"></span>'+btn(ui.preview?'Редактировать':'Режим чтения','note-mode','compact','data-mode="'+(ui.preview?'edit':'preview')+'"')+
      noteActions(n)+'</div>'+
      (ui.preview?'<h1 class="notebook-title">'+esc(n.title||'Без названия')+'</h1>':
        '<label class="sr-only" for="note-title">Заголовок заметки</label><textarea id="note-title" class="notebook-title" rows="1" maxlength="180" placeholder="Без названия">'+
          esc(n.title)+'</textarea>')+
      '<div class="notebook-meta">'+(ui.preview?subjectPill(n.subjectId)+'<span>'+esc([dateLabel(n.date),noteTags[n.tag]].filter(Boolean).join(' · '))+'</span>':
        '<label><span class="sr-only">Предмет</span><select id="note-subject">'+subjectOptions(n.subjectId,true)+'</select></label>'+
        '<label><span class="sr-only">Дата</span><input id="note-date" type="date" value="'+esc(n.date||'')+'"></label>'+
        '<label><span class="sr-only">Категория</span><select id="note-tag">'+Object.entries(noteTags).map(([key,label])=>'<option value="'+key+'"'+(n.tag===key?' selected':'')+'>'+label+'</option>').join('')+'</select></label>')+
        '<span class="note-updated">Изменено '+esc(updatedLabel(n).toLocaleLowerCase('ru'))+'</span></div>'+
      '<div id="note-conflict" class="note-warning print-hide" hidden></div></header><div id="note-composer"></div>'+
      '<footer class="notebook-foot print-hide">'+btn('Сохранить сейчас','note-save','compact')+
      '<span id="save-status" class="meta" role="status">'+esc(session?cloudStatus:storageProblem?'Не сохранено':'Сохранено в браузере')+'</span>'+'</footer></section>':
      '<section class="editor">'+empty('Выберите заметку','Откройте запись или начните новый конспект.',btn('Новая заметка','new-note','primary','','plus'))+'</section>';
    return '<div class="notes-layout notebook-layout'+(n?' has-selection':'')+'">'+side+editor+'</div>';
  }
  function attachComposer(){
    const list=document.getElementById('note-list-items');
    if(list)list.scrollTop=noteScroll;
    const target=document.getElementById('note-composer'),note=state.notes.find(n=>n.id===ui.noteId);
    if(!target||!note)return;
    if(!noteHistory.has(note.id))noteHistory.set(note.id,{undo:[],redo:[]});
    editorBody=note.body;
    composer=mountNote(target,note,{preview:ui.preview,history:noteHistory.get(note.id),notify:toast,
      onSave:body=>{
        const current=state.notes.find(n=>n.id===note.id);
        if(!current||current.body!==editorBody||editorConflict?.id===note.id){
          editorConflict={id:note.id,note:{...note,body}};
          writeDraft(editorConflict.note);showNoteConflict();return;
        }
        current.body=body;editorBody=body;noteChanged(current);
      }});
    showNoteConflict();
  }
  function showNoteConflict(){
    const slot=document.getElementById('note-conflict');
    if(!slot)return;
    const note=state.notes.find(n=>n.id===ui.noteId);
    if(editorConflict?.id===ui.noteId){
      slot.hidden=false;
      slot.innerHTML='Эта заметка изменилась на другом устройстве. Ваш текст можно сохранить отдельной заметкой. '+
        btn('Сохранить копию','note-conflict-copy','compact')+btn('Скачать черновик','note-conflict-download','compact');
    }else if(!ui.preview&&note?.body!==editorBody){
      slot.hidden=false;
      slot.innerHTML='Получена новая версия заметки. '+btn('Открыть новую версию','note-reload','compact');
    }else slot.hidden=true;
  }
  async function mayLeaveNote(){
    if(composer?.hasOversize())return await confirmAction('Часть текста превышает лимит и не сохранена. Покинуть редактор?');
    if(editorConflict?.id===ui.noteId)return await confirmAction('У вас есть черновик с конфликтом. Покинуть редактор?');
    return true;
  }
  function choice(name,options,selected){
    return '<select name="'+name+'">'+options.map(([value,label])=>'<option value="'+esc(value)+'"'+
      (value===selected?' selected':'')+'>'+esc(label)+'</option>').join('')+'</select>';
  }
  function calendarSections(){
    return '<div class="tabs calendar-sections" role="group" aria-label="Раздел календаря">'+
      [['schedule','Расписание'],['calendar','Календарь'],['attendance','Посещаемость']].map(([value,label])=>
        '<button type="button" class="tab'+(calendarSection===value?' active':'')+'" data-action="calendar-section" data-mode="'+value+
        '" aria-pressed="'+(calendarSection===value)+'">'+label+'</button>').join('')+'</div>';
  }
  function renderSchedule(){
    const monday=D.dateKey(D.startOfWeek(ui.calendarDate));
    const extras=dateRange(monday,D.shiftDate(monday,6)).flatMap(date=>D.eventsOn(state,date).filter(e=>e.kind==='lesson'&&!e.recurring));
    const extraSection=extras.length?'<section class="surface padded extra-week"><h2>Дополнительные занятия недели</h2>'+extras.map(e=>'<h3>'+dateLabel(e.date)+'</h3>'+eventButton(e)).join('')+'</section>':'';
    const active=state.schedule.filter(row=>!row.endDate||row.endDate>=todayKey());
    return '<div class="page-heading"><div><h1>Расписание</h1><p>Шаблон учебной недели</p></div><div class="button-row">'+
      btn('Доп. занятие','new-event','','','plus')+btn('Скопировать расписание','schedule-copy')+(state.schedule.length?btn('Применить период','schedule-period'):'')+btn('Добавить занятие','schedule-edit','primary','','plus')+'</div></div>'+calendarSections()+
      (!active.length?empty('Расписание ещё не составлено','Добавьте первое регулярное занятие.'):
        '<div class="schedule-template">'+weekdays.map((day,i)=>{
          const rows=active.filter(r=>r.weekday===i+1).sort((a,b)=>a.start.localeCompare(b.start));
          return '<section class="surface padded"><div class="section-heading"><h2>'+day+'</h2>'+
            ibtn('Добавить занятие','schedule-edit','plus','data-weekday="'+(i+1)+'"')+'</div>'+
            (rows.length?rows.map(r=>'<button class="schedule-rule" '+colorAttr(r.subjectId)+' data-action="schedule-scope" data-id="'+esc(r.id)+'">'+
              '<strong>'+esc(subjectName(r.subjectId))+'</strong><time>'+esc(r.start+'–'+r.end)+'</time><small>'+D.rulePeriod(r.startDate,r.endDate)+'</small><small>'+
              esc([subject(r.subjectId)?.teacher,D.formatRoom(r.room||subject(r.subjectId)?.room)].filter(Boolean).join(' · '))+
              '</small></button>').join(''):'<p class="meta">Занятий нет</p>')+'</section>';
        }).join('')+'</div>')+extraSection;
  }
  function renderAttendance(){
    const range=attendancePeriod||D.schedulePeriod('month',todayKey(),{month:ui.calendarDate.slice(0,7)});
    const rows=[];
    for(let date=range.startDate;date&&date<=range.endDate;date=D.shiftDate(date,1)){
      rows.push(...D.eventsOn(state,date,{includeCancelled:true}).filter(e=>e.kind==='lesson'));
    }
    const totals=D.attendanceTotals(rows,todayKey());
    const labels={planned:'Запланировано',held:'Состоялось по отметкам',present:'Посещено',sick:'Болезнь',absent:'Неявки',unmarked:'Без отметки'};
    return '<div class="page-heading"><div><h1>Посещаемость</h1><p>'+esc(dateLabel(range.startDate)+' — '+dateLabel(range.endDate,{day:'numeric',month:'long',year:'numeric'}))+'</p></div>'+
      btn('Выбрать период','attendance-period')+'</div>'+calendarSections()+
      '<div class="attendance-totals">'+Object.entries(labels).map(([key,label])=>'<div class="surface"><strong>'+totals[key]+'</strong><small>'+label+'</small></div>').join('')+'</div>'+
      '<p class="meta">Будущие занятия входят в план. Отмены исключены из статистики, занятия без отметки показаны отдельно.</p>'+
      (rows.length?'<div class="surface padded">'+rows.map(row=>'<button class="schedule-rule" '+colorAttr(row.subjectId)+' data-action="lesson-override" data-id="'+esc(row.occurrence)+'" '+dateAttrs(row.date,row.subjectId)+'>'+
        '<time>'+esc(dateLabel(row.date)+' · '+row.start)+'</time><strong>'+esc(row.title)+'</strong><small>'+esc([row.teacher,D.formatRoom(row.room)].filter(Boolean).join(' · '))+'</small>'+lessonBadge(row.status)+(row.cancelled?'':lessonBadge(row.attendance))+'</button>').join('')+
        '</div>':empty('За этот период занятий нет','Выберите другой диапазон.'));
  }
  function findOccurrence(id,date){
    return D.eventsOn(state,date,{includeCancelled:true}).find(row=>row.occurrence===id);
  }
  function showDayOverride(date){
    const row=D.dayOverride(state,date);
    openModal('Настроить день · '+dateLabel(date),'<form id="day-override-form">'+
      field('Статус',choice('status',Object.entries(D.dayLabels),row?.status||'study'))+
      field('Дополнительные занятия',choice('extras',[['keep','Оставить в расписании'],['cancel','Отменить на эти даты']],'keep'))+field('Комментарий',input('comment',row?.comment,'Необязательно'))+
      '<p class="meta">Выходной и праздник отменяют регулярные занятия. Разовые события остаются в плане.</p>'+
      (row?btn('Восстановить обычный день','reset-day','quiet',dateAttrs(date)):'')+formFooter('Сохранить')+'</form>',{date});
  }
  function showLessonOverride(id,date){
    const lesson=findOccurrence(id,date);
    if(!lesson)return;
    const row=state.lessonOverrides.find(item=>item.id===id);
    openModal(lesson.title+' · '+dateLabel(date),'<form id="lesson-override-form">'+
      '<p class="meta">Изменения действуют только для этого занятия.</p>'+
      field('Статус занятия',choice('lessonStatus',[['scheduled','Провести занятие'],['cancelled','Отменено']],lesson.cancelled?'cancelled':'scheduled'))+field('Посещение',choice('attendance',Object.entries(D.attendanceLabels),lesson.attendance))+
      field('Дата занятия',input('date',date,'',true,'date'))+
      '<div class="field-row">'+field('Начало',input('start',lesson.start,'',true,'time'))+field('Окончание',input('end',lesson.end,'',true,'time'))+'</div>'+
      field('Аудитория',input('room',lesson.room))+field('Комментарий',input('comment',row?.comment,'Необязательно'))+
      (row?btn('Сбросить изменения занятия','reset-lesson','quiet','data-id="'+esc(id)+'"'):'')+formFooter('Сохранить')+'</form>',{lesson});
    const form=modalBody.querySelector('form');
    const sync=()=>{form.elements.attendance.disabled=form.elements.lessonStatus.value==='cancelled';};
    form.elements.lessonStatus.addEventListener('change',sync);sync();
  }
  function showScheduleForm(id,weekday,from){
    const row=state.schedule.find(item=>item.id===id);
    const date=from||ui.calendarDate||todayKey();
    const item=row||{subjectId:contextSubject()||activeSubjects()[0]?.id,weekday:weekday||D.weekdayFor(date),start:'09:00',end:'10:00',startDate:date,room:''};
    openModal(row?'Редактировать расписание':'Новое регулярное занятие','<form id="schedule-form">'+
      (from?'<p class="meta">Изменения начнут действовать с '+dateLabel(from)+'. Прежние занятия сохранятся в истории.</p>':'')+
      field('Предмет',selectSubject('subjectId',item.subjectId,false))+
      field('День недели',choice('weekday',weekdays.map((day,i)=>[String(i+1),day]),String(item.weekday)))+
      '<div class="field-row">'+field('Начало',input('start',item.start,'',true,'time'))+field('Окончание',input('end',item.end,'',true,'time'))+'</div>'+
      '<p class="meta subject-teacher">'+esc(subject(item.subjectId)?.teacher||'')+'</p>'+field('Аудитория',input('room',item.room,subject(item.subjectId)?.room||'Из карточки предмета'))+
      '<div class="field-row">'+field('Действует с',input('startDate',from||item.startDate,'',false,'date'))+
      field('Действует до',input('endDate',item.endDate,'',false,'date'))+'</div>'+
      formFooter('Сохранить',row&&!from?'delete-schedule-rule':null,id)+'</form>',{id,from});
  }
  function showSubjectSchedule(s){
    const start=s.startDate||todayKey();
    openModal('Добавить в расписание · '+s.name,'<form id="subject-schedule-form"><fieldset class="weekday-choices"><legend>Дни занятий</legend>'+shortDays.map((d,i)=>'<label><input type="checkbox" name="weekdays" value="'+(i+1)+'">'+d+'</label>').join('')+'</fieldset>'+
      '<div class="field-row">'+field('С',input('startDate',start,'',true,'date'))+field('До',input('endDate',s.endDate,'',false,'date'))+'</div><div class="field-row">'+field('Начало',input('start','09:00','',true,'time'))+field('Конец',input('end','10:00','',true,'time'))+'</div>'+formFooter('Добавить занятия')+'</form>',{subjectId:s.id});
  }
  function readSchedulePeriod(form){
    const fd=new FormData(form);
    const range=D.schedulePeriod(fd.get('mode')||'range',todayKey(),{
      month:fd.get('month'),months:Number(fd.get('months')),start:fd.get('start'),end:fd.get('end'),semester:state.periods.find(p=>p.id===fd.get('semester'))
    });
    if(!range||!validDate(range.startDate)||range.endDate&&(!validDate(range.endDate)||range.endDate<range.startDate))return null;
    const startDate=form.id==='schedule-period-form'&&range.startDate<todayKey()?todayKey():range.startDate;
    if(range.endDate&&range.endDate<startDate)return null;
    return {startDate,endDate:range.endDate};
  }
  function periodChanges(row,range){
    return (!row.endDate||row.endDate>=range.startDate)&&(!row.startDate||!range.endDate||row.startDate<=range.endDate)&&
      (row.endDate!==range.endDate||!row.startDate||row.startDate<range.startDate);
  }
  function periodTargets(range){
    const overlapping=state.schedule.filter(row=>(!row.endDate||row.endDate>=range.startDate)&&
      (!row.startDate||!range.endDate||row.startDate<=range.endDate));
    if(overlapping.length)return overlapping.filter(row=>periodChanges(row,range));
    const historical=state.schedule.filter(row=>row.endDate&&row.endDate<range.startDate);
    const latest=historical.map(row=>row.endDate).sort().at(-1);
    return historical.filter(row=>row.endDate===latest);
  }
  function showPeriodForm(attendance){
    const today=todayKey(),range=attendancePeriod||D.schedulePeriod('month',today,{month:ui.calendarDate.slice(0,7)});
    const periods=state.periods.map(r=>[r.id,r.name]);
    const modes=[['current','До конца месяца'],['next','До конца следующего месяца'],['months','На несколько месяцев'],['month','Выбранный месяц'],
      ...(periods.length?[['semester','Учебный семестр']]:[]),['until','До даты'],['range','Произвольный диапазон'],['open','Без конечной даты']];
    openModal(attendance?'Период посещаемости':'Период расписания','<form id="'+(attendance?'attendance-period-form':'schedule-period-form')+'">'+
      (attendance?'':field('Применить',choice('mode',modes,'current')))+
      '<div data-period-field="month">'+field('Месяц',input('month',today.slice(0,7),'',false,'month'))+'</div>'+
      '<div data-period-field="months">'+field('Количество месяцев','<input name="months" type="number" min="1" max="120" value="3">')+'</div>'+
      '<div data-period-field="semester">'+field('Учебный семестр',choice('semester',periods,periods[0]?.[0]))+'</div>'+
      '<div data-period-field="start">'+field('Начало',input('start',range.startDate,'',false,'date'))+'</div>'+
      '<div data-period-field="end">'+field('Конец',input('end',range.endDate,'',false,'date'))+'</div>'+
      '<output class="period-preview"></output>'+formFooter('Применить')+'</form>');
    const form=modalBody.querySelector('form');
    const redraw=()=>{
      const mode=form.elements.mode?.value||'range';
      const visible={month:['month'],months:['months'],semester:['semester'],range:['start','end'],until:['end']}[mode]||[];
      form.querySelectorAll('[data-period-field]').forEach(node=>{node.hidden=!visible.includes(node.dataset.periodField);});
      const result=readSchedulePeriod(form);
      const count=result?periodTargets(result).length:0;
      form.querySelector('output').textContent=result?
        dateLabel(result.startDate)+' — '+(result.endDate?dateLabel(result.endDate):'бессрочно')+(attendance?'':' · Правил: '+count):
        'Укажите начало и конец периода.';
    };
    form.addEventListener('change',redraw);form.addEventListener('input',redraw);redraw();
  }
  const chosenDays=new Set();
  let selectionMode=false,anchorDate='',dragStart='',dragEnd='',ignoreClick=false;
  function markDates(){
    main.querySelectorAll('.month-cell,.week-day-header').forEach(cell=>{
      cell.classList.toggle('chosen-date',chosenDays.has(cell.dataset.date));
      if(selectionMode)cell.setAttribute('aria-pressed',String(chosenDays.has(cell.dataset.date)));
    });
    const panel=main.querySelector('.calendar-selection');
    if(panel){
      const days=[...chosenDays].sort();
      panel.querySelector('output').textContent=days.length?'Выбрано: '+days.length+' · '+dateLabel(days[0])+' — '+dateLabel(days.at(-1)):'';
      panel.querySelector('[data-action="calendar-bulk"]').disabled=!days.length;panel.querySelector('[data-action="select-clear"]').hidden=!days.length;
    }
  }
  function selectDays(first,last,append){
    const days=dateRange(first<last?first:last,first<last?last:first);
    if(!append)chosenDays.clear();
    days.forEach(date=>chosenDays.add(date));markDates();
  }
  const dateCell=target=>target?.closest('.month-cell,.week-day-header');
  main.addEventListener('pointerdown',e=>{
    const cell=dateCell(e.target);
    if(cell&&e.pointerType==='mouse'&&e.button===0&&!e.shiftKey&&!e.ctrlKey&&!e.metaKey){
      dragStart=cell.dataset.date;dragEnd=dragStart;
    }
  });
  main.addEventListener('pointerover',e=>{
    const cell=dateCell(e.target);
    if(dragStart&&cell&&e.buttons===1&&cell.dataset.date!==dragEnd){
      dragEnd=cell.dataset.date;selectDays(dragStart,dragEnd,false);
    }
  });
  window.addEventListener('pointerup',()=>{
    if(dragStart&&dragEnd!==dragStart){anchorDate=dragStart;ignoreClick=true;setTimeout(()=>ignoreClick=false,0);markDates();}
    dragStart=dragEnd='';
  });
  let draggedLesson=null;
  main.addEventListener('dragstart',e=>{
    const item=e.target.closest('.week-event');
    if(item){draggedLesson={id:item.dataset.id,date:item.dataset.date};e.dataTransfer.setData('text/plain',item.dataset.date);}
  });
  main.addEventListener('dragend',()=>{draggedLesson=null;});
  main.addEventListener('dragover',e=>{if(draggedLesson&&e.target.closest('.week-day'))e.preventDefault();});
  main.addEventListener('drop',e=>{
    const date=e.target.closest('.week-day')?.querySelector('.week-day-header')?.dataset.date;
    if(!draggedLesson||!date)return;
    e.preventDefault();showLessonOverride(draggedLesson.id,draggedLesson.date);draggedLesson=null;
    const form=modalBody.querySelector('#lesson-override-form');
    if(form){form.elements.date.value=date;formChanged=true;}
  });
  function selectionTools(){
    return '<div class="calendar-selection"><input type="date" aria-label="Перейти к дате" data-jump-date value="'+ui.calendarDate+'">'+
      btn(selectionMode?'Завершить выбор':'Выбрать даты','select-mode','compact','aria-pressed="'+selectionMode+'"')+
      btn('Диапазон','select-range','compact')+btn('Действия','calendar-bulk','compact',chosenDays.size?'':'disabled')+
      btn('Сбросить','select-clear','compact',chosenDays.size?'':'hidden')+'<output aria-live="polite"></output></div>';
  }
  function showBulk(days,subjectId='',action='lesson'){
    const actions=[['lesson','Дополнительные занятия'],['repeat','Постоянное расписание'],['status','Статус дней'],['time','Изменить время занятий'],['room','Изменить аудиторию занятий'],['cancel','Отменить занятия'],['copyDay','Скопировать день'],['copyWeek','Скопировать неделю']];
    const first=days[0],last=days.at(-1);
    openModal('Планирование занятий','<form id="calendar-bulk-form">'+field('Действие',choice('action',actions,action))+
      '<div data-group="lesson repeat time room cancel">'+field('Предмет',selectSubject('subjectId',subjectId||activeSubjects()[0]?.id,true),'Для группового изменения можно выбрать все предметы.')+'</div>'+
      '<div data-group="lesson repeat"><fieldset class="weekday-choices"><legend>Дни недели</legend>'+shortDays.map((d,i)=>'<label><input type="checkbox" name="days" value="'+(i+1)+'" checked>'+d+'</label>').join('')+'</fieldset><label><input name="skip" type="checkbox" checked> Пропустить выходные и праздники</label></div>'+
      '<div data-group="lesson repeat time" class="field-row">'+field('Начало',input('start','09:00','','','time'))+field('Окончание',input('end','10:00','','','time'))+'</div>'+
      '<div data-group="lesson repeat room">'+field('Аудитория',input('room','','Из карточки предмета'))+'</div>'+
      '<div data-group="status">'+field('Статус',choice('status',Object.entries(D.dayLabels),'rest'))+field('Дополнительные занятия',choice('extras',[['keep','Оставить в расписании'],['cancel','Отменить на эти даты']],'keep'))+'</div>'+
      '<div data-group="status lesson">'+field('Комментарий',input('comment','','Необязательно'))+'</div>'+
      '<div data-group="copyDay copyWeek">'+field('Копировать с даты',input('source',first,'',false,'date'))+
      field('Начало копии',input('target',D.shiftDate(first,7),'',false,'date'),'Копия сохраняется разовыми занятиями. Неделя начинается в понедельник.')+'</div>'+
      '<output class="plan-preview" aria-live="polite"></output>'+formFooter('Применить')+'</form>',{days});
    const form=modalBody.querySelector('form');
    const redraw=()=>{
      const mode=form.elements.action.value;
      form.querySelectorAll('[data-group]').forEach(group=>group.hidden=!group.dataset.group.split(' ').includes(mode));
      try{
        const p=bulkPlan(form,days);
        const describe=arr=>[...new Set(arr)].map(d=>dateLabel(d)).join(', ');
        const example=form.elements.subjectId.selectedOptions[0]?.textContent;
        form.querySelector('output').textContent=[mode.startsWith('copy')?('Копирование · '+form.elements.source.value+' → '+form.elements.target.value):dateLabel(first)+' — '+dateLabel(last),
          ['lesson','repeat'].includes(mode)?example+' · '+form.elements.start.value+'–'+form.elements.end.value:'',
          'Изменений: '+p.writes.length,p.accepted.length?'Занятий: '+p.accepted.length:'',
          p.skipped.length?'Пропуск: '+describe(p.skipped):'',p.collisions.length?'Пересечения: '+describe(p.collisions):''].filter(Boolean).join(' · ');
        form.querySelector('[type=submit]').disabled=!p.writes.length;
      }catch(error){form.querySelector('output').textContent=error.message;form.querySelector('[type=submit]').disabled=true;}
    };
    form.addEventListener('input',redraw);redraw();
  }
  function bulkPlan(form,days){
    const fd=new FormData(form),action=fd.get('action');
    if(action.startsWith('copy')){
      let source=fd.get('source'),target=fd.get('target');
      if(!validDate(source)||!validDate(target))throw Error('Укажите обе даты.');
      const week=action==='copyWeek';
      if(week){source=D.dateKey(D.startOfWeek(source));target=D.dateKey(D.startOfWeek(target));}
      return planCopy(state,source,target,week?7:1,uid);
    }
    return planCalendar(state,days,{action,subjectId:fd.get('subjectId'),room:fd.get('room'),comment:fd.get('comment'),
      start:fd.get('start'),end:fd.get('end'),skipHolidays:fd.has('skip'),cancelExtras:fd.get('extras')==='cancel',status:fd.get('status'),weekdays:fd.getAll('days').map(Number)},uid);
  }
  function renderCalendar(){
    if(calendarSection==='schedule')return renderSchedule();
    if(calendarSection==='attendance')return renderAttendance();
    var selected=localDate(ui.calendarDate),m=ui.calendarMode;
    var period=m==='month'?dateLabel(ui.calendarDate,{month:'long',year:'numeric'}):m==='day'?dateLabel(ui.calendarDate,{day:'numeric',month:'long'}):dateLabel(D.dateKey(D.startOfWeek(selected)),{day:'numeric',month:'short'})+' — '+dateLabel(D.dateKey(D.addDays(D.startOfWeek(selected),6)),{day:'numeric',month:'short'});
    var head='<div class="calendar-page"><div class="page-heading"><div><h1>Календарь</h1><p>Занятия, сроки и заметки — в одном расписании.</p></div><div class="heading-actions">'+btn('Доп. занятие','new-event','primary','','plus')+'</div></div>'+calendarSections()+'<div class="calendar-top"><div class="calendar-period"><h2>'+esc(period)+'</h2><div class="period-controls">'+btn('Раньше','calendar-prev','compact')+btn('Сегодня','calendar-today','compact')+btn('Позже','calendar-next','compact')+'</div></div><div class="segmented" role="group" aria-label="Вид календаря">'+[['day','День'],['week','Неделя'],['month','Месяц']].map(function(x){return '<button class="'+(m===x[0]?'active':'')+'" data-action="calendar-mode" data-mode="'+x[0]+'" aria-pressed="'+(m===x[0])+'">'+x[1]+'</button>';}).join('')+'</div></div>';
    var body='';
    if(m==='week'){
      var start=D.startOfWeek(selected);
      body='<div class="calendar-week">'+Array.from({length:7},function(_,i){var date=D.addDays(start,i),key=D.dateKey(date),events=D.eventsOn(state,key),tasks=state.tasks.filter(function(t){return t.due===key&&!t.done;}),notes=state.notes.filter(function(n){return n.date===key;});
        return '<section class="week-day'+(key===todayKey()?' is-today':'')+'"><button class="week-day-header" data-action="calendar-date" data-date="'+key+'" aria-label="Открыть '+esc(dateLabel(key,{weekday:'long',day:'numeric',month:'long'}))+'"><small>'+shortDays[i]+'</small><strong>'+date.getDate()+'</strong></button><div class="week-day-events">'+events.map(function(e){return eventButton(e,'week');}).join('')+tasks.map(function(t){return '<button class="week-task" data-action="edit-task" data-id="'+esc(t.id)+'">'+icon('tasks','sm')+' '+esc(t.title)+'</button>';}).join('')+(notes.length?'<button class="week-task" data-action="calendar-date" data-date="'+key+'">'+icon('note','sm')+' '+plural(notes.length,'запись','записи','записей')+'</button>':'')+(!events.length&&!tasks.length&&!notes.length?'<button class="week-add extra-lesson" data-action="new-event" data-date="'+key+'">' +icon('plus','sm')+'Доп. занятие</button>':'')+'</div><button class="week-add week-plus" data-action="day-create" data-date="'+key+'" aria-label="Создать запись на '+esc(dateLabel(key))+'">'+icon('plus','sm')+'</button></section>';}).join('')+'</div>';
    }else if(m==='month'){
      var first=new Date(selected.getFullYear(),selected.getMonth(),1),gridStart=D.startOfWeek(first);
      body='<div class="calendar-month"><div class="month-head">'+shortDays.map(function(d){return '<span>'+d+'</span>';}).join('')+'</div><div class="month-grid">'+Array.from({length:42},function(_,i){var date=D.addDays(gridStart,i),key=D.dateKey(date),events=D.eventsOn(state,key),tasks=state.tasks.filter(function(t){return t.due===key&&!t.done;}),notes=state.notes.filter(function(n){return n.date===key;});return '<button class="month-cell'+(date.getMonth()!==selected.getMonth()?' outside':'')+(key===todayKey()?' is-today':'')+'" data-action="calendar-date" data-date="'+key+'" aria-label="'+esc(dateLabel(key,{day:'numeric',month:'long'})+', '+events.length+' занятий, '+tasks.length+' заданий, '+notes.length+' заметок')+'"><span class="month-number">'+date.getDate()+'</span>'+dayStatusLine(key)+(events.length?'<span class="month-more">'+events.length+' зан.</span>':'')+events.slice(0,2).map(function(e){return '<span class="month-chip" data-occurrence="'+esc(e.occurrence)+'" '+colorAttr(e.subjectId)+'>'+esc(e.title)+'</span>';}).join('')+(tasks.length?'<span class="month-more">'+tasks.length+' ДЗ</span>':'')+(notes.length?'<span class="month-more">'+notes.length+' зап.</span>':'')+'</button>';}).join('')+'</div></div>';
    }else{
      var dayTasks=state.tasks.filter(function(t){return t.due===ui.calendarDate;}),dayNotes=state.notes.filter(function(n){return n.date===ui.calendarDate;});
      body='<div class="day-layout">'+agendaTimeline(ui.calendarDate,D.eventsOn(state,ui.calendarDate,{includeCancelled:true}))+'<div><section class="surface"><div class="task-heading"><div class="section-heading"><h2>Задания к этому дню</h2>'+ibtn('Добавить задание на выбранный день','new-task','plus','data-date="'+ui.calendarDate+'"')+'</div></div><div class="task-list">'+taskRows(dayTasks)+'</div></section><section class="surface padded" style="margin-top:23px"><div class="section-heading"><h2>Заметки дня</h2>'+ibtn('Добавить заметку дня','new-note','plus','data-date="'+ui.calendarDate+'"')+'</div>'+(dayNotes.length?dayNotes.map(function(n){return '<button class="day-note" data-action="open-note" data-id="'+esc(n.id)+'">'+icon('note')+'<span><strong>'+esc(n.title||'Без названия')+'</strong><p>'+esc(subjectName(n.subjectId))+'</p></span></button>';}).join(''):empty('Чистый лист','Добавь мысль или конспект к этой дате.',null,true))+'</section></div></div>';
    }
    queueMicrotask(markDates);return head+selectionTools()+body+'<div class="calendar-legend"><span>'+icon('calendar','sm')+'Цветные блоки — занятия</span><span>'+icon('tasks','sm')+'Пунктир — сроки ДЗ</span><span>'+icon('note','sm')+'Заметки связаны с датой</span></div></div>';
  }
  let formChanged=false,baseline='';
  async function allowDiscard(){
    const form=modalBody.querySelector('form');
    if(form?.dataset.saving)return false;
    if(!form||!formChanged||baseline===JSON.stringify([...new FormData(form)]))return true;
    const answer=await decision('Сохранить внесённые изменения перед закрытием формы?',{title:'Несохранённые изменения',accept:'Не сохранять',cancel:'Продолжить редактирование',danger:true,save:true});
    if(answer==='save'){if(session&&(cloudInfo.failed||!navigator.onLine&&!database?.persistent)){formError('Облако недоступно. Продолжите редактирование или повторите сохранение после подключения.');return false;}form.dataset.confirmSave='true';form.requestSubmit();return false;}return answer===true;
  }
  modalBody.addEventListener('input',e=>{if(e.target.closest('form'))formChanged=true;});
  modalBody.addEventListener('change',e=>{if(e.target.closest('form'))formChanged=true;});
  function openModal(title,html,context){
    flush();
    formChanged=false;
    modal.dataset.size=context?.size||(html.includes('calendar-bulk-form')?'wide':html.includes('<form')?'standard':'compact');
    modalBody.scrollTop=0;
    if(!modal.open)modalReturnFocus=document.activeElement;
    document.getElementById('modal-title').textContent=title;modalBody.innerHTML=html;modalContext=context||null;
    const form=modalBody.querySelector('form');baseline=form?JSON.stringify([...new FormData(form)]):'';
    if(!modal.open)modal.showModal();
    const focus=modalBody.querySelector('[autofocus]')||modal.querySelector('.modal-header button');
    focus.focus({preventScroll:true});
  }
  function closeModal(){if(modal.open)modal.close();modalContext=null;formChanged=false;}
  modal.addEventListener('close',function(){if(modalReturnFocus&&modalReturnFocus.isConnected)modalReturnFocus.focus();});
  modal.addEventListener('cancel',async e=>{e.preventDefault();if(await allowDiscard())closeModal();});
  modal.addEventListener('click',async function(e){if(e.target===modal){var r=modal.getBoundingClientRect();if(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom){if(await allowDiscard())closeModal();}}});
  function field(label,inner,hint){return '<label class="field"><span class="field-label">'+label+'</span>'+inner+(hint?'<span class="field-hint">'+hint+'</span>':'')+'</label>';}
  function input(name,value,placeholder,required,type){return '<input name="'+name+'" type="'+(type||'text')+'" value="'+esc(value??'')+'"'+(placeholder?' placeholder="'+esc(placeholder)+'"':'')+(required?' required':'')+(!type||type==='text'?' maxlength="2000"':'')+(type==='date'?' min="1900-01-01" max="2199-12-31"':'')+'>';}
  function selectSubject(name,selected,free){return '<select name="'+name+'"'+(!free?' required':'')+'>'+subjectOptions(selected,free)+'</select>';}
  function formFooter(label,deleteAction,id){return '<div id="form-error" class="form-error" role="alert" hidden></div><div class="modal-footer">'+(deleteAction?btn('Удалить',deleteAction,'quiet danger delete-action','data-id="'+esc(id)+'"'):'')+btn('Отмена','close-modal')+'<button type="submit" class="button primary">'+label+'</button></div>';}
  function contextSubject(value){return value||((ui.view==='subject'&&subject(ui.subjectId))?ui.subjectId:null);}
  function choiceCard(action,symbol,title,description,attrs){
    return '<button type="button" class="choice-card" data-action="'+action+'" '+attrs+'>'+
      '<span class="choice-icon">'+icon(symbol)+'</span><span class="choice-copy"><strong>'+esc(title)+'</strong>'+
      '<small>'+esc(description)+'</small></span></button>';
  }
  const creationOptions=[
    ['note','note','Заметка','Конспект или свободная мысль'],
    ['task','tasks','Домашнее задание','Предмет, срок и результат'],
    ['grade','grade','Оценка','Результат учебной работы'],
    ['event','calendar','Занятие','Расписание или разовое событие'],
    ['subject','book','Предмет','Новая дисциплина в кабинете']
  ];
  function creationCards(attrs){
    return '<div class="choice-grid">'+creationOptions.map(([key,symbol,title,description])=>
      choiceCard('new-'+key,symbol,title,description,attrs)).join('')+'</div>';
  }
  function showCreate(){
    const date=ui.view==='today'?agendaDate||todayKey():ui.view==='calendar'?ui.calendarDate:todayKey();
    openModal('Что добавим?',creationCards(dateAttrs(date,contextSubject())),{size:'sheet'});
  }
  function offerNote(subjectId,date){
    const attrs=dateAttrs(date||todayKey(),contextSubject(subjectId));
    const groups=[
      ['note-start','Создать с нуля',[
        ['blank','note','Свободный текст, форматирование и учебные записи'],
        ['score','music','Нотный стан, аккорды и музыкальные примеры']
      ]],
      ['note-study','Учебные шаблоны',[
        ['lecture','book','Тема, определения и выводы'],
        ['analysis','analysis','Форма, тематический материал и выводы'],
        ['harmony','harmony','Тональный план, функции и каденции'],
        ['practice','tasks','Цель, ход работы и результат'],
        ['questions','question','Вопросы и ответы преподавателя']
      ]]
    ];
    const cards=groups.map(([id,label,items])=>'<section class="choice-section" aria-labelledby="'+id+'">'+
      '<h3 id="'+id+'">'+label+'</h3><div class="choice-grid choice-grid-columns">'+
      items.map(([key,symbol,description])=>choiceCard('note-template',symbol,templates[key][0],description,attrs+' data-template="'+key+'"')).join('')+
      '</div></section>').join('');
    openModal('Новая заметка','<div class="note-chooser">'+cards+
      '<p class="choice-hint">'+icon('info','sm')+'<span>Текстовые и нотные блоки можно сочетать в любой заметке.</span></p></div>',{size:'wide'});
  }
  function newNote(subjectId,date,template,copy){
    flush();
    const now=new Date().toISOString();
    const n={id:uid('note'),subjectId:contextSubject(subjectId),title:template==='blank'?'Новая заметка':templates[template]?.[0]||'Новая заметка',
      body:encodeBody(blocksFor(template)),pinned:false,tag:template==='questions'?'question':'lecture',date:date||todayKey(),createdAt:now,updatedAt:now,...copy};
    state.notes.unshift(n);
    if(!persist()){
      state.notes=state.notes.filter(note=>note!==n);
      return;
    }
    modalReturnFocus=null;
    closeModal();
    ui.view='notes';ui.noteId=n.id;ui.preview=false;ui.noteFilter='all';ui.noteQuery='';ui.noteSubject='all';render();window.scrollTo(0,0);
    const title=document.getElementById('note-title');title?.focus();title?.select();
  }
  function showSubjectForm(id){
    var s=subject(id)||{name:'',teacher:'',room:'',color:palette[state.subjects.length%palette.length]};
    openModal(id?'Настройки предмета':'Новый предмет','<form id="subject-form"><p class="modal-lead">Начни с названия. Остальное можно заполнить позже.</p>'+field('Название предмета',input('name',s.name,'Например, гармония',true))+field('Преподаватель',input('teacher',s.teacher,'Необязательно'))+field('Аудитория или место',input('room',s.room,'Например, ауд. 204'))+field('Порядок',input('order',s.order??state.subjects.length,'',false,'number'))+field('Начало курса',input('startDate',s.startDate,'',false,'date'))+field('Конец курса',input('endDate',s.endDate,'',false,'date'))+'<label><input type="checkbox" name="archived" '+(s.archived?'checked':'')+'> В архиве</label><div class="field"><span class="field-label">Цвет предмета</span><div class="color-options">'+palette.map(function(c,i){return '<label class="color-option" style="--swatch:'+c+'"><input type="radio" name="color" value="'+c+'"'+(s.color===c?' checked':'')+' required aria-label="Цвет '+(i+1)+'"><span></span></label>';}).join('')+'</div></div>'+(!id?'<label><input name="scheduleAfter" type="checkbox"> Добавить в расписание</label>':'')+formFooter(id?'Сохранить':'Создать предмет')+'</form>',{type:'subject',id:id||null});
  }
  function showTaskForm(id,subjectId,date,preset){
    var t=state.tasks.find(function(x){return x.id===id;})||{title:preset&&preset.title||'',subjectId:contextSubject(subjectId),due:date||D.dateKey(D.addDays(new Date(),1)),details:preset&&preset.details||''};
    openModal(id?'Домашнее задание':'Новое задание','<form id="task-form">'+field('Что нужно сделать',input('title',t.title,'Например, разобрать упражнения 12–13',true))+field('Предмет',selectSubject('subjectId',t.subjectId,true))+field('Срок выполнения',input('due',t.due,'',true,'date'))+field('Подробности','<textarea name="details" rows="4" placeholder="Условия, номера упражнений, полезная мысль…">'+esc(t.details)+'</textarea>')+formFooter(id?'Сохранить':'Добавить задание',id?'delete-task':null,id)+'</form>',{type:'task',id:id||null,noteId:preset?.noteId||t.noteId||null});
  }
  function showGradeForm(id,subjectId,date){
    if(!state.subjects.length){toast('Сначала добавь предмет');showSubjectForm();return;}
    var g=state.grades.find(function(x){return x.id===id;})||{subjectId:contextSubject(subjectId)||state.subjects[0].id,title:'',date:date||todayKey(),letter:'A-'};
    const old=id&&g.percent==null;
    openModal(id?'Изменить оценку':'Новая оценка','<form id="grade-form">'+field('Предмет',selectSubject('subjectId',g.subjectId,false))+field('Работа',input('title',g.title,'Название работы',true))+field('Процент','<input type="number" name="percent" min="0" max="100" step="any" value="'+esc(g.percent??'')+'" '+(old?'':'required')+'>')+'<p id="grade-preview">'+(old?result(null,g.letter):g.percent!=null?result(g.percent):'Введите результат от 0 до 100%')+'</p>'+field('Дата',input('date',g.date,'',true,'date'))+field('Комментарий',input('comment',g.comment))+formFooter('Сохранить',id?'delete-grade':null,id)+'</form>',{id:id||null});
  }
  function showEventForm(id,date,subjectId,recurring){
    var existing=recurring?state.schedule.find(function(x){return x.id===id;}):state.events.find(function(x){return x.id===id;});
    var e=existing||{subjectId:contextSubject(subjectId)||'',date:date||ui.calendarDate||todayKey(),title:'',start:'10:00',end:'11:30',room:''};
    var initialDate=date||e.date||ui.calendarDate||todayKey();
    var isRecurring=!!recurring;
    openModal(id?'Изменить занятие':'Дополнительное занятие','<form id="event-form">'+field('Предмет',selectSubject('subjectId',e.subjectId,true))+field('Название события',input('title',e.title||'','Можно оставить пустым для занятия по предмету'))+field('Дата',input('date',initialDate,'',true,'date'))+'<div class="field-row">'+field('Начало',input('start',e.start,'',true,'time'))+field('Окончание',input('end',e.end,'',true,'time'))+'</div>'+field('Место',input('room',e.room,'Аудитория, онлайн или дома'))+field('Комментарий к разовому событию',input('comment',e.comment))+ '<div data-repeat-fields'+(isRecurring?'':' hidden')+'>'+field('Начало регулярного расписания',input('startDate',e.startDate,'',false,'date'))+field('Конец регулярного расписания',input('endDate',e.endDate,'',false,'date'))+'</div><label class="checkbox-field"><input name="recurring" type="checkbox"'+(isRecurring?' checked':'')+'><span>Повторять каждую неделю в этот день<span class="field-hint">Для повторяющегося занятия выбери предмет. Правка изменяет всё еженедельное расписание этого занятия.</span></span></label>'+formFooter(id?'Сохранить':'Добавить в календарь',id?'delete-event':null,id)+'</form>',{type:'event',id:id||null,wasRecurring:!!recurring});
  }
  function showEvent(id,date){
    const lesson=findOccurrence(id,date);
    if(!lesson)return;
    const attrs=dateAttrs(date,lesson.subjectId)+' data-id="'+esc(id)+'"';
    const rule='data-id="'+esc(lesson.id)+'"';
    openModal(lesson.title,lessonCard(lesson).replace('<lad-fold>','<lad-fold open>').replace(
      /<button[^>]*data-action="open-event"[^>]*>.*?<[/]button>/,'')+
      '<div class="modal-footer">'+btn('Только это занятие','lesson-override','primary',attrs)+
      (lesson.recurring?btn('Это и следующие занятия','schedule-edit','',rule+' data-from="'+esc(lesson.originalDate)+'"')+
        btn('Всё регулярное расписание','schedule-edit','',rule):
        btn('Редактировать событие','edit-event','',rule+' '+dateAttrs(lesson.originalDate)))+'</div>');
  }
  function showGradeScale(){
    openModal('Шкала оценок','<table class="grade-table"><tr><th>От, %</th><th>Буква</th><th>Оценка</th><th>GPA</th></tr>'+gradeScale.map(g=>'<tr><td>'+g.min+'</td><td>'+g.letter.replace('-','−')+'</td><td>'+g.mark+'</td><td>'+score(g.gpa)+'</td></tr>').join('')+'</table>');
  }
  function profileRow(symbol,title,description,action,attributes=''){
    const content=icon(symbol)+'<span><strong>'+title+'</strong><small>'+description+'</small></span>';
    return action?'<button type="button" class="profile-row" data-action="'+action+'" '+attributes+'>'+content+
      '<span class="row-chevron" aria-hidden="true">›</span></button>':'<div class="profile-row">'+content+'</div>';
  }
  function canMigrate(){
    try{
      return [STORAGE_KEY,LEGACY].some(key=>{
        const raw=localStorage.getItem(key);
        if(!raw)return false;
        const local=migrate(JSON.parse(raw));
        return Object.entries(local).some(([key,value])=>key!=='version'&&value.length>0);
      });
    }catch{return false;}
  }
  function settingToggle(id,title,description,checked){
    return '<label class="setting-toggle"><span><strong>'+title+'</strong><small>'+description+'</small></span>'+
      '<input id="'+id+'" type="checkbox" role="switch" '+(checked?'checked':'')+'></label>';
  }
  function refreshProfileStatus(){
    const label=document.getElementById('profile-sync');
    if(!label)return;
    label.textContent=session?cloudStatus:'Записи в этом браузере';
    if(session)modalBody.querySelector('#diagnostic-last').textContent=cloudInfo.lastSaved?.toLocaleString('ru-RU')||'Нет подтверждений в этой вкладке';
    if(session)modalBody.querySelector('#diagnostic-pending').textContent=cloudInfo.pending?'Есть':cloudInfo.failed?'Запись отклонена':'Нет';
    modalBody.querySelector('#diagnostic-error').textContent=cloudInfo.error||'';
    label.dataset.tone=cloudStatus==='Сохранено в облаке'?'online':'neutral';
    const retry=modalBody.querySelector('[data-action="retry"]');
    if(retry)retry.hidden=!cloudStatus.startsWith('Ошибка сохранения');
  }
  function showSettings(){
    const migration=session&&canMigrate();
    openModal('Настройки','<div class="profile-summary"><span class="avatar settings-avatar" aria-hidden="true"></span>'+
      '<div><h3 id="settings-name"></h3><p id="settings-email"></p><span class="sync-pill" id="profile-sync" role="status"></span></div></div>'+
      '<section class="settings-group"><h3>Аккаунт и устройство</h3>'+
      (session?
        settingToggle('settings-remember','Оставаться в системе',session.remember?'Постоянная сессия Google':'Сессия Google в этой вкладке',session.remember)+
        settingToggle('settings-offline','Офлайн-сохранение',database?.persistent?'Кэш и черновики на этом устройстве':session.trusted?'Хранилище устройства недоступно':'Данные хранятся в памяти вкладки',session.trusted)+
        profileRow('device','Очистить облачный кэш','Удалить копии и черновик на этом устройстве','clear-cache'):
        profileRow('lock','Перейти ко входу','Открыть экран входа в облачный кабинет','switch'))+'</section>'+
      '<section class="settings-group"><h3>Данные и резервные копии</h3>'+
      profileRow('download','Скачать резервную копию','Экспорт записей в JSON','export')+
      profileRow('upload','Восстановить данные','Объединение с записями из файла JSON','import')+
      (session?profileRow('device','Перенести локальные записи',migration?'Объединение с облачным кабинетом':'На этом адресе подходящих записей нет',migration?'legacy':null)+
        profileRow('check','Повторить сохранение','Отправить изменения в облако','retry','hidden'):
        profileRow('spark','Добавить учебный пример','Заполнить локальный кабинет демонстрационными записями','reset-demo'))+
      '</section><section class="settings-group">'+profileRow('settings','Внешний вид','Тема, цвет, плотность и текст заметок','appearance')+'</section><lad-fold class="settings-group diagnostics"><button type="button" class="fold-trigger" aria-expanded="false">Диагностика хранения</button><dl>'+
      '<dt>Режим</dt><dd>'+(session?'Облачный кабинет':'Локальный кабинет')+'</dd>'+
      (session?'<dt>Проект Firebase</dt><dd>'+esc(session.app.options.projectId)+'</dd><dt>База</dt><dd>(default)</dd>'+
      '<dt>Последнее облачное сохранение</dt><dd id="diagnostic-last"></dd><dt>Ожидающие изменения</dt><dd id="diagnostic-pending"></dd>':
      '<dt>Хранение</dt><dd>В этом браузере</dd>')+'</dl><p id="diagnostic-error" role="alert"></p>'+
      (session&&!database?.exceptionsReady?'<p>Для облачных исключений расписания требуется обновление правил.</p>':'')+'</lad-fold>'+
      '<section class="settings-group"><h3>Учебные настройки</h3>'+
      profileRow('grade','Шкала оценок','Проценты, буквы и GPA','grade-scale')+
      profileRow('calendar','Период журнала','Настройка диапазона дат','journal-range')+'</section>'+
      (session?'<section class="settings-group settings-exit">'+profileRow('logout','Выйти из аккаунта','Завершить сессию Google','logout')+'</section>':''),
      {size:'settings'});
    const user=session?.user;
    const google=user?.providerData?.find(item=>item.providerId==='google.com');
    document.getElementById('settings-name').textContent=user?.displayName||google?.displayName||(session?'Личный аккаунт':'Локальный кабинет');
    document.getElementById('settings-email').textContent=session?['Вход через Google',user.email||google?.email].filter(Boolean).join(' · '):'Записи доступны на этом устройстве';
    paintAvatar(modalBody.querySelector('.settings-avatar'),user);
    refreshProfileStatus();
  }
  async function allowSessionChange(message){
    flush();
    return !database?.dirty||await confirmAction(message+' Есть несинхронизированные изменения. Сначала скачайте резервную копию или явно продолжите.');
  }
  modalBody.addEventListener('change',async event=>{
    const input=event.target;
    if(!session||!['settings-remember','settings-offline'].includes(input.id))return;
    const remember=input.id==='settings-remember';
    input.disabled=true;
    try{
      if(remember){
        await session.setRemember(input.checked);
        input.closest('label').querySelector('small').textContent=input.checked?'Постоянная сессия Google':'Сессия Google в этой вкладке';
      }else{
        flush();
        if(database?.dirty){input.checked=session.trusted;toast('Дождитесь синхронизации или скачайте резервную копию.');return;}
        session.setOffline(input.checked);
        location.reload();
      }
    }catch{
      input.checked=remember?session.remember:session.trusted;
      toast('Устройство не сохранило настройку.');
    }finally{input.disabled=false;}
  });
  function previewImport(raw,source=null){
    migrationSource=source;
    const data=migrate(raw);
    if(session){const demo=D.createInitialData();if(Object.keys(demo).some(g=>Array.isArray(demo[g])&&demo[g].some(sample=>data[g].some(row=>row.id===sample.id&&comparable(normalize(g,sample))===comparable(row)))))throw Error('В файле есть демонстрационные записи. Для облака выберите копию с личными данными.');}
    const plan=mergePlan(state,data);
    if(plan.conflicts.length)throw Error('Импорт остановлен. Различается содержимое: '+plan.conflicts.slice(0,3).join(', '));
    importCandidate=data;
    showConfirm('Объединить записи?', 'Предметы: '+data.subjects.length+', заметки: '+data.notes.length+', оценки: '+data.grades.length+'. Новых записей: '+plan.added.length+'. '+(session?'Записи будут отправлены в Firestore.':'Сохранение в этом браузере.'),'confirm-import');
  }
  function showConfirm(title,description,action,id,extra){openModal(title,'<p class="modal-lead">'+esc(description)+'</p><div class="modal-footer">'+btn('Отмена','close-modal')+btn(action.startsWith('confirm-delete')?'Удалить':action==='confirm-import'?'Объединить':action==='reload-cabinet'?'Перезагрузить':'Продолжить',action,action.startsWith('confirm-delete')?'danger':'primary','data-id="'+esc(id||'')+'" '+(extra||''))+'</div>');}
  function exportData(){
    flush();var blob=new Blob([JSON.stringify(state,null,2)],{type:'application/json;charset=utf-8'}),url=URL.createObjectURL(blob),a=document.createElement('a');a.href=url;a.download='lad-backup-'+todayKey()+'.json';a.click();setTimeout(function(){URL.revokeObjectURL(url);},1000);toast('Резервная копия готова к скачиванию');
  }
  function showSearch(){
    openModal('Поиск в кабинете','<label class="search-field">'+icon('search')+'<input id="global-search" type="search" placeholder="Предмет, мысль или задание…" aria-label="Поиск в кабинете" autofocus></label><div class="search-results" id="search-results">'+empty('Что будем искать?','Поиск работает по предметам, тексту заметок и заданиям.',null,true)+'</div>');
  }
  function updateSearch(query){
    var q=query.trim().toLocaleLowerCase('ru'),rows=[];
    if(q){
      state.subjects.filter(function(s){return (s.name+' '+s.teacher).toLocaleLowerCase('ru').includes(q);}).forEach(function(s){rows.push({action:'open-subject',id:s.id,title:s.name,sub:'Предмет',icon:'book'});});
      state.notes.filter(function(n){return (n.title+' '+noteInfo(n).text).toLocaleLowerCase('ru').includes(q);}).forEach(function(n){rows.push({action:'open-note',id:n.id,title:n.title||'Без названия',sub:'Заметка · '+subjectName(n.subjectId),icon:'note'});});
      state.tasks.filter(function(t){return (t.title+' '+t.details).toLocaleLowerCase('ru').includes(q);}).forEach(function(t){rows.push({action:'edit-task',id:t.id,title:t.title,sub:'Задание · '+subjectName(t.subjectId),icon:'tasks'});});
    }
    var el=document.getElementById('search-results');if(el)el.innerHTML=rows.length?rows.slice(0,25).map(function(r){return '<button class="search-result" data-action="'+r.action+'" data-id="'+esc(r.id)+'">'+icon(r.icon)+'<span><strong>'+esc(r.title)+'</strong><small>'+esc(r.sub)+'</small></span></button>';}).join(''):empty(q?'Ничего не найдено':'Что будем искать?',q?'Попробуй другое слово или часть названия.':'Поиск работает по предметам, заметкам и заданиям.',null,true);
  }
  function formError(message){
    const field=/пересеч|время|окончани/i.test(message)?modalBody.querySelector('[name=end]'):/процент/i.test(message)?modalBody.querySelector('[name=percent]'):/названи/i.test(message)?modalBody.querySelector('[name=name],[name=title]'):null;
    if(field){field.focus();field.setAttribute('aria-invalid','true');field.setAttribute('aria-describedby','form-error');}
    var el=document.getElementById('form-error');if(el){el.hidden=false;el.textContent=message;}return false;}
  async function onSubmit(event){
    var form=event.target;if(!form.matches('form'))return;event.preventDefault();
    var fd=new FormData(form),ctx=modalContext||{},obj;
    if(form.dataset.saving)return;
    const waitForServer=Boolean(session&&form.dataset.confirmSave);
    if(waitForServer&&(database.dirty||!navigator.onLine))return formError('Дождитесь подключения и синхронизации. Введённые значения сохранены в форме.');
    const localBefore=!session||waitForServer?structuredClone(state):null;
    async function saveForm(){
      if(waitForServer){
        form.dataset.saving='true';form.inert=true;
        const sent=structuredClone(state);
        let ok=false;
        try{ok=await database.save();}finally{delete form.dataset.saving;form.inert=false;}
        if(ok)return true;
        // Undo only this submit's local mutations; keep snapshots received during the write.
        for(const group of Object.keys(sent).filter(k=>Array.isArray(sent[k]))){
          const before=new Map(localBefore[group].map(row=>[row.id,row])),after=new Map(sent[group].map(row=>[row.id,row]));
          for(const id of new Set([...before.keys(),...after.keys()])){
            if(JSON.stringify(before.get(id))===JSON.stringify(after.get(id)))continue;
            if(JSON.stringify(state[group].find(r=>r.id===id))!==JSON.stringify(after.get(id)))continue;
            if(before.has(id))replaceRecord(group,before.get(id));else state[group]=state[group].filter(r=>r.id!==id);
          }
        }
        return formError('Сервер не подтвердил сохранение. Проверьте подключение и повторите попытку.');
      }
      if(persist())return true;
      if(localBefore)Object.assign(state,localBefore);
      return formError('Сохранение недоступно. Форма осталась открытой.');
    }
    async function finishForm(){if(await saveForm()){closeModal();render();}}
    function v(key){return String(fd.get(key)||'').trim();}
    if(['period-form','exam-form','range-form'].includes(form.id)){
      const p={...preferences(state,todayKey())};
      if(form.id==='exam-form'){
        const existing=state.exams.find(x=>x.subjectId===ctx.subjectId&&x.periodId===ctx.periodId);
        const bytes=new TextEncoder().encode(JSON.stringify([ctx.subjectId,ctx.periodId]));
        const stableId=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',bytes)),n=>n.toString(16).padStart(2,'0')).join('');
        const exam={id:existing?.id||stableId,subjectId:ctx.subjectId,periodId:ctx.periodId,required:fd.has('required'),date:v('date')||null,comment:v('comment'),percent:v('percent')===''?null:Number(v('percent')),weightPercent:v('weightPercent')===''?null:Number(v('weightPercent'))};
        if(existing)Object.assign(existing,exam);else state.exams.push(exam);
      }else{
        if(form.id==='period-form'||v('mode')==='range'){if(v('startDate')>v('endDate'))return formError('Начало должно быть раньше окончания');}
        if(form.id==='period-form'){const period={id:ctx.id||uid('period'),name:v('name'),startDate:v('startDate'),endDate:v('endDate')};const old=state.periods.find(r=>r.id===period.id);if(old)Object.assign(old,period);else state.periods.push(period);p.mode='semester';p.periodId=period.id;}
        else {p.mode=v('mode');if(p.mode==='semester')p.periodId=v('periodId');if(p.mode==='months'){p.month=v('month');p.months=Number(v('months'));}if(p.mode==='range'){p.startDate=v('startDate');p.endDate=v('endDate');}}
        state.settings=[p];
      }
      if(!await saveForm())return;closeModal();render();return;
    }
    if(form.id==='select-range-form'){
      try{if(v('end')<v('start'))throw Error('Конец раньше начала.');selectDays(v('start'),v('end'),false);}catch(error){return formError(error.message);}
      ui.calendarDate=v('start');selectionMode=true;anchorDate=v('start');closeModal();render();return;
    }
    if(form.id==='calendar-bulk-form'){
      try{
        const plan=bulkPlan(form,ctx.days);
        if(plan.writes.length>1&&!await decision('Изменений в расписании: '+plan.writes.length,{title:'Применить изменения?',accept:'Применить'}))return;
        for(const change of plan.writes){
          if(change.remove)state[change.group]=state[change.group].filter(row=>row.id!==change.remove);
          else replaceRecord(change.group,change.row);
        }
        await finishForm();if(!modal.open&&!session)notify('Изменений сохранено: '+plan.writes.length,'success');
      }catch(error){return formError(error.message);}
      return;
    }
    if(form.id==='subject-form'){
      if(!v('name'))return formError('Введи название предмета.');
      if(state.subjects.some(function(s){return s.id!==ctx.id&&s.name.toLocaleLowerCase('ru')===v('name').toLocaleLowerCase('ru');}))return formError('Предмет с таким названием уже есть.');
      obj=subject(ctx.id);var isNew=!obj;if(isNew)obj={id:uid('subject')};
      const order=Number(v('order'));if(!Number.isInteger(order)||order<0||order>1000000||v('startDate')&&v('endDate')&&v('startDate')>v('endDate'))return formError('Проверь порядок и даты курса.');
      Object.assign(obj,{order,archived:fd.has('archived'),startDate:v('startDate')||null,endDate:v('endDate')||null});
      obj.name=v('name');obj.short=obj.name[0].toUpperCase();obj.teacher=v('teacher');obj.room=v('room');obj.color=palette.includes(v('color'))?v('color'):palette[0];
      if(isNew)state.subjects.push(obj);if(!await saveForm())return;closeModal();openSubject(obj.id);if(isNew&&fd.has('scheduleAfter')){showSubjectSchedule(obj);return;}if(!session)toast(isNew?'Предмет добавлен':'Предмет обновлён');return;
    }
    if(form.id==='task-form'){
      if(!v('title')||!validDate(v('due')))return formError('Укажи задание и корректную дату.');
      obj=state.tasks.find(function(t){return t.id===ctx.id;});var newTask=!obj;if(newTask)obj={id:uid('task'),done:false};
      obj.title=v('title');obj.subjectId=v('subjectId')||null;obj.noteId=ctx.noteId??null;obj.details=v('details');obj.due=v('due');
      if(newTask)state.tasks.unshift(obj);if(!await saveForm())return;closeModal();render();if(!session)toast(newTask?'Задание добавлено':'Задание обновлено');return;
    }
    if(form.id==='grade-form'){
      if(!subject(v('subjectId'))||(v('percent')!==''&&!validPercent(Number(v('percent'))))||!v('title')||!validDate(v('date')))return formError('Проверь предмет, оценку, название и дату.');
      obj=state.grades.find(function(g){return g.id===ctx.id;});var newGrade=!obj;if(newGrade)obj={id:uid('grade')};
      obj.subjectId=v('subjectId');obj.percent=v('percent')===''?null:Number(v('percent'));obj.letter=category(obj.percent)?.letter??obj.letter;obj.comment=v('comment');obj.title=v('title');obj.date=v('date');if(newGrade)state.grades.push(obj);
      if(!await saveForm())return;closeModal();openSubject(obj.subjectId,'grades');toast(session?cloudStatus:'Оценка сохранена. Средний балл обновлён.');return;
    }
    if(form.id==='note-rename-form'){
      const note=state.notes.find(n=>n.id===ctx.id);if(!note)return;
      note.title=v('title');noteChanged(note);closeModal();render();return;
    }
    if(form.id==='day-override-form'){
      const row={id:ctx.date,date:ctx.date,status:v('status'),comment:v('comment')};
      if(v('extras')==='cancel'&&['rest','holiday'].includes(row.status))cancelExtras(ctx.date);
      if(row.status==='study'&&!row.comment)state.dayOverrides=state.dayOverrides.filter(r=>r.id!==row.id);
      else replaceRecord('dayOverrides',row);
      await finishForm();return;
    }
    if(form.id==='lesson-override-form'){
      const original=ctx.lesson,date=v('date'),start=v('start'),end=v('end');
      if(!validDate(date)||!validTime(start)||!validTime(end)||end<=start)return formError('Проверьте дату и время занятия.');
      const status=v('lessonStatus');
      if(status!=='cancelled'&&D.eventsOn(state,date).some(r=>r.occurrence!==original.occurrence&&start<r.end&&r.start<end)&&!form.dataset.overlapAccepted){
        form.dataset.overlapAccepted='true';return formError('В это время уже есть занятие. Повторите сохранение, чтобы подтвердить пересечение.');
      }
      const base=(original.recurring?state.schedule:state.events).find(r=>r.id===original.id);
      if(!base)return formError('Правило этого занятия уже удалено.');
      const moved=date!==original.originalDate, retimed=start!==base.start||end!==base.end;
      const room=v('room')===(base.room||subject(base.subjectId)?.room||'')?null:v('room');
      const attendance=status==='cancelled'?original.attendance:v('attendance'),comment=v('comment');
      const row={id:original.occurrence,scheduleId:original.id,originalDate:original.originalDate,status,attendance,
        newDate:moved?date:null,newStart:retimed?start:null,newEnd:retimed?end:null,room,comment};
      if(status==='scheduled'&&attendance==='unmarked'&&!moved&&!retimed&&room===null&&!comment&&!D.dayOverride(state,date)){
        state.lessonOverrides=state.lessonOverrides.filter(r=>r.id!==row.id);
      }else replaceRecord('lessonOverrides',row);
      await finishForm();return;
    }
    if(form.id==='attendance-period-form'||form.id==='schedule-period-form'){
      const range=readSchedulePeriod(form);
      if(!range)return formError('Выберите корректный диапазон дат.');
      if(form.id==='attendance-period-form'){
        if(!range.endDate||D.shiftDate(range.startDate,366)<range.endDate)return formError('Выберите период не длиннее года.');
        attendancePeriod=range;closeModal();render();return;
      }
      const targets=periodTargets(range);
      let plan={schedule:state.schedule,lessonOverrides:state.lessonOverrides};
      try{
        for(const row of targets){
          if(row.endDate&&row.endDate<range.startDate){
            plan.schedule=[...plan.schedule,{...row,id:uid('schedule'),...range}];
          }else{
            plan=D.planRuleChange(plan,row,{...row,endDate:range.endDate},range.startDate,uid('schedule'));
          }
        }
      }catch(error){return formError(error.message);}
      Object.assign(state,plan);await finishForm();return;
    }
    if(form.id==='subject-schedule-form'){
      const rules=fd.getAll('weekdays').map(day=>({id:uid('schedule'),subjectId:ctx.subjectId,weekday:Number(day),start:v('start'),end:v('end'),room:'',startDate:v('startDate'),endDate:v('endDate')||null}));
      if(!rules.length||v('start')>=v('end')||v('endDate')&&v('endDate')<v('startDate'))return formError('Проверьте дни, время и период.');
      if(rules.some(r=>state.schedule.some(s=>D.overlaps(s,r)))&&!await confirmAction('Есть пересечения расписания. Добавить занятия?'))return;
      state.schedule.push(...rules);await finishForm();return;
    }
    if(form.id==='schedule-form'){
      const current=state.schedule.find(row=>row.id===ctx.id);
      const replacement={id:current?.id||uid('schedule'),subjectId:v('subjectId'),weekday:Number(v('weekday')),
        start:v('start'),end:v('end'),room:v('room'),startDate:v('startDate')||null,endDate:v('endDate')||null};
      if(ctx.from&&(!replacement.startDate||replacement.startDate<ctx.from))replacement.startDate=ctx.from;
      try{normalize('schedule',replacement);}catch{return formError('Проверьте предмет, даты и время занятия.');}
      if(state.schedule.some(row=>row.id!==current?.id&&D.overlaps(row,replacement))&&!form.dataset.overlapAccepted){
        form.dataset.overlapAccepted='true';return formError('В выбранном периоде есть пересечение расписания. Повторите сохранение, чтобы подтвердить.');
      }
      try{Object.assign(state,D.planRuleChange(state,current,replacement,ctx.from,uid('schedule')));}
      catch(error){return formError(error.message);}
      await finishForm();return;
    }
    if(form.id==='event-form'){
      var date=v('date'),start=v('start'),end=v('end'),repeat=fd.has('recurring'),sid=v('subjectId')||null;
      if(!validDate(date)||!validTime(start)||!validTime(end)||end<=start)return formError('Время окончания должно быть позже начала. Проверь дату.');
      if(repeat&&((v('startDate')&&date<v('startDate'))||(v('endDate')&&date>v('endDate'))))return formError('Дата занятия должна попадать в границы расписания.');
      if(repeat&&!subject(sid))return formError('Для еженедельного занятия выбери предмет. Для свободного события отключи повторение.');
      if(!sid&&!v('title'))return formError('Введи название события или выбери предмет.');
      var collisions=D.eventsOn(state,date).filter(function(e){return e.id!==ctx.id&&start<e.end&&end>e.start;});
      if(collisions.length&&!form.dataset.overlapAccepted){form.dataset.overlapAccepted='true';return formError('Пересечение с «'+collisions[0].title+'». Если это намеренно, нажми «Сохранить» или «Добавить» ещё раз.');}
      if(ctx.id){
        const hasOverrides=state.lessonOverrides.some(row=>row.scheduleId===ctx.id);
        const oldEvent=state.events.find(row=>row.id===ctx.id);
        if(hasOverrides&&oldEvent&&(repeat||oldEvent.date!==date))return formError('У события есть индивидуальная отметка. Измените дату через «Только это занятие».');
        state.schedule=state.schedule.filter(function(e){return e.id!==ctx.id;});state.events=state.events.filter(function(e){return e.id!==ctx.id;});}
      var id=ctx.id||uid('event'),room=v('room');
      if(repeat)state.schedule.push({id:id,subjectId:sid,weekday:((localDate(date).getDay()+6)%7)+1,startDate:v('startDate')||date,endDate:v('endDate')||null,start:start,end:end,room:room});
      else state.events.push({id:id,subjectId:sid,title:v('title')||'Дополнительное занятие',date:date,start:start,end:end,room:room,comment:v('comment'),kind:sid?'lesson':'event'});
      if(!await saveForm())return;closeModal();ui.view='calendar';ui.calendarDate=date;ui.calendarMode='day';render();toast(session?cloudStatus:repeat?'Еженедельное занятие сохранено':'Событие добавлено в календарь');return;
    }
  }
  function noteChanged(note){
    note.updatedAt=new Date().toISOString();
    if(!editorConflict||editorConflict.id!==note.id)writeDraft(note);
    queueSave();
    const items=document.getElementById('note-list-items');if(items)items.innerHTML=noteListMarkup();
    const updated=document.querySelector('.note-updated');if(updated)updated.textContent='Изменено сегодня';
  }
  function updateNoteField(target){
    const note=state.notes.find(x=>x.id===ui.noteId);if(!note)return;
    if(target.id==='note-title'){note.title=target.value;target.style.height='auto';target.style.height=target.scrollHeight+'px';}
    else if(target.id==='note-subject')note.subjectId=target.value||null;
    else if(target.id==='note-date')note.date=validDate(target.value)?target.value:null;
    else if(target.id==='note-tag')note.tag=target.value;
    else return;
    noteChanged(note);
  }
  function exportSingle(note){
    const copy=emptyState();
    copy.notes=[note];const linked=subject(note.subjectId);if(linked)copy.subjects=[linked];
    downloadNote((note.title||'Заметка')+'.json',JSON.stringify(copy,null,2),'application/json;charset=utf-8');
  }
  function replaceRecord(group,row){
    const index=state[group].findIndex(item=>item.id===row.id);
    if(index<0)state[group].push(row);else state[group][index]=row;
  }
  function cancelExtras(date){
    for(const e of D.eventsOn(state,date).filter(e=>!e.recurring&&e.kind==='lesson')){
      const previous=state.lessonOverrides.find(r=>r.id===e.occurrence);
      replaceRecord('lessonOverrides',{id:e.occurrence,scheduleId:e.id,originalDate:e.originalDate,attendance:'unmarked',newDate:null,newStart:null,newEnd:null,room:null,comment:'',...previous,status:'cancelled'});
    }
  }
  function finishCalendarSave(){
    persist();closeModal();render();
  }
  const sidebarPopover=document.getElementById('sidebar-popover');
  const sidebarToggle=document.querySelector('.sidebar-toggle');
  let sidebarAnchor=null;
  function setSidebar(collapsed){
    document.documentElement.classList.toggle('sidebar-collapsed',collapsed);
    sidebarToggle.setAttribute('aria-expanded',String(!collapsed));
    sidebarToggle.title=collapsed?'Развернуть панель':'Свернуть панель';
    sidebarToggle.setAttribute('aria-label',sidebarToggle.title);
  }
  try{setSidebar(localStorage.getItem('lad-sidebar-collapsed')==='true');}catch{}
  function updateSidebarSync(text){
    const label=text,trigger=document.querySelector('.sidebar-sync');
    trigger.title=label;trigger.setAttribute('aria-label',label+' · подробности');
    trigger.querySelector('[role=status]').textContent=label;
    const glyph=label==='Сохранено в браузере'?'device':(label.includes('Ошибка')||label==='Нет связи с облаком')?'sync-error':label==='Офлайн'?'device':label.startsWith('Сохранение')||label.startsWith('Ожидает')||label.startsWith('Подключение')?'sync':'cloud';
    trigger.querySelector('use').setAttribute('href','#i-'+glyph);
    const status=sidebarPopover.querySelector('[data-sync-status]');if(status)status.textContent=label;
    const retry=sidebarPopover.querySelector('[data-action=retry]');if(retry)retry.hidden=!cloudInfo.failed;
    const last=sidebarPopover.querySelector('[data-sync-last]');if(last)last.textContent=cloudInfo.lastSaved?.toLocaleString('ru-RU')||'Нет подтверждённых записей';
    const pending=sidebarPopover.querySelector('[data-sync-pending]');if(pending)pending.textContent=cloudInfo.pending?'Есть':cloudInfo.failed?'Запись отклонена':'Нет';
    const connection=sidebarPopover.querySelector('[data-sync-connection]');
    if(connection)connection.textContent=!navigator.onLine?'Офлайн':cloudInfo.connectionError?'Нет связи с облаком':'Есть сеть';
  }
  sidebarPopover.addEventListener('toggle',()=>{if(!sidebarPopover.matches(':popover-open'))sidebarAnchor?.setAttribute('aria-expanded','false');});
  function showSidebarPopover(anchor,profile){
    if(sidebarPopover.matches(':popover-open')){
      sidebarPopover.hidePopover();
      sidebarAnchor?.setAttribute('aria-expanded','false');
      if(sidebarAnchor===anchor)return;
    }
    sidebarAnchor=anchor;
    sidebarPopover.style.insetInlineStart=(document.querySelector('.sidebar').getBoundingClientRect().right+8)+'px';
    sidebarPopover.style.bottom=Math.max(10,innerHeight-anchor.getBoundingClientRect().bottom)+'px';
    sidebarPopover.innerHTML=profile?[
      ['Аккаунт и профиль','profile-account','settings'],['Внешний вид','appearance','spark'],
      ['Данные и синхронизация','profile-data','device'],['Учебные настройки','profile-study','book'],
      ...(session?[['Выйти из аккаунта','logout','logout']]:[])
    ].map(([label,action,symbol])=>btn(label,action,'',null,symbol)).join(''):
      '<strong>Данные и синхронизация</strong><p data-sync-status></p><dl><dt>Режим</dt><dd>'+(session?'Облачный':'Локальный')+'</dd><dt>Подключение</dt><dd data-sync-connection>'+(navigator.onLine?'Есть сеть':'Офлайн')+'</dd>'+
      (session?'<dt>Последняя запись</dt><dd data-sync-last></dd><dt>Ожидающие изменения</dt><dd data-sync-pending></dd>':'')+
      '</dl>'+btn('Повторить сохранение','retry','compact','hidden')+btn('Настройки данных','profile-data','compact');
    if(!profile){updateSidebarSync(session?cloudStatus:storageProblem?'Ошибка сохранения':'Сохранено в браузере');
      if(!session&&!storageProblem)anchor.querySelector('use').setAttribute('href','#i-device');}
    if(typeof sidebarPopover.showPopover!=='function'){showSettings();return;}
    sidebarPopover.showPopover();anchor.setAttribute('aria-expanded','true');sidebarPopover.querySelector('button:not([hidden])')?.focus();
  }
  async function handleClick(event){
    var b=event.target.closest('button[data-action]');if(!b)return;
    var a=b.dataset.action,id=b.dataset.id,sid=b.dataset.subject,date=b.dataset.date;
    if(a==='toggle-sidebar'){
      const collapsed=!document.documentElement.classList.contains('sidebar-collapsed');
      setSidebar(collapsed);try{localStorage.setItem('lad-sidebar-collapsed',String(collapsed));}catch{}return;
    }
    if(a==='sidebar-sync'||a==='sidebar-profile'){showSidebarPopover(b,a==='sidebar-profile');return;}
    if(sidebarPopover.contains(b)&&sidebarPopover.matches(':popover-open')){sidebarPopover.hidePopover();sidebarAnchor.focus();}
    if(['profile-account','profile-data','profile-study'].includes(a)){
      showSettings();
      const section=modalBody.querySelector(a==='profile-data'?'[data-action=export]':a==='profile-study'?'[data-action=grade-scale]':'#settings-name');
      section?.scrollIntoView({block:'nearest'});if(section?.matches('button'))section.focus({preventScroll:true});return;
    }
    if(ignoreClick&&b.closest('.calendar-page'))return;
    if(a==='calendar-date'&&!selectionMode&&!event.ctrlKey&&!event.metaKey&&!event.shiftKey&&b.matches('.month-cell')){
      const chip=event.target.closest('[data-occurrence]');
      if(chip){showEvent(chip.dataset.occurrence,date);return;}
      if(event.detail!==0&&!event.target.closest('.month-number,.month-more,.day-status')){showEventForm(null,date,null,false);return;}
    }
    if(a==='calendar-date'&&(selectionMode||event.ctrlKey||event.metaKey||event.shiftKey)){
      if(event.shiftKey&&anchorDate){try{selectDays(anchorDate,date,event.ctrlKey||event.metaKey);}catch(error){toast(error.message);}}
      else{if(chosenDays.has(date))chosenDays.delete(date);else chosenDays.add(date);anchorDate=date;}
      render();return;
    }
    if(a==='select-mode'){selectionMode=!selectionMode;render();return;}
    if(a==='select-clear'){chosenDays.clear();anchorDate='';render();return;}
    if(a==='select-range'){
      const first=[...chosenDays].sort()[0]||ui.calendarDate;
      openModal('Выбрать диапазон','<form id="select-range-form">'+field('Начало',input('start',first,'',true,'date'))+
        field('Конец',input('end',[...chosenDays].sort().at(-1)||first,'',true,'date'))+formFooter('Выбрать')+'</form>');return;
    }
    if(a==='calendar-bulk'){showBulk([...chosenDays].sort());return;}
    if(a==='schedule-copy'){showBulk([ui.calendarDate],'','copyWeek');return;}
    if(a==='schedule-duplicate'){
      const row=state.schedule.find(r=>r.id===id);if(!row)return;
      showScheduleForm(null,row.weekday);const f=modalBody.querySelector('form');
      for(const k of ['subjectId','start','end','room','startDate','endDate'])f.elements[k].value=row[k]||'';
      f.elements.weekday.focus();return;
    }
    if(a==='agenda-shift'||a==='agenda-date'){
      agendaDate=a==='agenda-date'?date:Number(b.dataset.delta)?D.shiftDate(agendaDate||todayKey(),Number(b.dataset.delta)):todayKey();
      render();return;
    }
    if(a==='calendar-section'){calendarSection=b.dataset.mode;navigate('calendar');return;}
    if(session&&database?.exceptionsReady===false&&['day-override','lesson-override'].includes(a)){
      toast('Для облачных исключений расписания требуется обновление правил.');return;
    }
    if(a==='day-override'){showDayOverride(date);return;}
    if(a==='lesson-marks'||a==='lesson-set'){
      const lesson=findOccurrence(id,date);if(!lesson)return;
      if(a==='lesson-marks'){
        if(lesson.cancelled)return;
        openModal('Посещение · '+lesson.title,'<div class="day-create-menu">'+Object.keys(D.attendanceLabels).map(key=>btn(lessonBadge(key),'lesson-set','',dateAttrs(date,lesson.subjectId)+' data-id="'+esc(id)+'" data-value="'+key+'" aria-pressed="'+(key===lesson.attendance)+'"')).join('')+'</div>');return;
      }
      const value=b.dataset.value;
      const previous=state.lessonOverrides.find(r=>r.id===id);
      const row={id,scheduleId:lesson.id,originalDate:lesson.originalDate,status:'scheduled',attendance:lesson.attendance,newDate:null,newStart:null,newEnd:null,room:null,comment:'',...previous};
      if(value==='restore')row.status='scheduled';
      else if(value==='cancel')row.status='cancelled';
      else if(!lesson.cancelled&&Object.hasOwn(D.attendanceLabels,value))row.attendance=value;
      else return;
      replaceRecord('lessonOverrides',row);finishCalendarSave();return;
    }
    if(a==='lesson-override'){showLessonOverride(id,date);return;}
    if(a==='schedule-scope'){
      const row=state.schedule.find(item=>item.id===id);
      if(!row)return;
      const key='data-id="'+esc(id)+'"';
      openModal(subjectName(row.subjectId),'<p class="modal-lead">Выберите, с какого дня применить изменения.</p><div class="modal-footer">'+
        btn('С сегодняшнего дня','schedule-edit','primary',key+' data-from="'+todayKey()+'"')+
        btn('Дублировать','schedule-duplicate','',key)+btn('Вся серия','schedule-edit','',key)+'</div>');
      return;
    }
    if(a==='schedule-edit'){showScheduleForm(id,Number(b.dataset.weekday),b.dataset.from);return;}
    if(a==='schedule-period'||a==='attendance-period'){showPeriodForm(a==='attendance-period');return;}
    if(a==='reset-day'||a==='reset-lesson'){
      if(!await confirmAction('Сбросить внесённые изменения?'))return;
      if(a==='reset-day')state.dayOverrides=state.dayOverrides.filter(row=>row.date!==date);
      else state.lessonOverrides=state.lessonOverrides.filter(row=>row.id!==id);
      finishCalendarSave();return;
    }
    if(a==='delete-schedule-rule'){
      if(!await confirmAction('Удалить всю серию и её отметки посещаемости? Задания, заметки и оценки сохранятся.'))return;
      state.schedule=state.schedule.filter(row=>row.id!==id);
      state.lessonOverrides=state.lessonOverrides.filter(row=>row.scheduleId!==id);
      finishCalendarSave();return;
    }
    if(a==='close-modal'){if(await allowDiscard())closeModal();return;}
    if(a==='navigate'){if(!await mayLeaveNote())return;closeModal();navigate(b.dataset.view);return;}
    if(a==='open-subject'){if(!await mayLeaveNote())return;closeModal();openSubject(id);return;}
    if(a==='open-note'){if(!await mayLeaveNote())return;closeModal();openNote(id);return;}
    if(a==='open-note-list'){if(!await mayLeaveNote())return;flush();ui.noteId=id;ui.preview=true;render();return;}
    if(a==='subject-tab'){flush();ui.subjectTab=b.dataset.tab;render();return;}
    if(a==='day-create'){
      openModal('Создать · '+dateLabel(date),creationCards(dateAttrs(date,'')),{size:'sheet'});
      return;
    }
    if(a==='create'){showCreate();return;}
    if(a==='new-subject'){showSubjectForm();return;}
    if(a==='edit-subject'){showSubjectForm(id);return;}
    if(a==='new-note'){offerNote(sid,date);return;}
    if(a==='note-template'){
      const chooser=b.closest('.note-chooser');
      if(!modal.open||!chooser||chooser.hasAttribute('aria-busy'))return;
      chooser.setAttribute('aria-busy','true');
      try{
        if(await mayLeaveNote()&&modal.open&&chooser.isConnected)newNote(sid,date,b.dataset.template);
      }catch{
        notify('Не удалось создать заметку. Повторите попытку.','error');
      }finally{
        chooser.removeAttribute('aria-busy');
      }
      return;
    }
    if(a==='new-task'){showTaskForm(null,sid,date);return;}
    if(a==='edit-task'){showTaskForm(id);return;}
    if(a==='new-grade'){showGradeForm(null,sid,date);return;}
    if(a==='edit-grade'){showGradeForm(id);return;}
    if(a==='new-event'){showEventForm(null,date||ui.calendarDate,sid,false);return;}
    if(a==='edit-event'){showEventForm(id,date,null,b.dataset.recurring==='true');return;}
    if(a==='open-event'){showEvent(id,date);return;}
    if(a==='appearance'){openModal('Внешний вид',window.ladAppearance.settings(),{size:'appearance'});return;}
    if(a==='settings'){showSettings();return;}
    if(a==='grade-scale'){showGradeScale();return;}
    if(a==='search'){showSearch();return;}
    if(a==='export'){exportData();return;}
    if(a==='import'){document.getElementById('import-input').click();return;}
    if(a==='subject-grades'){openSubject(id,'grades');return;}
    if(a==='journal-filter'){lowOnly=b.dataset.low==='true';render();return;}
    if(a.startsWith('journal-')){journalForms(state,todayKey(),openModal,a,id);return;}
    if(a==='reset-demo'&&!session){try{previewImport(D.createInitialData());}catch(e){toast(e.message);}return;}
    if(a==='legacy'){try{const raw=localStorage.getItem(STORAGE_KEY)||localStorage.getItem(LEGACY);if(!raw)throw Error('Локальные записи не найдены. Можно импортировать файл JSON.');previewImport(JSON.parse(raw),'localStorage');}catch(e){toast(e.message);}return;}
    if(a==='confirm-import'&&importCandidate){
      b.disabled=true;try{const plan=mergePlan(state,importCandidate);if(plan.conflicts.length)throw Error('Обнаружены конфликты. Проверьте копию.');
      if(session){await database.importRows(plan.added);}else{const old=state;state=plan.merged;if(!persist()){state=old;throw Error('Ошибка сохранения копии');}}
      if(session&&migrationSource){try{localStorage.setItem('lad-migration-'+session.user.uid,JSON.stringify({source:migrationSource,verifiedAt:new Date().toISOString()}));}catch{}}
      importCandidate=null;migrationSource=null;closeModal();render();toast('Объединение завершено');}catch(e){toast(e.message);}finally{b.disabled=false;}return;}
    if(a==='retry'){database?.retry();return;}
    if(a==='switch'){flush();location.reload();return;}
    if(a==='logout'){
      if(!await allowSessionChange('Выйти из аккаунта?'))return;
      try{await session.logout();}catch{toast('Не удалось выйти. Попробуйте ещё раз.');}
      return;
    }
    if(a==='clear-cache'){
      flush();
      if(database?.dirty){toast('Есть несинхронизированные изменения. Дождитесь сохранения или скачайте копию.');return;}
      if(!await confirmAction('Удалить облачный кэш и черновик на этом устройстве? Записи в облаке и локальный кабинет сохранятся.'))return;
      b.disabled=true;
      try{
        const key='lad-draft-'+session.user.uid;
        await database.clearCache();
        session.setOffline(false);
        localStorage.removeItem(key);
        location.reload();
      }catch{
        showConfirm('Кэш не очищен','Закройте остальные вкладки «Лада», перезагрузите страницу и повторите очистку.','reload-cabinet');
      }
      return;
    }
    if(a==='reload-cabinet'){location.reload();return;}
    if(a==='task-filter'){ui.taskFilter=b.dataset.filter;render();return;}
    if(a==='note-filter'){flush();ui.noteFilter=b.dataset.filter;render();return;}
    if(a==='note-back'){if(!await mayLeaveNote())return;flush();ui.noteId=null;render();return;}
    if(a==='note-mode'){if(!await mayLeaveNote())return;flush();ui.preview=b.dataset.mode==='preview';render();if(!ui.preview)composer?.focus();return;}
    if(a==='note-save'){persist();return;}
    if(a==='note-reload'){render();return;}
    if(a==='note-conflict-copy'||a==='note-conflict-download'){
      if(!editorConflict)return;
      const copy=editorConflict.note;
      if(a==='note-conflict-download'){exportSingle(copy);return;}
      editorConflict=null;newNote(copy.subjectId,copy.date,'blank',{...copy,id:uid('note'),title:(copy.title+' — копия').slice(0,180),
        createdAt:new Date().toISOString(),updatedAt:new Date().toISOString(),pinned:false});return;
    }
    if(['pin-note','note-to-task','note-rename','note-duplicate','note-copy','note-download','note-markdown','note-print','delete-note'].includes(a)){
      const note=state.notes.find(n=>n.id===id);if(!note)return;
      b.closest('lad-fold')?.removeAttribute('open');
      if(a==='pin-note'){const previous=note.pinned;note.pinned=!previous;noteChanged(note);b.textContent=note.pinned?'Открепить':'Закрепить';
        if(!session){const stamp=note.updatedAt;notify(note.pinned?'Заметка закреплена':'Закрепление снято','success',{label:'Отменить',run:()=>{if(state.notes.includes(note)&&note.updatedAt===stamp){note.pinned=previous;noteChanged(note);render();}}});}return;}
      if(a==='note-to-task'){showTaskForm(null,note.subjectId,note.date,{noteId:note.id,title:note.title,details:plainBody(note.body).slice(0,1000)});return;}
      if(a==='note-rename'){openModal('Переименовать заметку','<form id="note-rename-form">'+
        field('Заголовок','<input name="title" maxlength="180" required value="'+esc(note.title)+'">')+formFooter('Сохранить')+'</form>',{id});return;}
      if(a==='note-duplicate'){if(!await mayLeaveNote())return;newNote(note.subjectId,note.date,'blank',{...note,id:uid('note'),pinned:false,
        title:(note.title+' — копия').slice(0,180),createdAt:new Date().toISOString(),updatedAt:new Date().toISOString()});return;}
      if(a==='note-copy'){try{await navigator.clipboard.writeText(composer?.text()??plainBody(note.body));toast('Текст скопирован');}catch{toast('Браузер заблокировал буфер обмена.');}return;}
      if(a==='note-download'){
        if(composer?.hasOversize())downloadNote((note.title||'Заметка')+' — несохранённый текст.txt',composer.text(),'text/plain;charset=utf-8');
        else exportSingle(editorConflict?.id===id?editorConflict.note:note);
        return;
      }
      if(a==='note-markdown'){
        const source=editorConflict?.id===id?editorConflict.note.body:note.body;
        if(noteHasStaff(source)&&!await confirmAction('В Markdown останутся текст и подписи. Редактируемые ноты можно сохранить в JSON. Экспортировать Markdown?'))return;
        const markdown=markdownBody(source);
        if(markdown===null){toast('Скачайте исходное содержимое заметки.');return;}
        downloadNote((note.title||'Заметка')+'.md',markdown,'text/markdown;charset=utf-8');return;
      }
      if(a==='note-print'){
        if(!await mayLeaveNote())return;ui.preview=true;render();
        document.body.classList.add('print-note');
        window.addEventListener('afterprint',()=>document.body.classList.remove('print-note'),{once:true});
        window.print();return;
      }
      if(a==='delete-note'){
        if(!await mayLeaveNote())return;
        showConfirm('Удалить заметку?','«'+(note.title||'Без названия')+'» будет удалена. Связанные задания сохранятся.','confirm-delete-note',id);return;
      }
    }
    if(a.startsWith('delete-')&&!await allowDiscard())return;
    if(a==='confirm-delete-note'){
      flush();
      if(database?.dirty||session&&!navigator.onLine){toast('Дождитесь синхронизации перед удалением.');return;}
      const note=state.notes.find(n=>n.id===id);if(!note)return;
      b.disabled=true;
      const linked=state.tasks.filter(t=>t.noteId===id).map(t=>t.id);
      state.notes=state.notes.filter(n=>n.id!==id);state.tasks.forEach(t=>{if(t.noteId===id)t.noteId=null;});
      const saved=session?await database.save():persist();
      if(!saved){
        if(!state.notes.some(n=>n.id===id))state.notes.push(note);
        state.tasks.forEach(t=>{if(linked.includes(t.id)&&!t.noteId)t.noteId=id;});
        database?.retry();b.disabled=false;ui.noteId=id;render();toast('Удалить заметку не удалось. Запись восстановлена.');return;
      }
      noteHistory.delete(id);ui.noteId=null;closeModal();render();toast('Заметка удалена');return;
    }
    if(a==='delete-task'){showConfirm('Удалить задание?','Задание исчезнет из предмета и календаря.','confirm-delete-task',id);return;}
    if(a==='confirm-delete-task'){state.tasks=state.tasks.filter(function(t){return t.id!==id;});persist();closeModal();render();toast('Задание удалено');return;}
    if(a==='delete-grade'){showConfirm('Удалить оценку?','Средний балл будет пересчитан по оставшимся работам.','confirm-delete-grade',id);return;}
    if(a==='confirm-delete-grade'){state.grades=state.grades.filter(function(g){return g.id!==id;});persist();closeModal();render();toast('Оценка удалена. Средний балл обновлён.');return;}
    if(a==='delete-event'){var recurring=state.schedule.some(function(e){return e.id===id;});showConfirm(recurring?'Удалить еженедельное занятие?':'Удалить событие?',recurring?'Это удалит занятие из всех недель расписания. Связанные заметки останутся.':'Событие будет удалено. Заметки этой даты останутся.','confirm-delete-event',id);return;}
    if(a==='confirm-delete-event'){state.lessonOverrides=state.lessonOverrides.filter(row=>row.scheduleId!==id);state.schedule=state.schedule.filter(function(e){return e.id!==id;});state.events=state.events.filter(function(e){return e.id!==id;});persist();closeModal();render();toast('Расписание обновлено');return;}
    if(a==='calendar-week'){calendarSection='calendar';ui.calendarMode='week';navigate('calendar');return;}
    if(a==='calendar-mode'){ui.calendarMode=b.dataset.mode;render();return;}
    if(a==='calendar-date'){ui.calendarDate=date;ui.calendarMode='day';render();window.scrollTo(0,0);return;}
    if(a==='calendar-today'){ui.calendarDate=todayKey();render();return;}
    if(a==='calendar-prev'||a==='calendar-next'){var amount=a==='calendar-next'?1:-1,d=localDate(ui.calendarDate);if(ui.calendarMode==='month')d=new Date(d.getFullYear(),d.getMonth()+amount,1);else d=D.addDays(d,amount*(ui.calendarMode==='week'?7:1));ui.calendarDate=D.dateKey(d);render();return;}
  }
  document.addEventListener('click',handleClick);
  document.addEventListener('submit',onSubmit);
  document.addEventListener('input',function(e){
    if(e.target.name==='percent'&&e.target.closest('#grade-form'))document.getElementById('grade-preview').textContent=result(e.target.value===''?null:e.target.valueAsNumber);
    if(e.target.id==='note-title')updateNoteField(e.target);
    else if(e.target.id==='note-search'){ui.noteQuery=e.target.value;document.getElementById('note-list-items').innerHTML=noteListMarkup();}
    else if(e.target.id==='global-search')updateSearch(e.target.value);
    var form=e.target.closest('#event-form,#schedule-form,#lesson-override-form');if(form)delete form.dataset.overlapAccepted;
  });
  document.addEventListener('change',function(e){
    if(e.target.name==='recurring'&&e.target.form?.id==='event-form')e.target.form.querySelector('[data-repeat-fields]').hidden=!e.target.checked;
    if(e.target.matches('[data-jump-date]')&&validDate(e.target.value)){ui.calendarDate=e.target.value;render();return;}
    if(e.target.name==='subjectId'&&e.target.form?.elements.room){e.target.form.elements.room.placeholder=subject(e.target.value)?.room||'Аудитория';const hint=e.target.form.querySelector('.subject-teacher');if(hint)hint.textContent=subject(e.target.value)?.teacher||'';}
    if(['note-view-filter','note-sort','note-subject-filter'].includes(e.target.name)){
      if(e.target.name==='note-view-filter')ui.noteFilter=e.target.value;
      if(e.target.name==='note-sort')noteSort=e.target.value;
      if(e.target.name==='note-subject-filter')ui.noteSubject=e.target.value;
      document.getElementById('note-list-items').innerHTML=noteListMarkup();
      return;
    }
    if(e.target.dataset.taskCheck){var t=state.tasks.find(function(x){return x.id===e.target.dataset.taskCheck;});if(t){t.done=e.target.checked;persist();render();toast(t.done?'Задание выполнено. Хорошая работа!':'Задание возвращено в работу');}}
    if(['note-subject','note-date','note-tag'].includes(e.target.id))updateNoteField(e.target);
  });
  document.getElementById('import-input').addEventListener('change',async function(e){
    var file=e.target.files[0];e.target.value='';if(!file)return;
    try{if(file.size>10*1024*1024)throw new Error('Выбери JSON-файл меньше 10 МБ.');var parsed=JSON.parse(await file.text());previewImport(parsed);}
    catch{notify('Не удалось прочитать резервную копию. Проверьте формат JSON и содержимое файла.','error');}
  });
  document.addEventListener('keydown',function(e){
    if(!ready)return;
    if((e.ctrlKey||e.metaKey)&&e.key.toLowerCase()==='k'){e.preventDefault();showSearch();}
    if((e.ctrlKey||e.metaKey)&&e.key.toLowerCase()==='s'){e.preventDefault();persist();toast(session?cloudStatus:storageProblem?'Не удалось сохранить. Скачай копию.':'Изменения сохранены в браузере');}
  });
  window.addEventListener('lad-session-ended',()=>{
    ready=false;clearTimeout(saveTimer);saveTimer=null;database?.close();database=null;
    state=emptyState();ui.noteId=null;ui.subjectId=null;importCandidate=null;
  });
  window.addEventListener('beforeunload',e=>{flush();if(session&&database?.dirty||composer?.hasOversize()||editorConflict){e.preventDefault();e.returnValue='';}});
  modalBody.addEventListener('invalid',event=>{
    const field=event.target;if(!field.matches('input,select,textarea'))return;
    event.preventDefault();const label=field.closest('label');if(!label)return;
    let error=label.querySelector('.input-error');
    if(!error){error=document.createElement('small');error.className='input-error';error.id='invalid-'+field.name;label.append(error);}
    error.textContent=field.validity.valueMissing?'Заполните это поле.':field.validationMessage;
    field.setAttribute('aria-invalid','true');field.setAttribute('aria-describedby',error.id);
    if(field===field.form?.querySelector(':invalid'))field.focus();
  },true);
  modalBody.addEventListener('input',event=>{const f=event.target;if(f.validity?.valid&&f.hasAttribute('aria-invalid')){
    f.closest('label')?.querySelector('.input-error')?.remove();f.removeAttribute('aria-invalid');f.removeAttribute('aria-describedby');}});
  document.addEventListener('visibilitychange',function(){if(document.hidden)flush();});
  async function startCabinet(){
  if(session){
    const updateStatus=(text,info)=>{
      if(info?.failed&&!cloudInfo.failed)notify(info.error||text,'error',{label:'Повторить',run:()=>database?.retry()});
      showCloudStatus(text,info);
      if(draftKey&&cloudStatus==='Сохранено в облаке'&&!database?.dirty&&database){
        try{
          const raw=localStorage.getItem(draftKey);
          if(raw){
            const draft=JSON.parse(raw),note=state.notes.find(n=>n.id===draft.id);
            if(note&&comparable(note)===comparable(draft))localStorage.removeItem(draftKey);
          }
        }catch{}
      }
    };
    try{document.querySelector('#entry-status').classList.add('loading-state');database=await connect(session,state,()=>{if(!ready)return;
      if(ui.view!=='notes'||ui.preview||!ui.noteId){render();return;}
      const n=state.notes.find(row=>row.id===ui.noteId);
      if(!n){showNoteConflict();return;}
      for(const [id,key] of [['note-title','title'],['note-date','date'],['note-tag','tag'],['note-subject','subjectId']]){
        const el=document.getElementById(id),value=n[key]??'';
        if(!el||el.value===value||el===document.activeElement)continue;
        el.value=value;
      }
      const list=document.getElementById('note-list-items');if(list)list.innerHTML=noteListMarkup();
      showNoteConflict();renderNav();},updateStatus);}
    catch(error){
      document.querySelector('#entry-status').classList.remove('loading-state');document.querySelector('#entry-status').textContent='Не удалось открыть кабинет. '+firebaseMessage(error);
      document.querySelector('#entry-actions').hidden=false;
      document.querySelector('#cloud-entry-options').hidden=true;
      const retry=document.querySelector('#local-entry');
      retry.textContent='Повторить подключение';
      const local=retry.cloneNode(false);
      local.removeAttribute('id');
      local.textContent='Открыть локальный кабинет';
      local.onclick=()=>{sessionStorage.setItem('lad-open-local','yes');location.reload();};
      retry.after(local);
      retry.onclick=()=>location.reload();
      return;
    }
    document.querySelector('#top-storage-mode').textContent='Облачный кабинет';
    document.querySelector('.profile-text small').textContent='Личный аккаунт';
    document.querySelector('.profile-text b').textContent=session.user.displayName||'Мой профиль';
    document.querySelector('.sidebar .profile').title=document.querySelector('.profile-text b').textContent;
    document.querySelectorAll('.profile .avatar,.top-avatar').forEach(target=>paintAvatar(target,session.user));
  }
  if(session)await restoreDraft();
  ready=true;document.body.classList.remove('locked');document.querySelector('#entry').hidden=true;
  render();
  }
  await startCabinet();
