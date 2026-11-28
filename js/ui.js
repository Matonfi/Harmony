export function escapeHtml(value){
  return String(value??'').replace(/[&<>"']/g,char=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[char]));
}
const h=escapeHtml;

export function icon(name,size){
  return '<svg class="icon'+(size?' '+h(size):'')+'" aria-hidden="true"><use href="#i-'+h(name)+'"/></svg>';
}
// The label and attributes may include markup assembled by the caller. Escape data there.
export function btn(label,action,kind='',attrs='',symbol){
  return '<button type="button" class="button '+(kind||'')+'" data-action="'+action+'" '+(attrs||'')+'>'+
    (symbol?icon(symbol,'sm'):'')+label+'</button>';
}
export function ibtn(label,action,symbol,attrs='',active=false){
  const extraClass=(attrs||'').match(/^class="([^"]+)"$/);
  return '<button type="button" class="icon-button'+(active?' active':'')+(extraClass?' '+h(extraClass[1]):'')+
    '" data-action="'+action+'" '+(extraClass?'':(attrs||''))+' aria-label="'+h(label)+'" title="'+h(label)+'">'+icon(symbol,'sm')+'</button>';
}
export function textBtn(label,action,attrs=''){
  return '<button type="button" class="text-button" data-action="'+action+'" '+attrs+'>'+label+'</button>';
}
export function field(label,control,hint){
  return '<label class="field"><span class="field-label">'+label+'</span>'+control+(hint?'<span class="field-hint">'+hint+'</span>':'')+'</label>';
}
export function pageHeading(title,{description='',actions='',eyebrow='',leading=''}={}){
  return '<header class="page-heading">'+(leading||'')+'<div class="page-title">'+
    (eyebrow?'<p class="eyebrow">'+h(eyebrow)+'</p>':'')+'<h1>'+h(title)+'</h1>'+
    (description?'<p class="page-description">'+h(description)+'</p>':'')+'</div>'+
    (actions?'<div class="heading-actions">'+actions+'</div>':'')+'</header>';
}
export function sectionHeading(title,actions='',description=''){
  return '<header class="section-heading"><div><h2>'+h(title)+'</h2>'+
    (description?'<p class="meta">'+h(description)+'</p>':'')+'</div>'+actions+'</header>';
}
export function empty(title,description,action,compact=false,symbol='note'){
  return '<div class="empty'+(compact?' small-empty':'')+'"><span class="empty-icon">'+icon(symbol)+'</span>'+
    '<div><h3>'+h(title)+'</h3>'+(description?'<p>'+h(description)+'</p>':'')+(action||'')+'</div></div>';
}
export function segmented(label,options,selected,action,key,kind='segmented'){
  return '<div class="'+kind+'" role="group" aria-label="'+h(label)+'">'+options.map(([value,text])=>
    '<button type="button"'+(value===selected?' class="active"':'')+' data-action="'+action+'" data-'+key+'="'+h(value)+
    '" aria-pressed="'+(value===selected)+'">'+h(text)+'</button>').join('')+'</div>';
}
export function metricStrip(items){
  return '<dl class="metric-strip">'+items.map(([label,value,detail])=>
    '<div><dt>'+h(label)+'</dt><dd>'+value+'</dd>'+(detail?'<dd class="meta">'+h(detail)+'</dd>':'')+'</div>'
  ).join('')+'</dl>';
}
