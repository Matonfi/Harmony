const messages=new Map();
const levels={success:['✓','Готово',4000],error:['!','Ошибка',0],warning:['△','Обратите внимание',8000],info:['i','Информация',4500],loading:['…','Выполняется',0]};
export function notify(text,level='info',action){
  const host=document.getElementById('toast'),key=level+'|'+text;
  if(messages.has(key))return;
  const [icon,title,delay]=levels[level],row=document.createElement('section');
  row.className='notice '+level;row.setAttribute('role',level==='error'?'alert':'status');
  const heading=document.createElement('strong');heading.textContent=icon+'  '+title;
  const description=document.createElement('span');description.textContent=text;
  const button=(label,fn)=>{const b=document.createElement('button');b.type='button';b.textContent=label;b.onclick=fn;return b;};
  const close=()=>{row.remove();messages.delete(key);host.classList.toggle('visible',host.children.length>0);};
  row.append(heading,description);
  if(action)row.append(button(action.label,()=>{close();action.run();}));
  const dismiss=button('×',close);dismiss.className='dismiss';dismiss.setAttribute('aria-label','Закрыть уведомление');row.append(dismiss);
  messages.set(key,close);host.append(row);host.classList.add('visible');if(delay)setTimeout(close,delay);
  return close;
}
export function decision(text,{title='Подтверждение',accept='Продолжить',cancel='Вернуться',danger=false,input,save=false}={}){
  const dialog=document.getElementById('decision');
  if(dialog.open)return Promise.resolve(null);
  const h=document.createElement('h2');h.id='decision-title';h.textContent=title;
  const p=document.createElement('p');p.textContent=text;
  dialog.replaceChildren(h,p);
  let field;
  if(input!==undefined){field=document.createElement('input');field.value=input;field.setAttribute('aria-label',text);dialog.append(field);}
  return new Promise(resolve=>{
    const actions=document.createElement('div');actions.className='modal-footer';
    function finish(value){dialog.close();resolve(value);}
    const add=(name,value,kind)=>{const b=document.createElement('button');b.className='button '+kind;b.textContent=name;b.onclick=()=>finish(value==='input'?field.value:value);actions.append(b);};
    add(cancel,null,'');if(save)add('Сохранить и закрыть','save','primary');
    add(accept,field?'input':true,danger?'danger':'primary');
    dialog.append(actions);dialog.oncancel=e=>{e.preventDefault();finish(null);};
    dialog.showModal();(field||actions.firstElementChild).focus();
  });
}
export const confirmAction=text=>decision(text,{title:text.startsWith('Удалить')?'Удаление':'Подтверждение действия',accept:text.startsWith('Удалить')?'Удалить':text.startsWith('Сбросить')?'Сбросить':text.startsWith('Выйти')?'Выйти':'Продолжить',danger:text.startsWith('Удалить')});
export function firebaseMessage(error){
  const map={'permission-denied':'Нет доступа к облачным данным.','unauthenticated':'Войдите в аккаунт повторно.','unavailable':'Облако временно недоступно. Проверьте соединение.','deadline-exceeded':'Сервер не успел ответить. Повторите попытку.','resource-exhausted':'Лимит запросов исчерпан. Повторите сохранение позже.'};
  return map[error?.code?.split('/').pop()]||'Не удалось выполнить запрос. Проверьте соединение.';
}
