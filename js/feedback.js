const messages=new Map();
const levels={success:['✓','Готово',4000],error:['!','Ошибка',0],warning:['△','Обратите внимание',8000],info:['i','Информация',4500],loading:['…','Выполняется',0]};
const waiting=[];
const mobile=matchMedia('(max-width: 900px)');
const viewport=window.visualViewport;
const host=document.getElementById('toast');
const visible=new Map();
function shouldDefer(){
  const keyboard=viewport&&viewport.scale<=1.05&&window.innerHeight-viewport.height>100;
  return Boolean(keyboard||mobile.matches&&document.querySelector('dialog[open]'));
}
function deliver(){
  const deferred=shouldDefer();
  host.hidden=deferred;
  for(const {pause,resume} of visible.values()){
    if(deferred)pause();else resume();
  }
  if(!deferred){
    while(host.childElementCount<3&&waiting.length)waiting.shift()();
  }
  host.classList.toggle('visible',Boolean(host.childElementCount));
}
mobile.addEventListener('change',deliver);
viewport?.addEventListener('resize',deliver);
const dialogObserver=new MutationObserver(deliver);
document.querySelectorAll('dialog').forEach(dialog=>dialogObserver.observe(dialog,{attributes:true,attributeFilter:['open']}));

export function notify(text,level='info',action){
  const key=level+'|'+text;
  if(messages.has(key))return messages.get(key);
  const [icon,title,delay]=levels[level],row=document.createElement('section');
  row.className='notice '+level;row.setAttribute('role',level==='error'?'alert':'status');
  const glyph=document.createElement('span');glyph.className='notice-icon';glyph.textContent=icon;glyph.setAttribute('aria-hidden','true');
  const content=document.createElement('div'),heading=document.createElement('strong');heading.textContent=title;
  content.append(heading);
  if(text){const description=document.createElement('div');description.textContent=text;content.append(description);}
  const button=(label,fn)=>{const b=document.createElement('button');b.type='button';b.textContent=label;b.onclick=fn;return b;};
  let remaining=delay,started,timer,closing=false;
  function pause(){if(timer){clearTimeout(timer);timer=null;remaining-=performance.now()-started;}}
  function resume(){if(host.hidden||!delay||timer||closing||row.matches(':hover,:focus-within'))return;started=performance.now();timer=setTimeout(close,Math.max(0,remaining));}
  function show(){host.append(row);visible.set(row,{pause,resume});resume();}
  async function close(){
    if(closing)return;closing=true;pause();
    const index=waiting.indexOf(show);if(index>=0)waiting.splice(index,1);
    const animate=row.isConnected&&!host.hidden&&!matchMedia('(prefers-reduced-motion:reduce)').matches&&document.documentElement.dataset.motion!=='true';
    if(animate)await row.animate([{opacity:1},{opacity:0,transform:'translateY(5px)'}],150).finished.catch(()=>{});
    const positions=new Map(Array.from(host.children,e=>[e,e.getBoundingClientRect().top]));
    row.remove();visible.delete(row);messages.delete(key);deliver();
    if(animate)for(const [element,top] of positions)if(element.isConnected){
      const delta=top-element.getBoundingClientRect().top;if(delta)element.animate([{transform:'translateY('+delta+'px)'},{transform:'none'}],160);
    }
  }
  row.append(glyph,content);
  if(action)content.append(button(action.label,()=>{if(!closing){close();action.run();}}));
  const dismiss=button('×',close);dismiss.className='dismiss';dismiss.setAttribute('aria-label','Закрыть уведомление');row.append(dismiss);
  row.onpointerenter=pause;row.onpointerleave=resume;
  row.addEventListener('focusin',pause);row.addEventListener('focusout',()=>queueMicrotask(resume));
  messages.set(key,close);waiting.push(show);deliver();return close;
}
export function decision(text,{title='Подтверждение',accept='Продолжить',cancel='Вернуться',danger=false,input,save=false}={}){
  const dialog=document.getElementById('decision');
  if(dialog.open)return Promise.resolve(null);
  const h=document.createElement('h2');h.id='decision-title';h.textContent=title;
  const p=document.createElement('p');p.textContent=text;
  dialog.dataset.size=save?'three':danger?'warning':'compact';p.id='decision-description';dialog.setAttribute('aria-describedby',p.id);dialog.replaceChildren(h,p);
  let field;
  if(input!==undefined){field=document.createElement('input');field.value=input;field.setAttribute('aria-label',text);dialog.append(field);}
  return new Promise(resolve=>{
    const actions=document.createElement('div');actions.className='modal-footer';
    function finish(value){dialog.close();resolve(value);}
    const add=(name,value,kind)=>{const b=document.createElement('button');b.className='button '+kind;b.textContent=name;b.onclick=()=>finish(value==='input'?field.value:value);actions.append(b);};
    if(save)add(accept,true,'danger');
    add(cancel,null,'secondary');
    if(save)add('Сохранить и закрыть','save','primary');
    else add(accept,field?'input':true,danger?'danger':'primary');
    dialog.append(actions);dialog.oncancel=e=>{e.preventDefault();finish(null);};
    dialog.showModal();(field||actions.querySelector('.secondary')).focus();
  });
}
export const confirmAction=text=>decision(text,{title:text.startsWith('Удалить')?'Удаление':'Подтверждение действия',accept:text.startsWith('Удалить')?'Удалить':text.startsWith('Сбросить')?'Сбросить':text.startsWith('Выйти')?'Выйти':'Продолжить',danger:text.startsWith('Удалить')});
export function firebaseMessage(error){
  const map={'permission-denied':'Нет доступа к облачным данным.','unauthenticated':'Войдите в аккаунт повторно.','unavailable':'Облако временно недоступно. Проверьте соединение.','deadline-exceeded':'Сервер не успел ответить. Повторите попытку.','resource-exhausted':'Лимит запросов исчерпан. Повторите сохранение позже.'};
  return map[error?.code?.split('/').pop()]||'Не удалось выполнить запрос. Проверьте соединение.';
}
