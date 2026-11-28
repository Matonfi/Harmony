
import {gradeScale,monthRange} from './grading.js';



  function localDate(value) {
    if (value instanceof Date) return new Date(value.getTime());
    if (typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value)) {
      var parts = value.split('-').map(Number);
      var date = new Date(parts[0], parts[1] - 1, parts[2]);
      if (date.getFullYear() !== parts[0] || date.getMonth() !== parts[1] - 1 || date.getDate() !== parts[2]) return new Date(NaN);
      return date;
    }
    return new Date(NaN);
  }

  function dateKey(value) {
    var date = localDate(value);
    if (Number.isNaN(date.getTime())) return '';
    return date.getFullYear() + '-' + String(date.getMonth() + 1).padStart(2, '0') + '-' + String(date.getDate()).padStart(2, '0');
  }

  function addDays(value, amount) {
    var date = localDate(value);
    date.setDate(date.getDate() + Number(amount));
    return date;
  }

  function startOfWeek(value) {
    var date = localDate(value);
    date.setHours(0, 0, 0, 0);
    date.setDate(date.getDate() - ((date.getDay() + 6) % 7));
    return date;
  }

export const dayLabels={study:'Учебный день',rest:'Выходной',holiday:'Праздник',sick:'Болел',absent:'Неявка'};
export const attendanceLabels={unmarked:'Не отмечено',present:'Присутствовал',sick:'Болел',absent:'Неявка'};
export function formatRoom(value){
  const text=String(value??'').trim();
  const match=/^(?:(?:кабинет|каб\.?|аудитория|ауд\.?)\s*)?(\d+[а-яёa-z]?)$/iu.exec(text);
  return match?'каб. '+match[1]:text;
}
export function rulePeriod(start,end){
  const fmt=date=>localDate(date).toLocaleDateString('ru-RU',{day:'numeric',month:'long',...(start&&end&&start.slice(0,4)!==end.slice(0,4)?{year:'numeric'}:{})});
  if(!start)return end?'До '+fmt(end):'';
  if(!end)return 'С '+fmt(start);
  if(start===end)return fmt(start);
  return start.slice(0,7)===end.slice(0,7)?Number(start.slice(-2))+'–'+fmt(end):fmt(start)+' – '+fmt(end);
}
export const occurrenceId=(rule,date)=>rule+'_'+date;
export const weekdayFor=date=>(localDate(date).getDay()+6)%7+1;
export const shiftDate=(date,days)=>dateKey(addDays(date,days));
export const dayOverride=(state,date)=>state.dayOverrides?.find(row=>row.date===date);
const fits=(row,date)=>(!row?.startDate||row.startDate<=date)&&(!row?.endDate||date<=row.endDate);

function eventsOn(state,date,{includeCancelled=false}={}){
  if(!dateKey(date))return [];
  const subjects=new Map(state.subjects.map(row=>[row.id,row]));
  const overrides=new Map((state.lessonOverrides||[]).map(row=>[row.id,row]));
  const result=[];
  function add(rule,originalDate,recurring){
    const occurrence=occurrenceId(rule.id,originalDate);
    const override=overrides.get(occurrence);
    const destination=override?.newDate||originalDate;
    if(destination!==date)return;
    const subject=subjects.get(rule.subjectId);
    const day=dayOverride(state,date)?.status;
    const cancelled=override?.status==='cancelled'||!override&&recurring&&['rest','holiday'].includes(day);
    if(cancelled&&!includeCancelled)return;
    const defaultAttendance=['sick','absent'].includes(day)?day:'unmarked';
    result.push({
      id:rule.id, occurrence, originalDate, date, subjectId:rule.subjectId,
      title:recurring||rule.kind==='lesson'&&rule.title==='Дополнительное занятие'?subject?.name||'Занятие':rule.title,
      teacher:subject?.teacher||'', room:override?.room??(rule.room||subject?.room||''),
      start:override?.newStart||rule.start,end:override?.newEnd||rule.end,
      kind:recurring?'lesson':rule.kind, recurring, cancelled,
      status:cancelled?'cancelled':destination!==originalDate||override?.newStart&&override.newStart!==rule.start?'moved':'scheduled',
      cancelReason:cancelled?(override?.status==='cancelled'?'Индивидуальная отмена':dayLabels[day]):'',
      attendance:override?.attendance||defaultAttendance,
      comment:override?.comment||rule.comment||''
    });
  }
  for(const rule of state.schedule){
    const subject=subjects.get(rule.subjectId);
    const dates=new Set([date]);
    for(const override of overrides.values())if(override.scheduleId===rule.id&&override.newDate===date)dates.add(override.originalDate);
    for(const originalDate of dates){
      if(weekdayFor(originalDate)!==rule.weekday||!fits(rule,originalDate)||!fits(subject,originalDate))continue;
      if(subject?.archived&&originalDate>=dateKey(new Date()))continue;
      add(rule,originalDate,true);
    }
  }
  for(const row of state.events){
    if(row.date===date||overrides.get(occurrenceId(row.id,row.date))?.newDate===date)add(row,row.date,false);
  }
  return result.sort((a,b)=>a.start.localeCompare(b.start)||a.end.localeCompare(b.end)||a.occurrence.localeCompare(b.occurrence));
}

export function schedulePeriod(mode,today,{month,months,start,end,semester}){
  const current=monthRange(today.slice(0,7),1);
  if(mode==='current')return {startDate:today,endDate:current.endDate};
  if(mode==='next')return {startDate:today,endDate:monthRange(today.slice(0,7),2).endDate};
  if(mode==='months'&&Number.isInteger(months)&&months>=1&&months<=120)return {startDate:today,endDate:monthRange(today.slice(0,7),months).endDate};
  if(mode==='month'&&month)return monthRange(month,1);
  if(mode==='semester')return semester||null;
  if(mode==='until'&&end)return {startDate:today,endDate:end};
  if(mode==='range'&&start&&end)return {startDate:start,endDate:end};
  if(mode==='open')return {startDate:today,endDate:null};
  return null;
}
export function overlaps(a,b){
  return a.weekday===b.weekday&&a.start<b.end&&b.start<a.end&&
    (!a.endDate||!b.startDate||b.startDate<=a.endDate)&&(!b.endDate||!a.startDate||a.startDate<=b.endDate);
}
export function planRuleChange(state,current,replacement,from,newId){
  if(!current||!from||current.startDate&&current.startDate>=from){
    return {schedule:[...state.schedule.filter(row=>row.id!==current?.id),replacement],lessonOverrides:state.lessonOverrides};
  }
  const previous={...current,endDate:shiftDate(from,-1)};
  const next={...replacement,id:newId,startDate:replacement.startDate>from?replacement.startDate:from};
  if(next.endDate&&next.endDate<next.startDate)throw Error('Конец периода раньше начала.');
  const lessonOverrides=state.lessonOverrides.map(row=>{
    if(row.scheduleId!==current.id||row.originalDate<from)return row;
    if(!fits(next,row.originalDate)||weekdayFor(row.originalDate)!==next.weekday){
      throw Error('У будущих занятий есть индивидуальные отметки. Сначала обработайте их в календаре.');
    }
    return {...row,id:occurrenceId(next.id,row.originalDate),scheduleId:next.id};
  });
  return {schedule:[...state.schedule.filter(row=>row.id!==current.id),previous,next],lessonOverrides};
}

export function attendanceTotals(events,today){
  const totals={planned:0,held:0,present:0,sick:0,absent:0,unmarked:0};
  for(const row of events){
    if(row.cancelled||row.kind!=='lesson')continue;
    totals.planned++;
    if(row.date>today)continue;
    if(row.attendance!=='unmarked'){totals.held++;totals[row.attendance]++;}
    else totals.unmarked++;
  }
  return totals;
}

  function createInitialData() {
    var today = new Date();
    today.setHours(0, 0, 0, 0);
    var key = function (offset) { return dateKey(addDays(today, offset)); };
    var stamp = function (offset, hour) {
      var date = addDays(today, offset);
      date.setHours(hour || 12, 20, 0, 0);
      return date.toISOString();
    };
    var day = function (offset) { return ((today.getDay() + 6 + offset) % 7) + 1; };

    return {
      version: 1,
      subjects: [
        { id: 'harmony', name: 'Гармония', short: 'Г', color: '#7464d2', teacher: '', room: 'Ауд. 204' },
        { id: 'solfege', name: 'Сольфеджио', short: 'С', color: '#dc9964', teacher: '', room: 'Ауд. 108' },
        { id: 'polyphony', name: 'Полифония', short: 'П', color: '#558e85', teacher: '', room: 'Ауд. 305' },
        { id: 'analysis', name: 'Анализ музыкальных форм', short: 'А', color: '#6588bd', teacher: '', room: 'Ауд. 204' },
        { id: 'history', name: 'История музыки', short: 'И', color: '#bc7e9c', teacher: '', room: 'Ауд. 312' }
      ],
      notes: [
        {
          id: 'note-harmony', subjectId: 'harmony', title: 'Функции аккордов и музыкальное движение',
          body: '## Главная мысль\nВ конспекте важно соединить три вещи: музыкальный пример, его звучание и собственное объяснение. Одних обозначений под нотами недостаточно, если я не могу услышать и описать движение.\n\n## Пример для разбора\nВ ре мажоре беру простую последовательность: D — G — A — D. Подписываю ступени: I — IV — V — I. Сначала играю аккорды отдельно, затем связываю их в одну фразу и отмечаю, где возникает ощущение завершения.\n\n## Что записать рядом с нотами\n- Как меняется бас.\n- Какие звуки остаются общими.\n- Как движутся верхние голоса.\n- Где хочется остановиться, а где — продолжить.\n\n## Мой вывод\nРазбор становится полезнее, когда к схеме добавлено объяснение своими словами. Для следующего занятия нужно подготовить собственный пример и сравнить его с вариантом из тетради.\n\n## Уточнить у преподавателя\nКак лучше подписывать обращения в нашей системе обозначений?',
          pinned: true, updatedAt: stamp(0, 9), createdAt: stamp(-3, 10), tag: 'lecture', date: key(0)
        },
        {
          id: 'note-solfege', subjectId: 'solfege', title: 'Диктант: сначала услышать целое',
          body: '## Порядок работы\n1. Определить размер и общий характер движения.\n2. Отметить фразы и места остановок.\n3. Записать уверенно услышанные опорные звуки.\n4. Вернуться к ритму и деталям.\n\n## Моя пометка\nНе пытаться записать всё после первого прослушивания. Оставлять место для уточнений и отдельно проверять длительности в каждом такте.\n\n## На следующем занятии\nСравнить первую запись с исправленным вариантом и выделить повторяющиеся ошибки.',
          pinned: false, updatedAt: stamp(-1, 15), createdAt: stamp(-1, 15), tag: 'lecture', date: key(-1)
        },
        {
          id: 'note-form', subjectId: 'analysis', title: 'Как читать форму: от фразы к целому',
          body: '## План самостоятельного разбора\nСначала послушать произведение целиком. Затем отметить границы крупных разделов, возвращение знакомого материала и изменения тональности.\n\n## Рабочая схема\nРаздел → тема → характер → тональность → пример из нот.\n\n## Нужно повторить\nПроверять предположение о границе раздела по нескольким признакам, а не только по паузе в мелодии. Подготовить два фрагмента для обсуждения.',
          pinned: true, updatedAt: stamp(-2, 17), createdAt: stamp(-4, 16), tag: 'lecture', date: key(-2)
        },
        {
          id: 'note-polyphony', subjectId: 'polyphony', title: 'Вопросы к разбору двухголосия',
          body: '## Уточнить на занятии\n- Как удобнее размечать вступления темы в выбранном примере?\n- Какие места стоит проиграть по голосам отдельно?\n- Где заканчивается тематический материал и начинается связка?\n\n## Для себя\nСначала проследить каждый голос от начала до конца. Затем сравнить их взаимодействие в отмеченных местах.',
          pinned: false, updatedAt: stamp(-3, 11), createdAt: stamp(-3, 11), tag: 'question', date: key(-3)
        },
        {
          id: 'note-history', subjectId: 'history', title: 'Карточка произведения для семинара',
          body: '## Для каждого произведения сохранить\nАвтор и название. Период создания. Жанр. Состав исполнителей. Несколько наблюдений после прослушивания.\n\n## Мой подход\nВыбрать один короткий музыкальный фрагмент, который помогает объяснить главное наблюдение. Источники и ссылки записывать сразу, чтобы вернуться к ним при подготовке выступления.\n\n## Осталось\nДополнить карточку после повторного прослушивания.',
          pinned: false, updatedAt: stamp(-4, 14), createdAt: stamp(-4, 14), tag: 'lecture', date: key(-4)
        },
        {
          id: 'note-idea', subjectId: null, title: 'Идея: собрать личный словарь звучаний',
          body: 'Сохранять понятие вместе с примером, который я действительно помню на слух.\n\n## Для каждой записи\n- Короткое объяснение своими словами.\n- Пример из произведения или собственный.\n- Ссылка на запись и время фрагмента.\n\nНачать с пяти понятий, которые встречаются сразу в нескольких предметах. Возвращаться к словарю перед занятиями.',
          pinned: false, updatedAt: stamp(-1, 20), createdAt: stamp(-1, 20), tag: 'idea', date: null
        }
      ],
      tasks: [
        { id: 'task-harmony', subjectId: 'harmony', title: 'Гармонизовать мелодию', details: 'Упражнения 12–13. Подписать функции и проверить голосоведение.', due: key(0), done: false },
        { id: 'task-solfege', subjectId: 'solfege', title: 'Подготовить интонационные упражнения', details: 'Повторить примеры из последнего конспекта в удобном темпе.', due: key(1), done: false },
        { id: 'task-analysis', subjectId: 'analysis', title: 'Составить схему музыкальной формы', details: 'Выделить разделы и выбрать по одному примеру для объяснения.', due: key(3), done: false },
        { id: 'task-history', subjectId: 'history', title: 'Дополнить карточку произведения', details: 'Указать источник и добавить наблюдения после прослушивания.', due: key(-1), done: false },
        { id: 'task-polyphony', subjectId: 'polyphony', title: 'Отметить вступления темы', details: 'Подготовить вопросы к следующему занятию по двухголосию.', due: key(2), done: false },
        { id: 'task-revise', subjectId: 'harmony', title: 'Разобрать исправления в прошлой работе', details: 'Сохранить собственный пример рядом с пояснением.', due: key(-1), done: true },
        { id: 'task-personal', subjectId: null, title: 'Разобрать быстрые заметки', details: 'Связать записи с предметами и закрепить нужные конспекты.', due: key(4), done: false }
      ],
      grades: [
        { id: 'grade-1', subjectId: 'harmony', letter: 'A-', title: 'Гармонизация мелодии', date: key(-3) },
        { id: 'grade-2', subjectId: 'harmony', letter: 'B+', title: 'Письменная работа', date: key(-10) },
        { id: 'grade-3', subjectId: 'harmony', letter: 'A', title: 'Устный разбор', date: key(-17) },
        { id: 'grade-4', subjectId: 'solfege', letter: 'B+', title: 'Слуховой диктант', date: key(-2) },
        { id: 'grade-5', subjectId: 'solfege', letter: 'A-', title: 'Интонационные упражнения', date: key(-9) },
        { id: 'grade-6', subjectId: 'solfege', letter: 'B', title: 'Чтение с листа', date: key(-16) },
        { id: 'grade-7', subjectId: 'polyphony', letter: 'A-', title: 'Разбор двухголосия', date: key(-4) },
        { id: 'grade-8', subjectId: 'polyphony', letter: 'B+', title: 'Самостоятельная работа', date: key(-11) },
        { id: 'grade-9', subjectId: 'analysis', letter: 'A', title: 'Схема формы', date: key(-5) },
        { id: 'grade-10', subjectId: 'analysis', letter: 'A-', title: 'Анализ произведения', date: key(-12) },
        { id: 'grade-11', subjectId: 'history', letter: 'A-', title: 'Сообщение на семинаре', date: key(-6) },
        { id: 'grade-12', subjectId: 'history', letter: 'B-', title: 'Письменный ответ', date: key(-13) }
      ],
      schedule: [
        { id: 'schedule-1', subjectId: 'harmony', weekday: day(0), start: '10:00', end: '11:20', room: 'Ауд. 204' },
        { id: 'schedule-2', subjectId: 'solfege', weekday: day(0), start: '11:40', end: '13:00', room: 'Ауд. 108' },
        { id: 'schedule-3', subjectId: 'polyphony', weekday: day(1), start: '10:00', end: '11:20', room: 'Ауд. 305' },
        { id: 'schedule-4', subjectId: 'analysis', weekday: day(2), start: '11:40', end: '13:00', room: 'Ауд. 204' },
        { id: 'schedule-5', subjectId: 'history', weekday: day(3), start: '09:00', end: '10:20', room: 'Ауд. 312' },
        { id: 'schedule-6', subjectId: 'harmony', weekday: day(4), start: '10:40', end: '12:00', room: 'Ауд. 204' },
        { id: 'schedule-7', subjectId: 'solfege', weekday: day(4), start: '12:20', end: '13:40', room: 'Ауд. 108' }
      ],
      events: [
        { id: 'event-1', subjectId: 'analysis', title: 'Самостоятельный разбор', date: key(1), start: '16:00', end: '16:45', kind: 'event', room: 'Дома' }
      ]
    };
  }

export {createInitialData, dateKey, addDays, startOfWeek, eventsOn, gradeScale};
