export const gradeScale = [
  [95,'A',4,'5'],[90,'A-',3.67,'5−'],[85,'B+',3.33,'4+'],[80,'B',3,'4'],
  [75,'B-',2.67,'4−'],[70,'C+',2.33,'3+'],[65,'C',2,'3'],[60,'C-',1.67,'3−'],
  [55,'D+',1.33,'3−'],[50,'D',1,'3−'],[25,'FX',0.5,'2'],[0,'F',0,'2 или 1']
].map(([min,letter,gpa,mark])=>({min,letter,gpa,mark}));
export const validPercent = n => Number.isFinite(n) && n>=0 && n<=100;
export const category = n => validPercent(n) ? gradeScale.find(row=>n>=row.min) : null;
export const number = n => n.toLocaleString('ru-RU',{maximumFractionDigits:8});
export function result(n,letter) {
  const row=category(n) || gradeScale.find(r=>r.letter===letter?.replace('−','-'));
  if(!row) return 'Нет данных';
  const value=validPercent(n)?number(n)+'%':'процент неизвестен';
  return [row.mark,row.letter.replace('-','−'),value,'GPA '+row.gpa.toFixed(2).replace('.',',')].join(' · ');
}
export function badge(n,letter) {
  const tone=!validPercent(n)?'neutral':n<50?'low':n<70?'attention':n<80?'normal':n<90?'good':'great';
  return '<span class="result '+tone+'">'+result(n,letter)+'</span>';
}
export function finalPercent(mean,exam) {
  if(!exam) return null;
  if(!exam.required) return mean;
  const w=exam.weightPercent;
  if(!validPercent(w))return null;
  if(w===0)return mean;
  if(!validPercent(exam.percent))return null;
  if(w===100)return exam.percent;
  return validPercent(mean)?(mean*(100-w)+exam.percent*w)/100:null;
}
export function summary(rows,exam) {
  const known=rows.filter(r=>validPercent(r.percent));
  const partial=known.length!==rows.length;
  const mean=known.length?known.reduce((a,r)=>a+r.percent,0)/known.length:null;
  const final=finalPercent(partial?null:mean,exam);
  const low=[partial?null:mean,final].filter(n=>validPercent(n)&&n<70);
  return {count:rows.length,partial,mean,final,low:low.length?Math.min(...low):null};
}
export function monthRange(month,count) {
  const [y,m]=month.split('-').map(Number);
  const end=new Date(y,m-1+count,0);
  return {startDate:month+'-01',endDate:[end.getFullYear(),String(end.getMonth()+1).padStart(2,'0'),String(end.getDate()).padStart(2,'0')].join('-')};
}
export function journalRows(state,range) {
  return state.subjects.filter(s=>(!s.startDate||s.startDate<=range.endDate)&&(!s.endDate||s.endDate>=range.startDate)).map(subject=>{
    const grades=state.grades.filter(g=>g.subjectId===subject.id&&g.date>=range.startDate&&g.date<=range.endDate&&(!subject.startDate||g.date>=subject.startDate)&&(!subject.endDate||g.date<=subject.endDate));
    const exam=state.exams.find(e=>e.subjectId===subject.id&&e.periodId===range.id);
    return {subject,exam,...summary(grades,exam)};
  }).sort((a,b)=>(a.low??Infinity)-(b.low??Infinity)||a.subject.name.localeCompare(b.subject.name,'ru'));
}
