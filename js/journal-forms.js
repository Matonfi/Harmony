import {escapeHtml as h,preferences,rangeOf} from './journal.js';
export function journalForms(state,today,openModal,action,id){
 const p=preferences(state,today),range=rangeOf(state,today);
 const field=(name,label,type,value='',extra='')=>'<label class="field"><span>'+label+'</span><input name="'+name+'" type="'+type+'" value="'+h(value)+'" '+extra+'></label>';
 const footer='<p id="form-error" role="alert"></p><button class="button primary">Сохранить</button>';
 const opt=(v,label,current)=>'<option value="'+h(v)+'" '+(v===current?'selected':'')+'>'+h(label)+'</option>';
 if(action==='journal-period'||action==='journal-edit-period'){
 const period=action==='journal-edit-period'?state.periods.find(x=>x.id===id):null;
 openModal('Учебный период','<form id="period-form">'+field('name','Название','text',period?.name??'','required maxlength="2000"')+field('startDate','Начало','date',period?.startDate??today,'required')+field('endDate','Окончание','date',period?.endDate??today,'required')+footer+'</form>',{id:period?.id});
 }
 if(action==='journal-range'){
 const periods=state.periods.map(r=>opt(r.id,r.name,p.periodId)).join('');
 openModal('Период журнала','<form id="range-form"><label class="field">Период<select name="mode">'+[['months','По месяцам'],['range','Произвольные даты'],...(periods?[['semester','Семестр']]:[])].map(([v,l])=>opt(v,l,p.mode)).join('')+'</select></label><fieldset data-mode-fields="months">'+field('month','Начальный месяц','month',p.month,'required')+field('months','Количество месяцев','number',p.months,'list="durations" min="1" max="120" required')+'<datalist id="durations"><option>1</option><option>2</option><option>3</option></datalist></fieldset><fieldset data-mode-fields="range">'+field('startDate','С','date',p.startDate,'required')+field('endDate','По','date',p.endDate,'required')+'</fieldset><fieldset data-mode-fields="semester"><label class="field">Семестр<select name="periodId">'+periods+'</select></label></fieldset>'+footer+'</form>');
 const form=document.querySelector('#range-form');
 const update=()=>form.querySelectorAll('fieldset').forEach(set=>{set.hidden=set.disabled=set.dataset.modeFields!==form.elements.mode.value;});form.elements.mode.onchange=update;update();
 }
 if(action==='journal-exam'&&range.id){
 const e=state.exams.find(e=>e.subjectId===id&&e.periodId===range.id);
 openModal('Экзамен · '+range.name,'<form id="exam-form"><label class="field"><span><input type="checkbox" name="required" '+(e?.required?'checked':'')+'> Предусмотрен экзамен</span></label>'+field('percent','Результат, %','number',e?.percent??'','min="0" max="100" step="any"')+field('weightPercent','Вес экзамена, %','number',e?.weightPercent??'','min="0" max="100" step="any"')+field('date','Дата','date',e?.date)+field('comment','Комментарий','text',e?.comment)+footer+'</form>',{subjectId:id,periodId:range.id});
 }
}
