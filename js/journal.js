import {badge,number,journalRows,monthRange} from './grading.js';
export const escapeHtml=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const h=escapeHtml;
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
function notes(row){
 return (row.partial?' · неполные данные':'');
}
function calc(row){
 const e=row.exam;
 if(!e)return 'Итоговая доступна за учебный период с настроенным экзаменом.';
 if(!e.required)return 'Без экзамена. Итоговая равна средней по работам.';
 if(e.weightPercent===null)return 'Укажите вес экзамена для расчёта.';
 const w=e.weightPercent;
 return '<lad-fold><button type="button" class="fold-trigger" aria-expanded="false">Расчёт итоговой</button><span>Текущие работы × '+(100-w)+'% + экзамен × '+w+'%.</span><progress aria-label="Доля экзамена" max="100" value="'+w+'"></progress></lad-fold>';
}
export function journal(state,today,lowOnly){
 const r=rangeOf(state,today),rows=journalRows(state,r);
 return '<div class="page-heading"><div><div class="eyebrow">Успеваемость</div><h1>Журнал</h1><p>'+h(rangeLabel(r))+'</p></div><button class="button primary" data-action="new-grade">Добавить оценку</button></div><div class="button-row journal-tools"><button class="button" data-action="journal-range">Выбрать период</button><button class="button" data-action="journal-period">Новый семестр</button>'+(r.id?'<button class="button" data-action="journal-edit-period" data-id="'+h(r.id)+'">Изменить семестр</button>':'')+'<button class="button" data-action="grade-scale">Шкала оценок</button></div><div class="tabs">'+[false,true].map(v=>'<button class="tab '+(v===lowOnly?'active':'')+'" aria-pressed="'+(v===lowOnly)+'" data-action="journal-filter" data-low="'+v+'">'+(v?'Ниже 70%':'Все')+'</button>').join('')+'</div><div class="journal-table"><div class="journal-row journal-head"><b>Предмет</b><b>Работы</b><b>Текущая средняя</b><b>Экзамен</b><b>Итоговая</b><b>Статус</b></div>'+rows.filter(x=>!lowOnly||x.low!==null).map(x=>{
 const status=x.low!==null?'Ниже 70%':x.partial?'Неполные данные':x.mean===null&&x.final===null?'Нет данных':'В норме';
 return '<article class="journal-row"><button class="text-button" data-action="subject-grades" data-id="'+h(x.subject.id)+'">'+h(x.subject.name)+'</button><span data-label="Работы">'+x.count+'</span><span data-label="Текущая средняя">'+badge(x.mean)+notes(x)+'</span><span data-label="Экзамен">'+(x.exam?.required?badge(x.exam.percent):x.exam?'Без экзамена':'—')+(r.id?'<button class="text-button" data-action="journal-exam" data-id="'+h(x.subject.id)+'">Настроить</button>':'')+'</span><span data-label="Итоговая">'+badge(x.final)+'</span><span data-label="Статус">'+status+'</span><small class="journal-explanation">'+calc(x)+(!r.id?availablePeriods(state,x.subject.id):'')+'</small></article>';
 }).join('')+(!rows.some(x=>!lowOnly||x.low!==null)?'<p class="padded">За этот период подходящих предметов нет.</p>':'')+'</div>';
}
export function attention(state,today){
 const r=rangeOf(state,today),rows=journalRows(state,r).filter(x=>x.low!==null);
 return '<section class="surface padded attention-panel"><h2>Требуют внимания</h2><p class="meta">Результаты ниже 70% · '+h(rangeLabel(r))+'</p>'+rows.slice(0,3).map(x=>'<article><button class="text-button" data-action="subject-grades" data-id="'+h(x.subject.id)+'">'+h(x.subject.name)+'</button><p>'+(x.mean!==null&&!x.partial&&x.mean<70?'Текущая '+badge(x.mean)+' ':'')+(x.final!==null&&x.final<70?'Итоговая '+badge(x.final):'')+'</p><small>До 70% — '+number(70-x.low)+' п. п.</small></article>').join('')+(!rows.length?'<p>Нет подтверждённых результатов ниже ориентира.</p>':'')+'<button class="text-button" data-action="navigate" data-view="journal">Открыть журнал</button></section>';
}

function availablePeriods(state,subjectId){
 const ids=new Set(state.exams.filter(e=>e.subjectId===subjectId).map(e=>e.periodId));
 const names=state.periods.filter(p=>ids.has(p.id)).map(p=>h(p.name)+' ('+h(p.startDate)+' — '+h(p.endDate)+')');
 return names.length?' Доступные периоды: '+names.join(', ')+'.':'';
}
