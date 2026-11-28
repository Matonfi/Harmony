import {monthRange} from './grading.js';
import {preferences,rangeOf} from './journal.js';
import {escapeHtml as h,field as labeledField} from './ui.js';
export function journalForms(state,today,openModal,action,id){
 const p=preferences(state,today),range=rangeOf(state,today);
 const field=(name,label,type,value='',extra='')=>labeledField(label,'<input name="'+name+'" type="'+type+'" value="'+h(value)+'" '+extra+'>');
 const actions=label=>'<p id="form-error" class="form-error" role="alert" hidden></p>'+
   '<div class="modal-footer"><button type="button" class="button" data-action="close-modal">Отмена</button>'+
   '<button type="submit" class="button primary">'+label+'</button></div>';
 const footer=actions('Сохранить');
 const opt=(v,label,current)=>'<option value="'+h(v)+'" '+(v===current?'selected':'')+'>'+h(label)+'</option>';
 if(action==='journal-period'||action==='journal-edit-period'){
 const period=action==='journal-edit-period'?state.periods.find(x=>x.id===id):null;
 openModal('Учебный период','<form id="period-form">'+field('name','Название','text',period?.name??'','required maxlength="2000"')+field('startDate','Начало','date',period?.startDate??today,'required')+field('endDate','Окончание','date',period?.endDate??today,'required')+footer+'</form>',{id:period?.id});
 }
 if(action==='journal-range'){
   const periods=state.periods.map(r=>opt(r.id,r.name,p.periodId)).join('');
   const modes=[['months','Месяцы'],...(periods?[['semester','Семестр']]:[]),['range','Свой период']];
   const mode=periods||p.mode!=='semester'?p.mode:'months';
   const duration=p.months<=3?String(p.months):'custom';
   const radio=(name,value,label,checked)=>'<label><input type="radio" name="'+name+'" value="'+value+'" '+
     (checked?'checked':'')+'><span>'+label+'</span></label>';
   openModal('Период журнала','<form id="range-form"><fieldset><legend>Способ выбора</legend>'+
     '<div class="option-grid">'+modes.map(([v,l])=>radio('mode',v,l,v===mode)).join('')+'</div></fieldset>'+
     '<fieldset class="period-grid" data-mode-fields="months"><legend>Месяцы</legend>'+
     field('month','Начальный месяц','month',p.month,'required')+
     '<label class="field"><span>Длительность</span><select id="period-duration">'+
     [['1','1 месяц'],['2','2 месяца'],['3','3 месяца'],['custom','Другой срок']].map(([v,l])=>opt(v,l,duration)).join('')+
     '</select></label><div class="custom-months">'+field('months','Количество месяцев','number',p.months,'min="1" max="120" required')+'</div></fieldset>'+
     '<fieldset class="period-grid" data-mode-fields="range"><legend>Границы периода</legend>'+
     field('startDate','С','date',p.startDate,'required')+field('endDate','По','date',p.endDate,'required')+'</fieldset>'+
     '<fieldset data-mode-fields="semester"><legend>Учебный период</legend><label class="field"><span>Семестр</span><select name="periodId">'+periods+'</select></label></fieldset>'+
     '<output id="period-preview" class="period-preview" aria-live="polite"></output>'+actions('Применить')+'</form>',{size:'wide'});
   const form=document.querySelector('#range-form');
   const durationInput=form.querySelector('#period-duration');
   const months=form.elements.months;
   const format=date=>date.split('-').reverse().join('.');
   function update(){
     const selected=form.querySelector('[name="mode"]:checked').value;
     form.querySelectorAll('[data-mode-fields]').forEach(set=>{set.hidden=set.disabled=set.dataset.modeFields!==selected;});
     const custom=durationInput.value==='custom';
     form.querySelector('.custom-months').hidden=!custom;
     if(!custom)months.value=durationInput.value;
     const start=form.elements.startDate.value,end=form.elements.endDate.value;
     const period=selected==='months'?
       (form.elements.month.value&&months.checkValidity()?monthRange(form.elements.month.value,Number(months.value)):null):
       selected==='semester'?state.periods.find(item=>item.id===form.elements.periodId.value):
       (start&&end&&start<=end?{startDate:start,endDate:end}:null);
     form.querySelector('#period-preview').textContent=period?
       'Диапазон: '+format(period.startDate)+' — '+format(period.endDate):'Укажите корректный диапазон дат.';
   }
   form.addEventListener('input',update);
   form.addEventListener('change',update);
   update();
 }
 if(action==='journal-exam'&&range.id){
 const e=state.exams.find(e=>e.subjectId===id&&e.periodId===range.id);
 openModal('Экзамен · '+range.name,'<form id="exam-form"><label class="field"><span><input type="checkbox" name="required" '+(e?.required?'checked':'')+'> Предусмотрен экзамен</span></label>'+field('percent','Результат, %','number',e?.percent??'','min="0" max="100" step="any"')+field('weightPercent','Вес экзамена, %','number',e?.weightPercent??'','min="0" max="100" step="any"')+field('date','Дата','date',e?.date)+field('comment','Комментарий','text',e?.comment)+footer+'</form>',{subjectId:id,periodId:range.id});
 }
}
