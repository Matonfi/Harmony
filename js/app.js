import * as D from './calendar.js';
import {gradeScale,category,badge,summary,result,validPercent} from './grading.js';
import {migrate,mergePlan,emptyState,validDate,normalize,comparable} from './migration.js';
import {journal,attention,preferences} from './journal.js';
import {journalForms} from './journal-forms.js';
import {enter,paintAvatar} from './auth.js';
import {connect} from './database.js';
const session=await enter();
let database=null, ready=false, cloudStatus='Загрузка…', lowOnly=false;
const LEGACY='lad-theory-personal-v1';
  var STORAGE_KEY = 'lad-theory-personal-v2';
  var main = document.getElementById('main');
  var modal = document.getElementById('modal');
  var modalBody = document.getElementById('modal-body');
  var invalidLocalData=false, storageProblem = false, saveTimer = null, toastTimer = null, modalReturnFocus = null, modalContext = null;
  var importCandidate = null, migrationSource = null;
  const draftKey=session?.trusted?'lad-draft-'+session.user.uid:null;
  function writeDraft(note){
    if(!draftKey)return;
    try{localStorage.setItem(draftKey,JSON.stringify(note));}catch{toast('Черновик доступен только во вкладке. Скачайте JSON.');}
  }
  function restoreDraft(){
    if(!draftKey)return;
    try{
      const raw=localStorage.getItem(draftKey);if(!raw)return;
      const note=normalize('notes',JSON.parse(raw));
      const cloud=state.notes.find(n=>n.id===note.id);
      if(cloud&&comparable(note)===comparable(cloud)){localStorage.removeItem(draftKey);return;}
      if(confirm('Есть локальный черновик заметки. Открыть восстановленную копию?')){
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
  function subjectColor(id){var s=subject(id);return s?s.color:'#9b87ae';}
  function colorAttr(id){return 'style="--subject-color:'+subjectColor(id)+'"';}
  function subjectPill(id){return '<span class="chip" '+colorAttr(id)+'>'+esc(subjectName(id))+'</span>';}
  function noteSummary(note){return note.body.replace(/^[#>*-]+\s*/gm,'').replace(/\*\*/g,'').replace(/\n/g,' ').slice(0,180);}
  function wordCount(text){return text.trim()?text.trim().split(/\s+/).length:0;}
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
    if(session){try{database?.save();return true;}catch(e){toast('Ошибка сохранения: '+e.message);return false;}}
    if(invalidLocalData){toast('Исходный файл повреждён. Новые записи можно скачать в JSON.');return false;}
    try{localStorage.setItem(STORAGE_KEY,JSON.stringify(state));storageProblem=false;var el=document.getElementById('save-status');if(el)el.textContent='Сохранено в браузере';return true;}
    catch(e){storageProblem=true;var el=document.getElementById('save-status');if(el)el.textContent='Не сохранено · скачай копию';toast('Браузер не сохранил изменения. Скачай копию в настройках.');return false;}
  }
  function queueSave(){if(session){cloudStatus='Сохраняется…';refreshProfileStatus();}clearTimeout(saveTimer);var el=document.getElementById('save-status');if(el)el.textContent='Сохраняется…';saveTimer=setTimeout(persist,800);}
  function flush(){if(saveTimer)persist();}
  function toast(message){var el=document.getElementById('toast');clearTimeout(toastTimer);el.textContent=message;el.classList.add('visible');toastTimer=setTimeout(function(){el.classList.remove('visible');},3400);}
  function activeSubjects(){return state.subjects.filter(s=>!s.archived).sort((a,b)=>(a.order??0)-(b.order??0));}
  function renderNav(){
    document.getElementById('desktop-nav').innerHTML=navItems.map(function(n){var active=ui.view===n.id||(ui.view==='subject'&&n.id==='subjects');return '<button class="nav-item" data-action="navigate" data-view="'+n.id+'"'+(active?' aria-current="page"':'')+'>'+icon(n.icon)+'<span>'+n.name+'</span>'+(n.id==='notes'?'<span class="nav-count">'+state.notes.length+'</span>':'')+'</button>';}).join('');
    document.getElementById('mobile-nav').innerHTML=navItems.map(function(n){var active=ui.view===n.id||(ui.view==='subject'&&n.id==='subjects');return '<button data-action="navigate" data-view="'+n.id+'"'+(active?' aria-current="page"':'')+'>'+icon(n.icon)+'<span>'+n.name+'</span></button>';}).join('');
    document.getElementById('sidebar-subjects').innerHTML=activeSubjects().map(function(s){return '<button class="side-subject'+(ui.view==='subject'&&ui.subjectId===s.id?' active':'')+'" data-action="open-subject" data-id="'+esc(s.id)+'" style="--subject-color:'+s.color+'"><span class="subject-dot"></span><span>'+esc(s.name)+'</span></button>';}).join('');
    document.getElementById('topbar-section').textContent=ui.view==='subject'?subjectName(ui.subjectId):(navItems.find(function(n){return n.id===ui.view;})||navItems[0]).name;
  }
  function render(){
    renderNav();
    var content=ui.view==='today'?renderToday():ui.view==='subjects'?renderSubjects():ui.view==='subject'?renderSubject():ui.view==='notes'?renderNotes():ui.view==='journal'?journal(state,todayKey(),lowOnly):renderCalendar();
    main.innerHTML=warn()+content+footer();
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
    var attrs='data-action="open-event" data-id="'+esc(e.id)+'" data-date="'+e.date+'" '+colorAttr(e.subjectId);
    if(kind==='week')return '<button class="week-event" '+attrs+'><span class="event-time">'+e.start+'–'+e.end+'</span><strong>'+esc(e.title)+'</strong><span class="event-room">'+esc(e.room||'Личное событие')+'</span></button>';
    return '<div class="schedule-item"><div class="schedule-time">'+e.start+'<small>'+e.end+'</small></div><button class="schedule-event" '+attrs+'><strong>'+esc(e.title)+'</strong><span class="meta">'+esc(e.room||'Место не указано')+(e.recurring?' · занятие':' · событие')+'</span></button></div>';
  }
  function recentNotes(notes){
    return notes.map(function(n){return '<button class="recent-note" data-action="open-note" data-id="'+esc(n.id)+'">'+subjectPill(n.subjectId)+'<h3>'+esc(n.title||'Без названия')+'</h3><p>'+esc(noteSummary(n))+'</p></button>';}).join('');
  }
  function renderToday(){
    var events=D.eventsOn(state,todayKey()),open=state.tasks.filter(function(t){return !t.done;}).sort(function(a,b){return a.due.localeCompare(b.due);});
    var shown=ui.taskFilter==='done'?state.tasks.filter(function(t){return t.done;}):ui.taskFilter==='today'?open.filter(function(t){return t.due===todayKey();}):open;
    var done=state.tasks.filter(function(t){return t.done;}).length;
    var recent=state.notes.slice().sort(function(a,b){return b.updatedAt.localeCompare(a.updatedAt);}).slice(0,2);
    return '<div class="page-heading"><div><div class="eyebrow">'+esc(dateLabel(todayKey(),{weekday:'long',day:'numeric',month:'long'}))+'</div><h1>Твой учебный день</h1><p>Мысли, занятия и маленькие шаги к пониманию музыки.</p></div>'+btn('Календарь','navigate','', 'data-view="calendar"','calendar')+'</div>'+
      '<section class="hero"><div class="hero-content"><div class="hero-kicker">'+icon('spark','sm')+' ПРОСТРАНСТВО ДЛЯ МУЗЫКИ</div><h2>Пусть знания складываются в гармонию.</h2><p>Сегодня '+plural(events.length,'занятие','занятия','занятий')+'. Все конспекты, вопросы и планы — под рукой.</p><div class="button-row">'+btn('Новая заметка','new-note','primary','','plus')+btn('Мои предметы','navigate','quiet','data-view="subjects"')+'</div></div><div class="hero-art" aria-hidden="true"><div class="art-sheet"><div class="art-title"></div><div class="art-staff"><i class="art-note"></i><i class="art-note"></i><i class="art-note"></i><i class="art-note"></i></div><div class="art-lines"></div></div><div class="art-chip">'+icon('check','sm')+'В своём ритме</div></div></section>'+
      '<div class="dashboard"><div class="dashboard-main"><section><div class="section-heading"><h2>Мои предметы <span>'+activeSubjects().length+'</span></h2>'+textBtn('Все предметы','navigate','data-view="subjects"')+'</div><div class="subject-grid">'+activeSubjects().slice(0,3).map(subjectCard).join('')+(state.subjects.length===0?'<button class="subject-create" data-action="new-subject">'+icon('plus')+'Добавить предмет</button>':'')+'</div></section>'+
      '<section class="surface"><div class="task-heading"><div class="section-heading"><h2>Домашние задания <span>'+open.length+'</span></h2>'+ibtn('Добавить домашнее задание','new-task','plus')+'</div></div><div class="tabs" role="group" aria-label="Фильтр заданий">'+[['open','Актуальные'],['today','На сегодня'],['done','Готово']].map(function(x){return '<button class="tab'+(ui.taskFilter===x[0]?' active':'')+'" data-action="task-filter" data-filter="'+x[0]+'" aria-pressed="'+(ui.taskFilter===x[0])+'">'+x[1]+'</button>';}).join('')+'</div><div class="task-list">'+taskRows(shown)+'</div><div class="task-footer"><div class="meta">'+done+' из '+state.tasks.length+' заданий выполнено</div><div class="progress-track"><div class="progress-fill" style="width:'+(state.tasks.length?Math.round(done/state.tasks.length*100):0)+'%"></div></div></div></section></div>'+
      '<aside class="dashboard-aside">'+attention(state,todayKey())+'<section class="surface padded"><div class="section-heading"><h2>Расписание</h2><span class="meta">Сегодня</span></div>'+(events.length?events.map(function(e){return eventButton(e);}).join(''):empty('Свободный день','Можно выбрать время для самостоятельной работы.',null,true))+'<div class="schedule-bottom">'+textBtn('Посмотреть неделю','calendar-week')+'</div></section><section class="surface padded"><div class="section-heading"><h2>Продолжить запись</h2>'+icon('note','sm')+'</div>'+(recent.length?recentNotes(recent):empty('Первая мысль','Создай заметку и продолжи её позже.',null,true))+'</section><div class="tiny-note">'+icon('music')+'<p>Хороший конспект сохраняет не только правило, но и твоё понимание.</p></div></aside></div>';
  }
  function renderSubjects(){
    return '<div class="page-heading"><div><div class="eyebrow">Моя учёба</div><h1>Предметы</h1><p>Каждая дисциплина — своя тетрадь, задания и результаты.</p></div><div class="heading-actions">'+btn('<span class="desktop-label" aria-hidden="true">Добавить предмет</span><span class="sr-only">Добавить предмет</span>','new-subject','primary','','plus')+'</div></div><div class="subject-grid full">'+[...activeSubjects(),...state.subjects.filter(s=>s.archived)].map(subjectCard).join('')+'<button class="subject-create" data-action="new-subject">'+icon('plus')+'Добавить предмет</button></div><div class="scale-box" style="margin-top:25px">На карточке показана средняя по точным процентам работ. Каждый предмет хранит свои заметки, задания и расписание.</div>';
  }
  function noteRows(notes){
    return notes.map(function(n){return '<button class="note-row" data-action="open-note" data-id="'+esc(n.id)+'"><span class="note-row-symbol">'+icon('note')+'</span><span class="note-row-content"><h3>'+esc(n.title||'Без названия')+'</h3><span class="meta"><span>'+updatedLabel(n)+'</span><span>'+plural(wordCount(n.body),'слово','слова','слов')+'</span></span></span>'+(n.pinned?'<span class="pin">'+icon('pin','sm')+'</span>':'')+'</button>';}).join('');
  }
  function renderSubject(){
    var s=subject(ui.subjectId);if(!s){ui.view='subjects';return renderSubjects();}
    var notes=state.notes.filter(function(n){return n.subjectId===s.id;}).sort(function(a,b){return Number(b.pinned)-Number(a.pinned)||b.updatedAt.localeCompare(a.updatedAt);});
    var tasks=state.tasks.filter(function(t){return t.subjectId===s.id;}).sort(function(a,b){return Number(a.done)-Number(b.done)||a.due.localeCompare(b.due);});
    var grades=state.grades.filter(function(g){return g.subjectId===s.id;}).sort(function(a,b){return b.date.localeCompare(a.date);});
    var avg=summary(grades);
    var head='<div class="breadcrumbs">'+textBtn('Предметы','navigate','data-view="subjects"')+'<span>/</span><span>'+esc(s.name)+'</span></div><div class="page-heading"><div class="subject-header"><span class="subject-symbol" style="--subject-color:'+s.color+'">'+icon('book')+'</span><div><h1>'+esc(s.name)+'</h1><p>'+esc(s.teacher||'Личный предмет')+(s.room?' · '+esc(s.room):'')+'</p></div></div>'+ibtn('Редактировать предмет','edit-subject','edit','data-id="'+esc(s.id)+'"')+'</div><div class="tabs subject-tabs" role="group" aria-label="Разделы предмета">'+[['overview','Обзор'],['notes','Заметки'],['tasks','Задания'],['grades','Оценки']].map(function(t){return '<button class="tab'+(ui.subjectTab===t[0]?' active':'')+'" data-action="subject-tab" data-tab="'+t[0]+'" aria-pressed="'+(ui.subjectTab===t[0])+'">'+t[1]+'</button>';}).join('')+'</div>';
    if(ui.subjectTab==='notes')return head+'<div class="section-heading"><h2>'+plural(notes.length,'запись','записи','записей')+'</h2>'+btn('Новая заметка','new-note','primary','data-subject="'+esc(s.id)+'"','plus')+'</div>'+(notes.length?'<div class="note-list-grid">'+notes.map(function(n){return '<button class="note-tile" data-action="open-note" data-id="'+esc(n.id)+'"><span class="chip neutral">'+(n.tag==='question'?'Вопрос':n.tag==='idea'?'Идея':'Конспект')+'</span><h3>'+esc(n.title||'Без названия')+'</h3><p>'+esc(noteSummary(n))+'</p><div class="meta">'+updatedLabel(n)+(n.pinned?' · закреплено':'')+'</div></button>';}).join('')+'</div>':empty('Начни свою тетрадь','Правило, музыкальный пример или мысль — всё может стать первой записью.',btn('Создать заметку','new-note','primary','data-subject="'+esc(s.id)+'"','plus')));
    if(ui.subjectTab==='tasks')return head+'<div class="section-heading"><h2>Домашние задания</h2>'+btn('Добавить','new-task','primary','data-subject="'+esc(s.id)+'"','plus')+'</div><section class="surface"><div class="task-list">'+taskRows(tasks)+'</div></section>';
    if(ui.subjectTab==='grades')return head+'<section class="surface padded"><h2>Текущая средняя</h2>'+badge(avg.mean)+(avg.partial?' · неполные данные':'')+'<div class="section-heading"><h2>История работ</h2>'+btn('Добавить оценку','new-grade','primary','data-subject="'+esc(s.id)+'"')+'</div>'+grades.map(g=>'<article class="journal-tools"><b>'+esc(g.title)+'</b> · '+dateLabel(g.date)+' '+badge(g.percent,g.letter)+' '+ibtn('Редактировать работу','edit-grade','edit','data-id="'+esc(g.id)+'"')+'<p>'+esc(g.comment)+'</p></article>').join('')+textBtn('Шкала оценок','grade-scale')+'</section>';
    var next=[];for(var i=0;i<7;i++){var key=D.dateKey(D.addDays(new Date(),i));D.eventsOn(state,key).filter(function(e){return e.subjectId===s.id;}).forEach(function(e){next.push(e);});}
    return head+'<div class="stat-grid"><div class="surface stat-card"><div class="small muted">Текущая средняя</div><div class="stat-number">'+badge(avg.mean)+(avg.partial?' · неполные данные':'')+'</div><div class="meta">'+plural(grades.length,'оценка','оценки','оценок')+' по работам</div></div><div class="surface stat-card"><div class="small muted">Мои записи</div><div class="stat-number">'+notes.length+'</div><div class="meta">Конспекты и мысли</div></div><div class="surface stat-card"><div class="small muted">Нужно сделать</div><div class="stat-number">'+tasks.filter(function(t){return !t.done;}).length+'</div><div class="meta">Домашние задания</div></div></div><div class="subject-overview"><div><section class="surface padded"><div class="section-heading"><h2>Последние заметки</h2>'+ibtn('Новая заметка по предмету','new-note','plus','data-subject="'+esc(s.id)+'"')+'</div>'+(notes.length?noteRows(notes.slice(0,4)):empty('Чистая страница','Добавь конспект занятия.',null,true))+'</section><section class="surface" style="margin-top:24px"><div class="task-heading"><div class="section-heading"><h2>Ближайшие задания</h2>'+ibtn('Добавить задание по предмету','new-task','plus','data-subject="'+esc(s.id)+'"')+'</div></div><div class="task-list">'+taskRows(tasks.filter(function(t){return !t.done;}),4)+'</div></section></div><aside><section class="surface padded"><div class="section-heading"><h2>На этой неделе</h2>'+ibtn('Добавить занятие','new-event','plus','data-subject="'+esc(s.id)+'"')+'</div>'+(next.length?next.slice(0,3).map(function(e){return '<div class="meta" style="margin-top:19px">'+dateLabel(e.date,{weekday:'short',day:'numeric',month:'long'})+'</div>'+eventButton(e);}).join(''):empty('Занятий пока нет','Добавь предмет в расписание.',null,true))+'</section></aside></div>';
  }
  function filteredNotes(){return state.notes.filter(function(n){return (ui.noteFilter!=='pinned'||n.pinned)&&(ui.noteFilter!=='free'||!n.subjectId)&&(ui.noteSubject==='all'||n.subjectId===ui.noteSubject)&&(!ui.noteQuery||(n.title+' '+n.body+' '+subjectName(n.subjectId)).toLocaleLowerCase('ru').includes(ui.noteQuery.toLocaleLowerCase('ru')));}).sort(function(a,b){return Number(b.pinned)-Number(a.pinned)||b.updatedAt.localeCompare(a.updatedAt);});}
  function noteListMarkup(){
    var notes=filteredNotes();
    return notes.length?notes.map(function(n){return '<button class="note-list-button'+(n.id===ui.noteId?' active':'')+'" data-action="open-note-list" data-id="'+esc(n.id)+'"'+(n.id===ui.noteId?' aria-current="true"':'')+'>'+subjectPill(n.subjectId)+'<h3>'+esc(n.title||'Без названия')+'</h3><p>'+esc(noteSummary(n)||'Пока здесь чистый лист')+'</p><div class="meta"><span>'+updatedLabel(n)+'</span>'+(n.pinned?icon('pin','sm'):'')+'</div></button>';}).join(''):empty('Ничего не найдено','Попробуй изменить запрос или фильтр.',null,true);
  }
  function markdown(text){
    function inline(s){return esc(s).replace(/\*\*(.+?)\*\*/g,'<strong>$1</strong>');}
    var lines=text.split('\n'),html='',inList=false;
    lines.forEach(function(line){
      if(/^[-*] /.test(line)){if(!inList){html+='<ul>';inList=true;}html+='<li>'+inline(line.slice(2))+'</li>';return;}
      if(inList){html+='</ul>';inList=false;}
      if(/^### /.test(line))html+='<h3>'+inline(line.slice(4))+'</h3>';
      else if(/^## /.test(line))html+='<h2>'+inline(line.slice(3))+'</h2>';
      else if(/^# /.test(line))html+='<h2>'+inline(line.slice(2))+'</h2>';
      else if(/^> /.test(line))html+='<blockquote>'+inline(line.slice(2))+'</blockquote>';
      else if(line.trim())html+='<p>'+inline(line)+'</p>';
    });
    if(inList)html+='</ul>';return html||'<p class="muted">Здесь появится твой конспект. Переключись в режим записи, чтобы начать.</p>';
  }
  function subjectOptions(selected,allowFree){return (allowFree?'<option value="">Без предмета</option>':'')+state.subjects.filter(s=>!s.archived||s.id===selected).map(function(s){return '<option value="'+esc(s.id)+'"'+(selected===s.id?' selected':'')+'>'+esc(s.name)+'</option>';}).join('');}
  function renderNotes(){
    var n=state.notes.find(function(x){return x.id===ui.noteId;});
    if(!n&&window.innerWidth>680){n=filteredNotes()[0]||null;ui.noteId=n?n.id:null;}
    var heading='<div class="page-heading"><div><div class="eyebrow">Личная тетрадь</div><h1>Заметки</h1><p>'+plural(state.notes.length,'запись','записи','записей')+' · для правил, примеров и собственных открытий.</p></div><div class="heading-actions">'+btn('<span class="desktop-label" aria-hidden="true">Новая заметка</span><span class="sr-only">Новая заметка</span>','new-note','primary','','plus')+'</div></div>';
    var side='<aside class="notes-sidebar" aria-label="Список заметок"><label class="notes-search">'+icon('search','sm')+'<input id="note-search" type="search" placeholder="Найти в заметках" value="'+esc(ui.noteQuery)+'" aria-label="Поиск в заметках"></label><div class="notes-filters">'+[['all','Все'],['pinned','Закреплённые'],['free','Личные']].map(function(x){return '<button class="filter-chip'+(ui.noteFilter===x[0]?' active':'')+'" data-action="note-filter" data-filter="'+x[0]+'" aria-pressed="'+(ui.noteFilter===x[0])+'">'+x[1]+'</button>';}).join('')+'</div><div id="note-list-items">'+noteListMarkup()+'</div></aside>';
    var editor=n?'<section class="editor" aria-label="Редактор заметки"><div class="editor-top"><div class="editor-links">'+ibtn('К списку заметок','note-back','list','class="mobile-back"')+'<label class="sr-only" for="note-subject">Предмет заметки</label><select class="editor-select" id="note-subject">'+subjectOptions(n.subjectId,true)+'</select></div><div class="editor-actions">'+ibtn(n.pinned?'Открепить заметку':'Закрепить заметку','pin-note','pin','data-id="'+esc(n.id)+'"',n.pinned)+ibtn('Создать задание из заметки','note-to-task','tasks','data-id="'+esc(n.id)+'"')+ibtn('Удалить заметку','delete-note','trash','data-id="'+esc(n.id)+'"')+'</div></div><div class="editor-content"><label class="sr-only" for="note-title">Название заметки</label><textarea id="note-title" class="note-title-input" rows="1" maxlength="180" placeholder="Название заметки">'+esc(n.title)+'</textarea><div class="editor-meta"><span>'+icon('calendar','sm')+' <label class="sr-only" for="note-date">Дата в календаре</label><input id="note-date" class="editor-date" type="date" value="'+esc(n.date||'')+'"></span><span>'+icon('lock','sm')+' Личная запись</span><label class="sr-only" for="note-tag">Тип записи</label><select id="note-tag" class="editor-select" style="padding-block:4px"><option value="lecture"'+(n.tag==='lecture'?' selected':'')+'>Конспект</option><option value="idea"'+(n.tag==='idea'?' selected':'')+'>Идея</option><option value="question"'+(n.tag==='question'?' selected':'')+'>Уточнить</option></select></div><div class="editor-toolbar"><button class="toolbar-button'+(!ui.preview?' active':'')+'" data-action="note-mode" data-mode="edit" aria-pressed="'+(!ui.preview)+'">Запись</button><button class="toolbar-button" data-action="note-mode" data-mode="preview" aria-pressed="'+ui.preview+'">Чтение</button><span class="toolbar-separator"></span><button class="toolbar-button" data-action="insert-markup" data-format="bold" aria-label="Выделить текст жирным"><b>B</b></button><button class="toolbar-button" data-action="insert-markup" data-format="heading" aria-label="Добавить заголовок">H₂</button><button class="toolbar-button" data-action="insert-markup" data-format="list" aria-label="Добавить пункт списка">'+icon('list','sm')+'</button><span class="toolbar-separator"></span><button class="toolbar-button" data-action="insert-markup" data-format="sharp" aria-label="Вставить диез">♯</button><button class="toolbar-button" data-action="insert-markup" data-format="flat" aria-label="Вставить бемоль">♭</button><button class="toolbar-button" data-action="insert-markup" data-format="natural" aria-label="Вставить бекар">♮</button><button class="toolbar-button" data-action="insert-markup" data-format="dim">°</button><button class="toolbar-button" data-action="insert-markup" data-format="half">ø</button></div><label class="sr-only" for="note-body">Текст заметки</label><textarea id="note-body" class="note-body-input" spellcheck="true" placeholder="Начни с мысли, правила или музыкального примера…"'+(ui.preview?' hidden':'')+'>'+esc(n.body)+'</textarea><article class="note-preview" id="note-preview"'+(!ui.preview?' hidden':'')+'>'+markdown(n.body)+'</article></div><div class="editor-footer"><span>'+icon('check','sm')+' <span id="save-status">'+(session?esc(cloudStatus):storageProblem?'Хранится только в этой вкладке':'Сохранено в браузере')+'</span></span><span id="word-count">'+plural(wordCount(n.body),'слово','слова','слов')+' · Ctrl + S</span></div></section>':'<section class="editor">'+empty('Выбери или создай заметку','Собери здесь свои музыкальные мысли.',btn('Новая заметка','new-note','primary','','plus'))+'</section>';
    return heading+'<div class="notes-layout'+(n?' has-selection':'')+'">'+side+editor+'</div>';
  }
  function renderCalendar(){
    var selected=localDate(ui.calendarDate),m=ui.calendarMode;
    var period=m==='month'?dateLabel(ui.calendarDate,{month:'long',year:'numeric'}):m==='day'?dateLabel(ui.calendarDate,{day:'numeric',month:'long'}):dateLabel(D.dateKey(D.startOfWeek(selected)),{day:'numeric',month:'short'})+' — '+dateLabel(D.dateKey(D.addDays(D.startOfWeek(selected),6)),{day:'numeric',month:'short'});
    var head='<div class="calendar-page"><div class="page-heading"><div><div class="eyebrow">Время для учёбы</div><h1>Календарь</h1><p>Занятия, сроки и заметки — в одном расписании.</p></div><div class="heading-actions">'+btn('<span class="desktop-label" aria-hidden="true">Добавить занятие</span><span class="sr-only">Добавить занятие</span>','new-event','primary','','plus')+'</div></div><div class="calendar-top"><div class="calendar-period"><h2>'+esc(period)+'</h2><div class="period-controls">'+btn('Раньше','calendar-prev','compact')+btn('Сегодня','calendar-today','compact')+btn('Позже','calendar-next','compact')+'</div></div><div class="segmented" role="group" aria-label="Вид календаря">'+[['day','День'],['week','Неделя'],['month','Месяц']].map(function(x){return '<button class="'+(m===x[0]?'active':'')+'" data-action="calendar-mode" data-mode="'+x[0]+'" aria-pressed="'+(m===x[0])+'">'+x[1]+'</button>';}).join('')+'</div></div>';
    var body='';
    if(m==='week'){
      var start=D.startOfWeek(selected);
      body='<div class="calendar-week">'+Array.from({length:7},function(_,i){var date=D.addDays(start,i),key=D.dateKey(date),events=D.eventsOn(state,key),tasks=state.tasks.filter(function(t){return t.due===key&&!t.done;}),notes=state.notes.filter(function(n){return n.date===key;});
        return '<section class="week-day'+(key===todayKey()?' is-today':'')+'"><button class="week-day-header" data-action="calendar-date" data-date="'+key+'" aria-label="Открыть '+esc(dateLabel(key,{weekday:'long',day:'numeric',month:'long'}))+'"><small>'+shortDays[i]+'</small><strong>'+date.getDate()+'</strong></button><div class="week-day-events">'+events.map(function(e){return eventButton(e,'week');}).join('')+tasks.map(function(t){return '<button class="week-task" data-action="edit-task" data-id="'+esc(t.id)+'">'+icon('tasks','sm')+' '+esc(t.title)+'</button>';}).join('')+(notes.length?'<button class="week-task" data-action="calendar-date" data-date="'+key+'">'+icon('note','sm')+' '+plural(notes.length,'запись','записи','записей')+'</button>':'')+(!events.length&&!tasks.length&&!notes.length?'<div class="week-empty">Свободно</div>':'')+'</div><button class="week-add" data-action="new-event" data-date="'+key+'" aria-label="Добавить занятие на '+esc(dateLabel(key))+'">'+icon('plus','sm')+'</button></section>';}).join('')+'</div>';
    }else if(m==='month'){
      var first=new Date(selected.getFullYear(),selected.getMonth(),1),gridStart=D.startOfWeek(first);
      body='<div class="calendar-month"><div class="month-head">'+shortDays.map(function(d){return '<span>'+d+'</span>';}).join('')+'</div><div class="month-grid">'+Array.from({length:42},function(_,i){var date=D.addDays(gridStart,i),key=D.dateKey(date),events=D.eventsOn(state,key),tasks=state.tasks.filter(function(t){return t.due===key&&!t.done;}),notes=state.notes.filter(function(n){return n.date===key;});return '<button class="month-cell'+(date.getMonth()!==selected.getMonth()?' outside':'')+(key===todayKey()?' is-today':'')+'" data-action="calendar-date" data-date="'+key+'" aria-label="'+esc(dateLabel(key,{day:'numeric',month:'long'})+', '+events.length+' занятий, '+tasks.length+' заданий, '+notes.length+' заметок')+'"><span class="month-number">'+date.getDate()+'</span>'+events.slice(0,2).map(function(e){return '<span class="month-chip" '+colorAttr(e.subjectId)+'>'+esc(e.title)+'</span>';}).join('')+(tasks.length?'<span class="month-more">'+tasks.length+' ДЗ</span>':'')+(notes.length?'<span class="month-more">'+notes.length+' зап.</span>':'')+'</button>';}).join('')+'</div></div>';
    }else{
      var dayEvents=D.eventsOn(state,ui.calendarDate),dayTasks=state.tasks.filter(function(t){return t.due===ui.calendarDate;}),dayNotes=state.notes.filter(function(n){return n.date===ui.calendarDate;});
      body='<div class="day-layout"><section class="surface padded day-schedule"><div class="section-heading"><h2>'+dateLabel(ui.calendarDate,{weekday:'long'})+'</h2><span class="meta">'+plural(dayEvents.length,'занятие','занятия','занятий')+'</span></div>'+(dayEvents.length?dayEvents.map(function(e){return eventButton(e);}).join(''):empty('Пока свободно','Добавь занятие или время для самостоятельной работы.',btn('Добавить событие','new-event','soft','data-date="'+ui.calendarDate+'"','plus'),true))+'</section><div><section class="surface"><div class="task-heading"><div class="section-heading"><h2>Задания к этому дню</h2>'+ibtn('Добавить задание на выбранный день','new-task','plus','data-date="'+ui.calendarDate+'"')+'</div></div><div class="task-list">'+taskRows(dayTasks)+'</div></section><section class="surface padded" style="margin-top:23px"><div class="section-heading"><h2>Заметки дня</h2>'+ibtn('Добавить заметку дня','new-note','plus','data-date="'+ui.calendarDate+'"')+'</div>'+(dayNotes.length?dayNotes.map(function(n){return '<button class="day-note" data-action="open-note" data-id="'+esc(n.id)+'">'+icon('note')+'<span><strong>'+esc(n.title||'Без названия')+'</strong><p>'+esc(subjectName(n.subjectId))+'</p></span></button>';}).join(''):empty('Чистый лист','Добавь мысль или конспект к этой дате.',null,true))+'</section></div></div>';
    }
    return head+body+'<div class="calendar-legend"><span>'+icon('calendar','sm')+'Цветные блоки — занятия</span><span>'+icon('tasks','sm')+'Пунктир — сроки ДЗ</span><span>'+icon('note','sm')+'Заметки связаны с датой</span></div></div>';
  }
  let formChanged=false;
  function allowDiscard(){
    return !formChanged||confirm('В форме есть несохранённые изменения. Закрыть её?');
  }
  modalBody.addEventListener('input',e=>{if(e.target.closest('form'))formChanged=true;});
  modalBody.addEventListener('change',e=>{if(e.target.closest('form'))formChanged=true;});
  function openModal(title,html,context){
    flush();
    formChanged=false;
    modal.dataset.size=context?.size||(html.includes('<form')?'standard':'compact');
    modalBody.scrollTop=0;
    if(!modal.open)modalReturnFocus=document.activeElement;
    document.getElementById('modal-title').textContent=title;modalBody.innerHTML=html;modalContext=context||null;
    if(!modal.open)modal.showModal();
    const focus=modalBody.querySelector('[autofocus]')||modal.querySelector('.modal-header button');
    focus.focus({preventScroll:true});
  }
  function closeModal(){if(modal.open)modal.close();modalContext=null;formChanged=false;}
  modal.addEventListener('close',function(){if(modalReturnFocus&&modalReturnFocus.isConnected)modalReturnFocus.focus();});
  modal.addEventListener('cancel',e=>{e.preventDefault();if(allowDiscard())closeModal();});
  modal.addEventListener('click',function(e){if(e.target===modal){var r=modal.getBoundingClientRect();if(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom){if(allowDiscard())closeModal();}}});
  function field(label,inner,hint){return '<label class="field"><span class="field-label">'+label+'</span>'+inner+(hint?'<span class="field-hint">'+hint+'</span>':'')+'</label>';}
  function input(name,value,placeholder,required,type){return '<input name="'+name+'" type="'+(type||'text')+'" value="'+esc(value??'')+'"'+(placeholder?' placeholder="'+esc(placeholder)+'"':'')+(required?' required':'')+(!type||type==='text'?' maxlength="2000"':'')+(type==='date'?' min="1900-01-01" max="2199-12-31"':'')+'>';}
  function selectSubject(name,selected,free){return '<select name="'+name+'"'+(!free?' required':'')+'>'+subjectOptions(selected,free)+'</select>';}
  function formFooter(label,deleteAction,id){return '<div id="form-error" class="form-error" role="alert" hidden></div><div class="modal-footer">'+(deleteAction?btn('Удалить',deleteAction,'quiet danger delete-action','data-id="'+esc(id)+'"'):'')+btn('Отмена','close-modal')+'<button type="submit" class="button primary">'+label+'</button></div>';}
  function contextSubject(value){return value||((ui.view==='subject'&&subject(ui.subjectId))?ui.subjectId:null);}
  function showCreate(){
    var options=[['note','note','Заметка','Конспект или свободная мысль'],['task','tasks','Домашнее задание','Предмет, срок и результат'],['grade','grade','Оценка','Добавить результат работы'],['event','calendar','Занятие','Расписание или разовое событие'],['subject','book','Предмет','Новая дисциплина в кабинете']];
    openModal('Что добавим?','<div class="create-options">'+options.map(function(x){return '<button class="create-option" data-action="new-'+x[0]+'"><span class="create-option-icon">'+icon(x[1])+'</span><span><b>'+x[2]+'</b><small>'+x[3]+'</small></span></button>';}).join('')+'</div>');
  }
  function newNote(subjectId,date){
    closeModal();flush();var n={id:uid('note'),subjectId:contextSubject(subjectId),title:'Новая заметка',body:'',pinned:false,tag:'lecture',date:date||todayKey(),createdAt:new Date().toISOString(),updatedAt:new Date().toISOString()};
    state.notes.unshift(n);persist();ui.view='notes';ui.noteId=n.id;ui.preview=false;ui.noteFilter='all';ui.noteQuery='';ui.noteSubject='all';render();window.scrollTo(0,0);var el=document.getElementById('note-title');if(el){el.focus();el.select();}toast('Новая заметка готова к записи');
  }
  function showSubjectForm(id){
    var s=subject(id)||{name:'',teacher:'',room:'',color:palette[state.subjects.length%palette.length]};
    openModal(id?'Настройки предмета':'Новый предмет','<form id="subject-form"><p class="modal-lead">Начни с названия. Остальное можно заполнить позже.</p>'+field('Название предмета',input('name',s.name,'Например, гармония',true))+field('Преподаватель',input('teacher',s.teacher,'Необязательно'))+field('Аудитория или место',input('room',s.room,'Например, ауд. 204'))+field('Порядок',input('order',s.order??state.subjects.length,'',false,'number'))+field('Начало курса',input('startDate',s.startDate,'',false,'date'))+field('Конец курса',input('endDate',s.endDate,'',false,'date'))+'<label><input type="checkbox" name="archived" '+(s.archived?'checked':'')+'> В архиве</label><div class="field"><span class="field-label">Цвет предмета</span><div class="color-options">'+palette.map(function(c,i){return '<label class="color-option" style="--swatch:'+c+'"><input type="radio" name="color" value="'+c+'"'+(s.color===c?' checked':'')+' required aria-label="Цвет '+(i+1)+'"><span></span></label>';}).join('')+'</div></div>'+formFooter(id?'Сохранить':'Создать предмет')+'</form>',{type:'subject',id:id||null});
  }
  function showTaskForm(id,subjectId,date,preset){
    var t=state.tasks.find(function(x){return x.id===id;})||{title:preset&&preset.title||'',subjectId:contextSubject(subjectId),due:date||D.dateKey(D.addDays(new Date(),1)),details:preset&&preset.details||''};
    openModal(id?'Домашнее задание':'Новое задание','<form id="task-form">'+field('Что нужно сделать',input('title',t.title,'Например, разобрать упражнения 12–13',true))+field('Предмет',selectSubject('subjectId',t.subjectId,true))+field('Срок выполнения',input('due',t.due,'',true,'date'))+field('Подробности','<textarea name="details" rows="4" placeholder="Условия, номера упражнений, полезная мысль…">'+esc(t.details)+'</textarea>')+formFooter(id?'Сохранить':'Добавить задание',id?'delete-task':null,id)+'</form>',{type:'task',id:id||null,noteId:preset?.noteId||t.noteId||null});
  }
  function showGradeForm(id,subjectId){
    if(!state.subjects.length){toast('Сначала добавь предмет');showSubjectForm();return;}
    var g=state.grades.find(function(x){return x.id===id;})||{subjectId:contextSubject(subjectId)||state.subjects[0].id,title:'',date:todayKey(),letter:'A-'};
    const old=id&&g.percent==null;
    openModal(id?'Изменить оценку':'Новая оценка','<form id="grade-form">'+field('Предмет',selectSubject('subjectId',g.subjectId,false))+field('Работа',input('title',g.title,'Название работы',true))+field('Процент','<input type="number" name="percent" min="0" max="100" step="any" value="'+esc(g.percent??'')+'" '+(old?'':'required')+'>')+'<p id="grade-preview">'+(old?result(null,g.letter):g.percent!=null?result(g.percent):'Введите результат от 0 до 100%')+'</p>'+field('Дата',input('date',g.date,'',true,'date'))+field('Комментарий',input('comment',g.comment))+formFooter('Сохранить',id?'delete-grade':null,id)+'</form>',{id:id||null});
  }
  function showEventForm(id,date,subjectId,recurring){
    var existing=recurring?state.schedule.find(function(x){return x.id===id;}):state.events.find(function(x){return x.id===id;});
    var e=existing||{subjectId:contextSubject(subjectId)||'',date:date||ui.calendarDate||todayKey(),title:'',start:'10:00',end:'11:30',room:''};
    var initialDate=date||e.date||ui.calendarDate||todayKey();
    var isRecurring=existing?!!recurring:true;
    openModal(id?'Изменить занятие':'Добавить занятие','<form id="event-form">'+field('Предмет',selectSubject('subjectId',e.subjectId,true))+field('Название события',input('title',e.title||'','Можно оставить пустым для занятия по предмету'))+field('Дата',input('date',initialDate,'',true,'date'))+'<div class="field-row">'+field('Начало',input('start',e.start,'',true,'time'))+field('Окончание',input('end',e.end,'',true,'time'))+'</div>'+field('Место',input('room',e.room,'Аудитория, онлайн или дома'))+field('Комментарий к разовому событию',input('comment',e.comment))+field('Начало регулярного расписания',input('startDate',e.startDate,'',false,'date'))+field('Конец регулярного расписания',input('endDate',e.endDate,'',false,'date'))+'<label class="checkbox-field"><input name="recurring" type="checkbox"'+(isRecurring?' checked':'')+'><span>Повторять каждую неделю в этот день<span class="field-hint">Для повторяющегося занятия выбери предмет. Правка изменяет всё еженедельное расписание этого занятия.</span></span></label>'+formFooter(id?'Сохранить':'Добавить в календарь',id?'delete-event':null,id)+'</form>',{type:'event',id:id||null,wasRecurring:!!recurring});
  }
  function showEvent(id,date){
    var e=D.eventsOn(state,date).find(function(x){return x.id===id;});if(!e)return;
    var notes=state.notes.filter(function(n){return n.date===date&&n.subjectId===e.subjectId;});
    openModal(e.title,'<p>'+esc(e.comment)+'</p><div>'+subjectPill(e.subjectId)+'</div><div class="detail-grid"><div class="detail-item"><small>Дата</small><b>'+esc(dateLabel(date,{weekday:'short',day:'numeric',month:'long'}))+'</b></div><div class="detail-item"><small>Время</small><b>'+e.start+' — '+e.end+'</b></div><div class="detail-item"><small>Место</small><b>'+esc(e.room||'Не указано')+'</b></div><div class="detail-item"><small>Повторение</small><b>'+(e.recurring?'Каждую неделю':'Разовое событие')+'</b></div></div><div class="section-heading"><h3>Конспекты занятия</h3></div>'+(notes.length?noteRows(notes):'<p class="modal-lead">Добавь запись — она появится в предмете, заметках и календаре.</p>')+'<div class="button-row">'+btn('Создать конспект','new-note','primary','data-subject="'+esc(e.subjectId||'')+'" data-date="'+date+'"','note')+btn('Добавить ДЗ','new-task','','data-subject="'+esc(e.subjectId||'')+'" data-date="'+D.dateKey(D.addDays(localDate(date),7))+'"','tasks')+'</div><div class="modal-footer">'+btn('Изменить занятие','edit-event','quiet','data-id="'+esc(id)+'" data-date="'+date+'" data-recurring="'+e.recurring+'"','edit')+'</div>');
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
      '</section><section class="settings-group"><h3>Учебные настройки</h3>'+
      profileRow('grade','Шкала оценок','Проценты, буквы и GPA','grade-scale')+
      profileRow('calendar','Период журнала','Настройка диапазона дат','journal-range')+'</section>'+
      (session?'<section class="settings-group settings-exit">'+profileRow('logout','Выйти из аккаунта','Завершить сессию Google','logout')+'</section>':''),
      {size:'wide'});
    const user=session?.user;
    const google=user?.providerData?.find(item=>item.providerId==='google.com');
    document.getElementById('settings-name').textContent=user?.displayName||google?.displayName||(session?'Личный аккаунт':'Локальный кабинет');
    document.getElementById('settings-email').textContent=session?['Вход через Google',user.email||google?.email].filter(Boolean).join(' · '):'Записи доступны на этом устройстве';
    paintAvatar(modalBody.querySelector('.settings-avatar'),user);
    refreshProfileStatus();
  }
  function allowSessionChange(message){
    flush();
    return !database?.dirty||confirm(message+' Есть несинхронизированные изменения. Сначала скачайте резервную копию или явно продолжите.');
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
  function showConfirm(title,description,action,id,extra){openModal(title,'<p class="modal-lead">'+esc(description)+'</p><div class="modal-footer">'+btn('Отмена','close-modal')+btn('Подтвердить',action,'danger','data-id="'+esc(id||'')+'" '+(extra||''))+'</div>');}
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
      state.notes.filter(function(n){return (n.title+' '+n.body).toLocaleLowerCase('ru').includes(q);}).forEach(function(n){rows.push({action:'open-note',id:n.id,title:n.title||'Без названия',sub:'Заметка · '+subjectName(n.subjectId),icon:'note'});});
      state.tasks.filter(function(t){return (t.title+' '+t.details).toLocaleLowerCase('ru').includes(q);}).forEach(function(t){rows.push({action:'edit-task',id:t.id,title:t.title,sub:'Задание · '+subjectName(t.subjectId),icon:'tasks'});});
    }
    var el=document.getElementById('search-results');if(el)el.innerHTML=rows.length?rows.slice(0,25).map(function(r){return '<button class="search-result" data-action="'+r.action+'" data-id="'+esc(r.id)+'">'+icon(r.icon)+'<span><strong>'+esc(r.title)+'</strong><small>'+esc(r.sub)+'</small></span></button>';}).join(''):empty(q?'Ничего не найдено':'Что будем искать?',q?'Попробуй другое слово или часть названия.':'Поиск работает по предметам, заметкам и заданиям.',null,true);
  }
  function formError(message){var el=document.getElementById('form-error');if(el){el.hidden=false;el.textContent=message;}return false;}
  async function onSubmit(event){
    var form=event.target;if(!form.matches('form'))return;event.preventDefault();
    var fd=new FormData(form),ctx=modalContext||{},obj;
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
      persist();closeModal();render();return;
    }
    if(form.id==='subject-form'){
      if(!v('name'))return formError('Введи название предмета.');
      if(state.subjects.some(function(s){return s.id!==ctx.id&&s.name.toLocaleLowerCase('ru')===v('name').toLocaleLowerCase('ru');}))return formError('Предмет с таким названием уже есть.');
      obj=subject(ctx.id);var isNew=!obj;if(isNew)obj={id:uid('subject')};
      const order=Number(v('order'));if(!Number.isInteger(order)||order<0||order>1000000||v('startDate')&&v('endDate')&&v('startDate')>v('endDate'))return formError('Проверь порядок и даты курса.');
      Object.assign(obj,{order,archived:fd.has('archived'),startDate:v('startDate')||null,endDate:v('endDate')||null});
      obj.name=v('name');obj.short=obj.name[0].toUpperCase();obj.teacher=v('teacher');obj.room=v('room');obj.color=palette.includes(v('color'))?v('color'):palette[0];
      if(isNew)state.subjects.push(obj);persist();closeModal();openSubject(obj.id);toast(isNew?'Предмет добавлен':'Предмет обновлён');return;
    }
    if(form.id==='task-form'){
      if(!v('title')||!validDate(v('due')))return formError('Укажи задание и корректную дату.');
      obj=state.tasks.find(function(t){return t.id===ctx.id;});var newTask=!obj;if(newTask)obj={id:uid('task'),done:false};
      obj.title=v('title');obj.subjectId=v('subjectId')||null;obj.noteId=ctx.noteId??null;obj.details=v('details');obj.due=v('due');
      if(newTask)state.tasks.unshift(obj);persist();closeModal();render();toast(newTask?'Задание добавлено':'Задание обновлено');return;
    }
    if(form.id==='grade-form'){
      if(!subject(v('subjectId'))||(v('percent')!==''&&!validPercent(Number(v('percent'))))||!v('title')||!validDate(v('date')))return formError('Проверь предмет, оценку, название и дату.');
      obj=state.grades.find(function(g){return g.id===ctx.id;});var newGrade=!obj;if(newGrade)obj={id:uid('grade')};
      obj.subjectId=v('subjectId');obj.percent=v('percent')===''?null:Number(v('percent'));obj.letter=category(obj.percent)?.letter??obj.letter;obj.comment=v('comment');obj.title=v('title');obj.date=v('date');if(newGrade)state.grades.push(obj);
      persist();closeModal();openSubject(obj.subjectId,'grades');toast('Оценка сохранена. Средний балл обновлён.');return;
    }
    if(form.id==='event-form'){
      var date=v('date'),start=v('start'),end=v('end'),repeat=fd.has('recurring'),sid=v('subjectId')||null;
      if(!validDate(date)||!validTime(start)||!validTime(end)||end<=start)return formError('Время окончания должно быть позже начала. Проверь дату.');
      if(repeat&&((v('startDate')&&date<v('startDate'))||(v('endDate')&&date>v('endDate'))))return formError('Дата занятия должна попадать в границы расписания.');
      if(repeat&&!subject(sid))return formError('Для еженедельного занятия выбери предмет. Для свободного события отключи повторение.');
      if(!sid&&!v('title'))return formError('Введи название события или выбери предмет.');
      var collisions=D.eventsOn(state,date).filter(function(e){return e.id!==ctx.id&&start<e.end&&end>e.start;});
      if(collisions.length&&!form.dataset.overlapAccepted){form.dataset.overlapAccepted='true';return formError('Пересечение с «'+collisions[0].title+'». Если это намеренно, нажми «Сохранить» или «Добавить» ещё раз.');}
      if(ctx.id){state.schedule=state.schedule.filter(function(e){return e.id!==ctx.id;});state.events=state.events.filter(function(e){return e.id!==ctx.id;});}
      var id=ctx.id||uid('event'),room=v('room')||(subject(sid)?subject(sid).room:'');
      if(repeat)state.schedule.push({id:id,subjectId:sid,weekday:((localDate(date).getDay()+6)%7)+1,startDate:v('startDate')||null,endDate:v('endDate')||null,start:start,end:end,room:room});
      else state.events.push({id:id,subjectId:sid,title:v('title')||subjectName(sid),date:date,start:start,end:end,room:room,comment:v('comment'),kind:sid?'lesson':'event'});
      persist();closeModal();ui.view='calendar';ui.calendarDate=date;ui.calendarMode='day';render();toast(repeat?'Еженедельное занятие сохранено':'Событие добавлено в календарь');return;
    }
  }
  function updateNoteField(target){
    var n=state.notes.find(function(x){return x.id===ui.noteId;});if(!n)return;
    if(target.id==='note-title'){n.title=target.value;target.style.height='auto';target.style.height=target.scrollHeight+'px';}
    else if(target.id==='note-body')n.body=target.value;
    else if(target.id==='note-subject')n.subjectId=target.value||null;
    else if(target.id==='note-date')n.date=validDate(target.value)?target.value:null;
    else if(target.id==='note-tag')n.tag=target.value;
    else return;
    n.updatedAt=new Date().toISOString();writeDraft(n);queueSave();
    var wc=document.getElementById('word-count');if(wc)wc.textContent=plural(wordCount(n.body),'слово','слова','слов')+' · Ctrl + S';
    var items=document.getElementById('note-list-items');if(items)items.innerHTML=noteListMarkup();
  }
  function insertMarkup(format){
    if(ui.preview){ui.preview=false;render();}
    var el=document.getElementById('note-body');if(!el)return;
    var from=el.selectionStart,to=el.selectionEnd,text=el.value.slice(from,to),replacement='',offset=0;
    if(format==='bold'){replacement='**'+(text||'текст')+'**';offset=2;}
    else if(format==='heading'){replacement=(from>0&&el.value[from-1]!=='\n'?'\n':'')+'## '+(text||'Заголовок');offset=3;}
    else if(format==='list'){replacement=(from>0&&el.value[from-1]!=='\n'?'\n':'')+'- '+(text||'Пункт');offset=2;}
    else replacement={sharp:'♯',flat:'♭',natural:'♮',dim:'°',half:'ø'}[format]||'';
    el.setRangeText(replacement,from,to,'end');el.focus();if(!text&&offset)el.setSelectionRange(from+offset,from+replacement.length-(format==='bold'?2:0));
    updateNoteField(el);
  }
  async function handleClick(event){
    var b=event.target.closest('button[data-action]');if(!b)return;
    var a=b.dataset.action,id=b.dataset.id,sid=b.dataset.subject,date=b.dataset.date;
    if(a==='close-modal'){if(allowDiscard())closeModal();return;}
    if(a==='navigate'){closeModal();navigate(b.dataset.view);return;}
    if(a==='open-subject'){closeModal();openSubject(id);return;}
    if(a==='open-note'){closeModal();openNote(id);return;}
    if(a==='open-note-list'){flush();ui.noteId=id;ui.preview=true;render();return;}
    if(a==='subject-tab'){flush();ui.subjectTab=b.dataset.tab;render();return;}
    if(a==='create'){showCreate();return;}
    if(a==='new-subject'){showSubjectForm();return;}
    if(a==='edit-subject'){showSubjectForm(id);return;}
    if(a==='new-note'){newNote(sid,date);return;}
    if(a==='new-task'){showTaskForm(null,sid,date);return;}
    if(a==='edit-task'){showTaskForm(id);return;}
    if(a==='new-grade'){showGradeForm(null,sid);return;}
    if(a==='edit-grade'){showGradeForm(id);return;}
    if(a==='new-event'){showEventForm(null,date||ui.calendarDate,sid,false);return;}
    if(a==='edit-event'){showEventForm(id,date,null,b.dataset.recurring==='true');return;}
    if(a==='open-event'){showEvent(id,date);return;}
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
      if(!allowSessionChange('Выйти из аккаунта?'))return;
      try{await session.logout();}catch{toast('Не удалось выйти. Попробуйте ещё раз.');}
      return;
    }
    if(a==='clear-cache'){
      flush();
      if(database?.dirty){toast('Есть несинхронизированные изменения. Дождитесь сохранения или скачайте копию.');return;}
      if(!confirm('Удалить облачный кэш и черновик на этом устройстве? Записи в облаке и локальный кабинет сохранятся.'))return;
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
    if(a==='note-back'){flush();ui.noteId=null;render();return;}
    if(a==='note-mode'){flush();ui.preview=b.dataset.mode==='preview';render();if(!ui.preview)document.getElementById('note-body').focus();return;}
    if(a==='insert-markup'){insertMarkup(b.dataset.format);return;}
    if(a==='pin-note'){var n=state.notes.find(function(x){return x.id===id;});if(n){n.pinned=!n.pinned;persist();render();toast(n.pinned?'Заметка закреплена':'Заметка откреплена');}return;}
    if(a==='note-to-task'){var n=state.notes.find(function(x){return x.id===id;});if(n)showTaskForm(null,n.subjectId,null,{noteId:n.id,title:n.title,details:'Из заметки «'+n.title+'»:\n\n'+n.body.slice(0,1000)});return;}
    if(a.startsWith('delete-')&&!allowDiscard())return;
    if(a==='delete-note'){showConfirm('Удалить заметку?','Запись будет удалена из заметок, предмета и календаря.','confirm-delete-note',id);return;}
    if(a==='confirm-delete-note'){flush();state.notes=state.notes.filter(function(n){return n.id!==id;});state.tasks.forEach(t=>{if(t.noteId===id)t.noteId=null;});ui.noteId=null;persist();closeModal();render();toast('Заметка удалена');return;}
    if(a==='delete-task'){showConfirm('Удалить задание?','Задание исчезнет из предмета и календаря.','confirm-delete-task',id);return;}
    if(a==='confirm-delete-task'){state.tasks=state.tasks.filter(function(t){return t.id!==id;});persist();closeModal();render();toast('Задание удалено');return;}
    if(a==='delete-grade'){showConfirm('Удалить оценку?','Средний балл будет пересчитан по оставшимся работам.','confirm-delete-grade',id);return;}
    if(a==='confirm-delete-grade'){state.grades=state.grades.filter(function(g){return g.id!==id;});persist();closeModal();render();toast('Оценка удалена. Средний балл обновлён.');return;}
    if(a==='delete-event'){var recurring=state.schedule.some(function(e){return e.id===id;});showConfirm(recurring?'Удалить еженедельное занятие?':'Удалить событие?',recurring?'Это удалит занятие из всех недель расписания. Связанные заметки останутся.':'Событие будет удалено. Заметки этой даты останутся.','confirm-delete-event',id);return;}
    if(a==='confirm-delete-event'){state.schedule=state.schedule.filter(function(e){return e.id!==id;});state.events=state.events.filter(function(e){return e.id!==id;});persist();closeModal();render();toast('Расписание обновлено');return;}
    if(a==='calendar-week'){ui.calendarMode='week';navigate('calendar');return;}
    if(a==='calendar-mode'){ui.calendarMode=b.dataset.mode;render();return;}
    if(a==='calendar-date'){ui.calendarDate=date;ui.calendarMode='day';render();window.scrollTo(0,0);return;}
    if(a==='calendar-today'){ui.calendarDate=todayKey();render();return;}
    if(a==='calendar-prev'||a==='calendar-next'){var amount=a==='calendar-next'?1:-1,d=localDate(ui.calendarDate);if(ui.calendarMode==='month')d=new Date(d.getFullYear(),d.getMonth()+amount,1);else d=D.addDays(d,amount*(ui.calendarMode==='week'?7:1));ui.calendarDate=D.dateKey(d);render();return;}
  }
  document.addEventListener('click',handleClick);
  document.addEventListener('submit',onSubmit);
  document.addEventListener('input',function(e){
    if(e.target.name==='percent'&&e.target.closest('#grade-form'))document.getElementById('grade-preview').textContent=result(e.target.value===''?null:e.target.valueAsNumber);
    if(['note-title','note-body'].includes(e.target.id))updateNoteField(e.target);
    else if(e.target.id==='note-search'){ui.noteQuery=e.target.value;document.getElementById('note-list-items').innerHTML=noteListMarkup();}
    else if(e.target.id==='global-search')updateSearch(e.target.value);
    var form=e.target.closest('#event-form');if(form)delete form.dataset.overlapAccepted;
  });
  document.addEventListener('change',function(e){
    if(e.target.dataset.taskCheck){var t=state.tasks.find(function(x){return x.id===e.target.dataset.taskCheck;});if(t){t.done=e.target.checked;persist();render();toast(t.done?'Задание выполнено. Хорошая работа!':'Задание возвращено в работу');}}
    if(['note-subject','note-date','note-tag'].includes(e.target.id))updateNoteField(e.target);
  });
  document.getElementById('import-input').addEventListener('change',async function(e){
    var file=e.target.files[0];e.target.value='';if(!file)return;
    try{if(file.size>10*1024*1024)throw new Error('Выбери JSON-файл меньше 10 МБ.');var parsed=JSON.parse(await file.text());previewImport(parsed);}
    catch(err){toast(err.message||'Не удалось прочитать резервную копию.');}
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
  window.addEventListener('beforeunload',e=>{flush();if(session&&database?.dirty){e.preventDefault();e.returnValue='';}});
  document.addEventListener('visibilitychange',function(){if(document.hidden)flush();});
  async function startCabinet(){
  if(session){
    const updateStatus=text=>{cloudStatus=text;refreshProfileStatus();
      if(draftKey&&text==='Сохранено в облаке'&&!saveTimer&&database&&!database.dirty){try{const raw=localStorage.getItem(draftKey);if(raw){const draft=JSON.parse(raw);const n=state.notes.find(n=>n.id===draft.id);if(n&&comparable(n)===comparable(draft))localStorage.removeItem(draftKey);}}catch{}}
      document.querySelector('.local-note div').textContent=text;document.querySelector('.demo-tag').textContent=text;const el=document.querySelector('#save-status');if(el)el.textContent=text;};
    try{database=await connect(session,state,()=>{if(!ready)return;
      if(ui.view!=='notes'||ui.preview||!ui.noteId){render();return;}
      const n=state.notes.find(row=>row.id===ui.noteId);if(!n){ui.noteId=null;render();return;}
      for(const [id,key] of [['note-title','title'],['note-body','body'],['note-date','date'],['note-tag','tag'],['note-subject','subjectId']]){
        const el=document.getElementById(id),value=n[key]??'';
        if(!el||el.value===value)continue;
        const start=el.selectionStart,end=el.selectionEnd;el.value=value;
        if(start!=null&&el===document.activeElement)el.setSelectionRange(start,end);
      }
      const list=document.getElementById('note-list-items');if(list)list.innerHTML=noteListMarkup();
      renderNav();},updateStatus);}
    catch{
      document.querySelector('#entry-status').textContent='Не удалось открыть данные кабинета. Проверьте подключение и попробуйте снова.';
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
    document.querySelector('.profile-text b').textContent=session.user.displayName||'Мой профиль';
    document.querySelectorAll('.profile .avatar,.top-avatar').forEach(target=>paintAvatar(target,session.user));
  }
  if(session)restoreDraft();
  ready=true;document.body.classList.remove('locked');document.querySelector('#entry').hidden=true;
  render();
  }
  await startCabinet();
