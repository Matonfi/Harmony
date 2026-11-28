import {badge,number,journalRows,monthRange} from './grading.js';
import {escapeHtml as h,btn,textBtn,pageHeading,sectionHeading,empty,segmented} from './ui.js';
export function preferences(state,today){
 return state.settings[0]??{id:'preferences',mode:'months',month:today.slice(0,7),months:1,startDate:today.slice(0,7)+'-01',endDate:today,periodId:null};
}
export function rangeOf(state,today){
 const p=preferences(state,today);
 const dates=p.mode==='semester'?state.periods.find(x=>x.id===p.periodId):p.mode==='range'?{startDate:p.startDate,endDate:p.endDate}:monthRange(p.month,p.months);
 const range=dates||monthRange(today.slice(0,7),1);
 return state.periods.find(x=>x.id===p.periodId&&x.startDate===range.startDate&&x.endDate===range.endDate)||state.periods.find(x=>x.startDate===range.startDate&&x.endDate===range.endDate)||range;
}
const rangeLabel=r=>r.name||[r.startDate,r.endDate].map(d=>d.split('-').reverse().join('.')).join(' — ');
function calculation(row,range,periods){
 const exam=row.exam;
 const w=exam?.weightPercent;
 const text=!exam?'Итоговая доступна за учебный период с настроенным экзаменом.':
   !exam.required?'Итоговая равна средней по работам.':w===null?'Укажите вес экзамена для расчёта.':
     'Текущие работы × '+(100-w)+'% + экзамен × '+w+'%.';
 return '<lad-fold class="journal-explanation"><button type="button" class="fold-trigger">Расчёт итоговой</button>'+
   '<div><p>'+text+(!range.id?periods:'')+'</p>'+
   (exam?.required&&w!==null?'<progress aria-label="Доля экзамена" max="100" value="'+w+'"></progress>':'')+'</div></lad-fold>';
}
const columns=['Предмет','Работы','Текущая средняя','Экзамен','Итоговая','Статус'];
const cell=(column,content,attrs='')=>'<td role="cell" data-label="'+columns[column]+'" '+attrs+'>'+content+'</td>';
export function journal(state,today,lowOnly){
 const range=rangeOf(state,today),rows=journalRows(state,range).filter(row=>!lowOnly||row.low!==null);
 const toolbar='<div class="toolbar journal-tools">'+
   segmented('Фильтр журнала',[[false,'Все'],[true,'Ниже 70%']],lowOnly,'journal-filter','low')+
   btn('Выбрать период','journal-range','','','calendar')+
   btn('Новый семестр','journal-period','','','plus')+
   (range.id?btn('Изменить семестр','journal-edit-period','','data-id="'+h(range.id)+'"','edit'):'')+
   btn('Шкала оценок','grade-scale','ghost')+'</div>';
 const heading=pageHeading('Журнал',{description:rangeLabel(range),actions:btn('Добавить оценку','new-grade','primary','','plus')});
 if(!rows.length)return heading+toolbar+'<section class="surface">'+empty('За этот период подходящих предметов нет','',null,false,'grade')+'</section>';
 return heading+toolbar+'<div class="table-wrap"><table class="journal-table" role="table" aria-label="Успеваемость за выбранный период">'+
   '<thead role="rowgroup"><tr role="row">'+columns.map(label=>'<th scope="col" role="columnheader">'+label+'</th>').join('')+'</tr></thead><tbody role="rowgroup">'+
   rows.map(row=>{
     const id='data-id="'+h(row.subject.id)+'"';
     const status=row.low!==null?['Ниже 70%','warning']:row.partial?['Неполные данные','neutral']:
       row.mean===null&&row.final===null?['Нет данных','neutral']:['В норме','success'];
     const exam=(row.exam?.required?badge(row.exam.percent):row.exam?'Без экзамена':'—')+
       (range.id?'<div>'+btn('Настроить','journal-exam','compact ghost',id+' aria-label="Настроить экзамен по предмету '+h(row.subject.name)+'"')+'</div>':'');
     return '<tr class="journal-row" role="row"><th scope="row" role="rowheader">'+textBtn(h(row.subject.name),'subject-grades',id)+'</th>'+
       cell(1,row.count,'class="work-count"')+
       cell(2,badge(row.mean)+(row.partial?'<span class="meta">Неполные данные</span>':''))+
       cell(3,exam)+cell(4,badge(row.final)+calculation(row,range,availablePeriods(state,row.subject.id)))+
       cell(5,'<span class="badge" data-tone="'+status[1]+'">'+status[0]+'</span>')+'</tr>';
   }).join('')+'</tbody></table></div>';
}
export function attention(state,today){
 const range=rangeOf(state,today),rows=journalRows(state,range).filter(row=>row.low!==null);
 return '<section class="panel attention-panel">'+sectionHeading('Требуют внимания',textBtn('Журнал','navigate','data-view="journal"'),'Ниже 70% · '+rangeLabel(range))+
   (rows.length?rows.slice(0,3).map(row=>'<article>'+textBtn(h(row.subject.name),'subject-grades','data-id="'+h(row.subject.id)+'"')+
     '<div class="button-row">' +(row.mean!==null&&!row.partial&&row.mean<70?'<span class="meta">Текущая '+badge(row.mean)+'</span>':'')+
     (row.final!==null&&row.final<70?'<span class="meta">Итоговая '+badge(row.final)+'</span>':'')+'</div><p class="meta">До 70% — '+number(70-row.low)+' п. п.</p></article>').join(''):
     '<p class="meta">Нет подтверждённых результатов ниже 70%.</p>')+'</section>';
}

function availablePeriods(state,subjectId){
 const ids=new Set(state.exams.filter(e=>e.subjectId===subjectId).map(e=>e.periodId));
 const names=state.periods.filter(p=>ids.has(p.id)).map(p=>h(p.name)+' ('+h(p.startDate)+' — '+h(p.endDate)+')');
 return names.length?' Доступные периоды: '+names.join(', ')+'.':'';
}
