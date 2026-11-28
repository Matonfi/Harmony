import {icon} from './ui.js';
import {decision,confirmAction} from './feedback.js';
import {bodyBytes,bodyLimit,cleanHtml,colors,decodeBody,encodeBody,escape,makeBlock,plainBody,safeLink,uid} from './note-content.js';
import {bindStaff,renderStaff,staffControls} from './note-staff.js';

const types={text:'Текст',heading:'Заголовок',list:'Список',check:'Чек-лист',quote:'Цитата',callout:'Вставка',table:'Таблица',rule:'Разделитель',staff:'Нотный стан'};
const initial={text:'<p><br></p>',heading:'<h2><br></h2>',list:'<ul><li><br></li></ul>',quote:'<blockquote><br></blockquote>',callout:'<p><br></p>'};
const music={
 'Альтерация':['♯ Диез','♭ Бемоль','♮ Бекар','𝄪 Дубль-диез','𝄫 Дубль-бемоль'],
 'Длительности':['𝅝 Целая','𝅗𝅥 Половинная','♩ Четвертная','♪ Восьмая','𝅘𝅥𝅯 Шестнадцатая','𝅘𝅥𝅰 Тридцать вторая'],
 'Паузы':['𝄻 Целая','𝄼 Половинная','𝄽 Четвертная','𝄾 Восьмая','𝄿 Шестнадцатая'],
 'Ключи':['𝄞 Скрипичный','𝄢 Басовый','𝄡 Ключ до'],
 'Функции':['T','S','D','t','s','d','DD','° Уменьшённый','ø Полууменьшённый','Δ Большой септаккорд','+ Увеличенный','− Минус'],
 'Ступени':['I','II','III','IV','V','VI','VII','i','ii','iii','iv','v','vi','vii'],
 'Цифровка':['6','7','6/4','6/5','4/3','4/2','9','⁶⁄₄ Вертикальная цифровка'],
 'Динамика и артикуляция':['pp','p','mp','mf','f','ff','sfz','cresc. Крещендо','dim. Диминуэндо','𝄐 Фермата','> Акцент','· Стаккато'],
 'Такты и интервалы':['| Тактовая черта','𝄁 Двойная черта','𝄆 Начало репризы','𝄇 Конец репризы','𝄌 Кода','𝄋 Сеньо','m2','M3','P4','P5','aug Увеличенный','dim Уменьшённый']
};
const common=['♯','♭','♮','°','ø','♩','♪','T','S','D'];
const read=(key,fallback)=>{try{return JSON.parse(localStorage.getItem(key))??fallback;}catch{return fallback;}};
function remember(key,value){try{localStorage.setItem(key,JSON.stringify(value));}catch{}}
function symbols(items){
  return items.map(value=>{
    const [symbol,...label]=value.split(' ');
    return '<button type="button" data-symbol="'+escape(symbol)+'" title="'+escape(label.join(' ')||symbol)+'" aria-label="'+escape(label.join(' ')||symbol)+'">'+escape(symbol)+'</button>';
  }).join('');
}
const button=(cmd,label,title=label)=>'<button type="button" data-format="'+escape(cmd)+'" title="'+escape(title)+'" aria-label="'+escape(title)+'">'+label+'</button>';
const menu=(label,content)=>'<lad-fold class="composer-menu"><button type="button" class="fold-trigger" aria-expanded="false">'+label+'</button><div>'+content+'</div></lad-fold>';
const toolPaths={strong:'M6 4h6a4 4 0 0 1 0 8H6zm0 8h7a4 4 0 0 1 0 8H6z',em:'M10 4h9M5 20h9M15 4 9 20',u:'M6 3v8a6 6 0 0 0 12 0V3M4 21h16',undo:'M9 4 4 9l5 5M5 9h9a6 6 0 0 1 0 12',redo:'m15 4 5 5-5 5m4-5h-9a6 6 0 0 0 0 12'};
const toolIcon=key=>'<svg aria-hidden="true" viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round" stroke-linecap="round"><path d="'+toolPaths[key]+'"/></svg>';
function toolbar(){
  return '<div class="composer-tools" role="group" aria-label="Инструменты заметки"><div class="tool-group" role="group" aria-label="Стиль текста">'+
    menu('Aa',[['p','Абзац'],['h1','Заголовок 1'],['h2','Заголовок 2'],['h3','Заголовок 3'],['blockquote','Цитата']].map(([tag,label])=>button('tag:'+tag,label)).join(''))+
    button('strong',toolIcon('strong'),'Полужирный')+button('em',toolIcon('em'),'Курсив')+button('u',toolIcon('u'),'Подчёркнутый')+
    menu('Списки',button('bullet','Маркированный')+button('ordered','Нумерованный')+button('nested','Увеличить отступ')+button('outdent','Уменьшить отступ')+button('block:check','Чек-лист'))+
    menu('Ещё',button('s','Зачеркнуть')+button('sup','Верхний индекс')+button('sub','Нижний индекс')+button('link','Ссылка')+
      button('clear','Очистить формат')+['left','center','right'].map((key,i)=>button('align:'+key,['По левому краю','По центру','По правому краю'][i])).join('')+
      '<span class="color-palette">'+colors.slice(0,5).map((color,i)=>button('color:'+color,'<span style="--swatch:'+color+'"></span>', ['Графит','Лаванда','Красный','Зелёный','Синий'][i])).join('')+
      button('highlight:#fff2a9','Маркер')+'</span>')+
    '</div><div class="tool-group" role="group" aria-label="История правок">'+
    button('undo',toolIcon('undo'),'Отменить')+button('redo',toolIcon('redo'),'Повторить')+
    '</div><div class="tool-group note-inserts" role="group" aria-label="Вставка и поиск"></div></div>';
}
export function downloadNote(filename,body,mime){
  const url=URL.createObjectURL(new Blob([body],{type:mime}));
  const a=document.createElement('a');a.href=url;a.download=filename.replace(/[\\/:*?"<>|]+/g,'_');a.click();
  setTimeout(()=>URL.revokeObjectURL(url),1000);
}
export function mountNote(root,note,{preview,onSave,notify,history}){
  const incoming=decodeBody(note.body);
  if(incoming.error){
    root.innerHTML='<p class="note-warning" role="alert">Формат заметки повреждён или требует другой версии редактора. Исходные данные сохранены.</p><button type="button" class="button" data-raw>Скачать исходное содержимое</button>';
    root.querySelector('[data-raw]').onclick=()=>downloadNote(note.title+'.txt',incoming.raw,'text/plain');
    return null;
  }
  let blocks=incoming.blocks,active,selection,composing=false,lastTyping=0;
  const stack=history||{undo:[],redo:[]};
  if(stack.current!==note.body){stack.undo=[];stack.redo=[];stack.current=note.body;}
  let favorites=read('lad-note-symbol-favorites',common),recent=read('lad-note-symbol-recent',[]);
  if(!Array.isArray(favorites)||!favorites.every(x=>typeof x==='string'))favorites=common;
  if(!Array.isArray(recent)||!recent.every(x=>typeof x==='string'))recent=[];
  let lastSymbol='';
  root.innerHTML=(!preview&&incoming.legacy?'<div class="note-warning print-hide">Эта заметка сохранена в прежнем формате. Обновите другие открытые вкладки «Лада» перед редактированием. <button type="button" class="button compact" data-action="export">Скачать резервную копию</button></div>':'')+
    (preview?'':toolbar()+'<div class="music-quick">'+symbols(common)+'</div><lad-fold class="music-panel"><button type="button" class="fold-trigger" aria-expanded="false">Музыкальные символы</button>'+
    '<div class="music-picker"><header><strong>Музыкальные символы</strong><button type="button" data-picker-close aria-label="Закрыть панель">×</button></header><input type="search" data-music-search aria-label="Поиск символа" placeholder="Название или знак"><select data-music-category aria-label="Категория">'+
    ['Избранное','Недавние',...Object.keys(music)].map(key=>'<option>'+key+'</option>').join('')+'</select><div class="symbol-favorites"></div></div></lad-fold>')+
    '<lad-fold class="note-outline"><button type="button" class="fold-trigger" aria-expanded="false">Поиск и оглавление</button><label class="field">Поиск в заметке<input type="search" placeholder="Найти слово или обозначение" data-note-find></label><div class="note-outline-items"></div></lad-fold>'+
    '<div class="composer-blocks"></div>'+
    (preview?'':menu(icon('plus','sm')+'<span>Блок</span>',Object.entries(types).map(([key,label])=>button('block:'+key,label)).join('')))+
    '<p class="note-warning composer-warning" role="alert" hidden></p><p class="meta composer-count"></p>';
  const tools=root.querySelector('.composer-tools');
  const outline=root.querySelector('.note-outline');
  const outlinePanel=document.createElement('div');
  outlinePanel.className='outline-panel';
  outlinePanel.append(...Array.from(outline.children).slice(1));
  outline.append(outlinePanel);
  outline.classList.add('composer-menu');
  if(tools){
    const picker=root.querySelector('.music-panel');
    picker.querySelector('.music-picker header').after(root.querySelector('.music-quick'));
    const trigger=picker.querySelector('.fold-trigger');
    trigger.innerHTML=icon('music','sm');trigger.title='Музыкальные символы';trigger.setAttribute('aria-label',trigger.title);
    picker.classList.add('composer-menu');
    const panel=picker.querySelector('.music-picker');
    panel.setAttribute('role','dialog');panel.setAttribute('aria-label','Музыкальная клавиатура');
    if(typeof panel.showPopover==='function'){
      panel.setAttribute('popover','manual');
      new MutationObserver(()=>{
        if(!picker.isConnected)return;
        if(!picker.hasAttribute('open')){panel.hidePopover();return;}
        const anchor=trigger.getBoundingClientRect();
        panel.style.setProperty('--picker-right',Math.max(8,innerWidth-anchor.right)+'px');
        panel.style.setProperty('--picker-top',Math.max(8,Math.min(anchor.bottom+5,innerHeight-310))+'px');
        panel.showPopover();
      }).observe(picker,{attributes:true,attributeFilter:['open']});
    }
    const blocksMenu=root.querySelector('.composer-blocks + .composer-menu');
    const add=blocksMenu.querySelector('.fold-trigger');add.title='Добавить блок';add.setAttribute('aria-label',add.title);
    tools.querySelector('.note-inserts').append(blocksMenu,picker,outline);
    const find=outline.querySelector('.fold-trigger');find.innerHTML=icon('search','sm');find.title='Поиск и оглавление';
    find.setAttribute('aria-label',find.title);
    for(const b of tools.querySelectorAll('.fold-trigger'))if(!b.title)b.title=b.textContent;
  }
  const surface=root.querySelector('.composer-blocks');
  const warning=root.querySelector('.composer-warning');
  function updateSummary(){
    if(tools){tools.querySelector('[data-format=undo]').disabled=!stack.undo.length;tools.querySelector('[data-format=redo]').disabled=!stack.redo.length;}
    const body=plainBody(blocks);
    const stats=root.querySelector('.composer-count');
    const size=bodyBytes(stack.current||note.body);
    const words=body.trim()?body.trim().split(/\s+/u).length:0;
    stats.textContent=words+' слов · '+Array.from(body).length+' символов';
    if(size>bodyLimit*.9&&warning.hidden){warning.textContent='Заметка близка к лимиту. Экспортируйте копию или разделите материал.';warning.hidden=false;}
    const query=root.querySelector('[data-note-find]').value.trim().toLocaleLowerCase('ru');
    const entries=[];
    for(const node of surface.querySelectorAll(':scope > [data-block]')){
      const headings=[...node.querySelectorAll('.rich-note :is(h1,h2,h3)')];
      if(!query){
        headings.forEach((heading,i)=>{if(heading.textContent.trim())entries.push([node.dataset.block,i,heading.textContent.trim()]);});
      }else{
        const text=plainBody([blocks.find(b=>b.id===node.dataset.block)]);
        if(text.toLocaleLowerCase('ru').includes(query))entries.push([node.dataset.block,-1,text.slice(0,120)]);
      }
    }
    root.querySelector('.note-outline-items').innerHTML=entries.map(([id,i,text])=>'<button type="button" class="text-button" data-jump="'+escape(id)+'" data-heading="'+i+'">'+escape(text)+'</button>').join('')||
      '<p class="meta">'+(query?'Совпадений нет':'Добавьте заголовки, чтобы видеть оглавление.')+'</p>';
  }
  function save(next,{typing=false,rebuild=false}={}){
    try{
      const body=encodeBody(next);
      const previous=stack.current||note.body;
      if(body===previous)return true;
      if(!typing||Date.now()-lastTyping>700||!stack.undo.length)stack.undo.push(previous);
      if(stack.undo.length>45)stack.undo.shift();
      stack.redo=[];
      lastTyping=typing?Date.now():0;
      stack.current=body;blocks=next;warning.hidden=true;onSave(body);
      if(rebuild)renderBlocks();else updateSummary();
      return true;
    }catch(error){warning.textContent=error.message;warning.hidden=false;return false;}
  }
  function applyBlock(next,options){
    return save(blocks.map(b=>b.id===next.id?next:b),options);
  }
  function moveHistory(redo){
    const from=redo?stack.redo:stack.undo,to=redo?stack.undo:stack.redo;
    if(!from.length)return;
    const body=from.pop(),decoded=decodeBody(body);
    to.push(stack.current);
    blocks=decoded.blocks;stack.current=body;lastTyping=0;
    onSave(body);renderBlocks(active?.closest('[data-block]')?.dataset.block);
  }
  function renderBlocks(focusId){
    active=null;selection=null;
    surface.replaceChildren();
    for(const block of blocks){
      const node=document.createElement('section');node.dataset.block=block.id;
      node.className='note-block note-block-'+block.type;
      if(!preview)node.innerHTML='<lad-fold class="block-menu composer-menu"><button type="button" class="fold-trigger" aria-expanded="false" aria-label="Действия с блоком">⋯</button><div>'+
        button('up','Переместить выше')+button('down','Переместить ниже')+button('duplicate','Дублировать блок')+button('remove','Удалить блок')+'</div></lad-fold>';
      if(block.type==='staff'){
        node.insertAdjacentHTML('beforeend','<div class="staff-output" tabindex="0"></div>'+
          (preview?'<p class="staff-reading-caption">'+escape(block.caption)+'</p><button type="button" class="button compact print-hide" data-staff="svg">Экспорт SVG</button>':
            '<p class="staff-rhythm meta" role="status"></p>'+staffControls(block)));
        bindStaff(node,block,next=>applyBlock(next),downloadNote);
      }else if(block.type==='rule')node.append(document.createElement('hr'));
      else if(block.type==='table')renderTable(node,block);
      else if(block.type==='check')renderChecks(node,block);
      else{
        const editable=document.createElement('div');
        editable.className='rich-note';
        editable.innerHTML=block.html;
        if(!preview){
          editable.contentEditable='true';editable.dataset.empty=String(!editable.textContent.trim());editable.dataset.placeholder='Начните писать заметку…';
          editable.setAttribute('role','textbox');editable.setAttribute('aria-multiline','true');
          editable.setAttribute('aria-label',types[block.type]);editable.spellcheck=true;
        }
        node.append(editable);
        if(block.id===focusId&&!preview)requestAnimationFrame(()=>focusEnd(editable));
      }
      surface.append(node);
    }
    if(preview&&blocks.every(b=>b.type==='text')&&!plainBody(blocks).trim()){
      const hint=document.createElement('p');hint.className='meta';hint.textContent='Заметка пока пуста. Нажмите «Редактировать», чтобы начать.';surface.append(hint);
    }
    updateSummary();
  }
  function renderTable(node,block){
    const table=document.createElement('table');
    for(const [r,row] of block.rows.entries()){
      const tr=table.insertRow();
      for(const [c,value] of row.entries()){
        const td=tr.insertCell();
        if(preview)td.textContent=value;
        else{
          const input=document.createElement('textarea');input.value=value;input.rows=2;
          input.maxLength=12000;input.setAttribute('aria-label','Строка '+(r+1)+', столбец '+(c+1));
          input.oninput=()=>{
            const current=blocks.find(item=>item.id===block.id);
            const rows=current.rows.map(row=>row.slice());rows[r][c]=input.value;
            if(!applyBlock({...current,rows},{typing:true}))input.value=current.rows[r][c];
          };
          td.append(input);
        }
      }
    }
    const scroll=document.createElement('div');scroll.className='note-table-scroll';scroll.append(table);node.append(scroll);
    if(!preview)node.insertAdjacentHTML('beforeend','<div class="table-tools">'+
      button('row+','＋ Строка')+button('row-','− Строка')+button('col+','＋ Столбец')+button('col-','− Столбец')+'</div>');
  }
  function renderChecks(node,block){
    for(const [index,item] of block.items.entries()){
      const row=document.createElement('label');row.className='note-check';
      const check=document.createElement('input');check.type='checkbox';check.checked=item.checked;check.disabled=preview;
      check.setAttribute('aria-label','Выполнено, пункт '+(index+1));row.append(check);
      const input=document.createElement(preview?'span':'input');
      if(preview)input.textContent=item.text;
      else{
        input.type='text';input.value=item.text;input.maxLength=10000;input.placeholder='Пункт списка';input.setAttribute('aria-label','Пункт '+(index+1));
        const update=event=>{
          const current=blocks.find(b=>b.id===block.id);
          const items=current.items.map((prev,i)=>i===index?{checked:check.checked,text:input.value}:prev);
          if(!applyBlock({...current,items},{typing:event.type==='input'})){
            input.value=current.items[index].text;check.checked=current.items[index].checked;
          }
        };
        input.oninput=update;check.onchange=update;
      }
      row.append(input);node.append(row);
      if(!preview)row.insertAdjacentHTML('beforeend','<button type="button" data-format="check-:'+index+'" aria-label="Удалить пункт">×</button>');
    }
    if(!preview)node.insertAdjacentHTML('beforeend',button('check+','＋ Пункт'));
  }
  function focusEnd(element){
    active=element;element.focus();
    const range=document.createRange();range.selectNodeContents(element);range.collapse(false);
    restore(range);
  }
  function restore(range){
    const current=getSelection();current.removeAllRanges();current.addRange(range);selection=range.cloneRange();
  }
  function activeRange(){
    if(!active?.isConnected){
      const first=surface.querySelector('.rich-note[contenteditable]');
      if(!first){addBlock('text');return null;}
      focusEnd(first);
    }
    if(!selection||!active.contains(selection.commonAncestorContainer))focusEnd(active);
    else{const saved=selection.cloneRange();active.focus({preventScroll:true});restore(saved);}
    return selection?.cloneRange();
  }
  function writeRich(element,typing=false){
    element.dataset.empty=String(!element.textContent.trim());
    const block=blocks.find(b=>b.id===element.closest('[data-block]').dataset.block);
    if(!block)return false;
    return applyBlock({...block,html:element.innerHTML.replace(/\u200b/g,'')},{typing});
  }
  function insert(text){
    const range=activeRange();
    if(!range)return;
    range.deleteContents();
    const fragment=document.createDocumentFragment();
    const lines=text.split(/\r?\n/);
    lines.forEach((line,i)=>{if(i)fragment.append(document.createElement('br'));fragment.append(document.createTextNode(line));});
    const end=fragment.lastChild;
    range.insertNode(fragment);range.setStartAfter(end);range.collapse(true);restore(range);
    writeRich(active);
  }
  function addBlock(type){
    if(!Object.hasOwn(types,type))return;
    const block=makeBlock(type,initial[type]||'');
    const index=blocks.findIndex(b=>b.id===active?.closest('[data-block]')?.dataset.block);
    const next=blocks.slice();next.splice(index<0?next.length:index+1,0,block);
    if(save(next,{rebuild:true}))surface.querySelector('[data-block="'+block.id+'"]')?.scrollIntoView({block:'nearest'});
  }
  async function contextual(cmd,target){
    const id=target.closest('[data-block]')?.dataset.block;
    const index=blocks.findIndex(b=>b.id===id);
    if(index<0)return;
    const block=blocks[index],next=blocks.slice();
    if(cmd==='up'||cmd==='down'){
      const pos=index+(cmd==='up'?-1:1);
      if(pos<0||pos>=next.length)return;
      [next[pos],next[index]]=[next[index],next[pos]];
    }else if(cmd==='duplicate')next.splice(index+1,0,{...structuredClone(block),id:uid()});
    else if(cmd==='remove')next.splice(index,1);
    else if(block.type==='table'){
      const rows=block.rows.map(row=>row.slice());
      if(cmd==='row+'&&rows.length<30)rows.push(rows[0].map(()=>''));
      if(cmd==='row-'&&rows.length>1){if(rows.at(-1).some(Boolean)&&!await confirmAction('Удалить последнюю строку с текстом?'))return;rows.pop();}
      if(cmd==='col+'&&rows[0].length<12)rows.forEach(row=>row.push(''));
      if(cmd==='col-'&&rows[0].length>1){if(rows.some(row=>row.at(-1))&&!await confirmAction('Удалить последний столбец с текстом?'))return;rows.forEach(row=>row.pop());}
      next[index]={...block,rows};
    }else if(block.type==='check'){
      const items=block.items.slice();
      if(cmd==='check+'&&items.length<100)items.push({text:'',checked:false});
      if(cmd.startsWith('check-:'))items.splice(Number(cmd.split(':')[1]),1);
      next[index]={...block,items:items.length?items:[{text:'',checked:false}]};
    }
    if(!next.length)next.push(makeBlock());
    save(next,{rebuild:true});
  }
  const elementFor=range=>range.startContainer.nodeType===1?range.startContainer:range.startContainer.parentElement;
  async function format(cmd){
    if(cmd==='undo'||cmd==='redo'){moveHistory(cmd==='redo');return;}
    if(cmd.startsWith('block:')){addBlock(cmd.slice(6));return;}
    const range=activeRange();
    if(!range)return;
    const start=elementFor(range);
    const line=start.closest('p,div,h1,h2,h3,blockquote,li');
    if(cmd.startsWith('tag:')||cmd==='bullet'||cmd==='ordered'){
      const type=cmd.startsWith('tag:')?cmd.slice(4):cmd==='bullet'?'ul':'ol';
      const replacement=document.createElement(type);
      const content=type==='ul'||type==='ol'?replacement.appendChild(document.createElement('li')):replacement;
      if(line&&line!==active&&line.tagName!=='LI'){
        content.append(...line.childNodes);line.replaceWith(replacement);
      }else if(type==='ul'||type==='ol'){
        const existing=start.closest('li');
        if(existing){
          const old=existing.parentElement;
          replacement.append(...old.children);old.replaceWith(replacement);
        }else{content.append(...active.childNodes);active.append(replacement);}
      }else{content.append(...active.childNodes);active.append(replacement);}
      if(!content.hasChildNodes())content.append(document.createElement('br'));
      const cursor=document.createRange();cursor.selectNodeContents(content);cursor.collapse(false);restore(cursor);
    }else if(cmd==='nested'||cmd==='outdent'){
      const item=start.closest('li');
      if(item&&cmd==='nested'&&item.previousElementSibling){
        const type=item.parentElement.tagName.toLowerCase();
        const previous=item.previousElementSibling;
        const nested=previous.querySelector(':scope > '+type)||previous.appendChild(document.createElement(type));
        nested.append(item);restore(range);
      }else if(item&&cmd==='outdent'&&item.parentElement.parentElement.closest('li')){
        const list=item.parentElement,parent=list.parentElement.closest('li');
        parent.after(item);if(!list.children.length)list.remove();restore(range);
      }else{
        const target=line===active||!line?wrapBlock():line;
        const current=parseInt(target.style.marginInlineStart,10)||0;
        const next=Math.min(3,Math.max(0,current+(cmd==='nested'?1:-1)));
        target.style.marginInlineStart=next?next+'em':'';
      }
    }else if(cmd.startsWith('align:')){
      const target=line===active||!line?wrapBlock():line;
      target.style.textAlign=cmd.slice(6);
    }else{
      const [name,value]=cmd.split(/:(.*)/s);
      if(cmd==='clear'&&range.collapsed){
        const node=start.closest('strong,b,em,i,u,s,sup,sub,span,a');
        if(node&&active.contains(node)){node.replaceWith(...node.childNodes);restore(range);}
      }else if(cmd==='clear'){const text=range.toString();range.deleteContents();const node=document.createTextNode(text);range.insertNode(node);range.selectNodeContents(node);restore(range);}
      else{
        const wrapper=document.createElement(name==='color'||name==='highlight'?'span':name==='link'?'a':name);
        if(name==='link'){
          const value=await decision('Адрес ссылки',{title:'Добавить ссылку',input:'https://',accept:'Вставить'});
          const href=safeLink(value);
          if(!href){if(value)notify('Укажите ссылку HTTP, HTTPS или mailto.');return;}
          wrapper.href=href;
          if(range.collapsed)wrapper.textContent=href;
        }else if(name==='color')wrapper.style.color=value;
        else if(name==='highlight')wrapper.style.backgroundColor=value;
        const existing=start.closest(wrapper.tagName.toLowerCase());
        if(existing&&active.contains(existing)&&existing.textContent===range.toString()&&['strong','em','u','s','sup','sub'].includes(name)){
          const first=existing.firstChild,last=existing.lastChild;
          existing.replaceWith(...existing.childNodes);range.setStartBefore(first);range.setEndAfter(last);restore(range);
        }else{
          if(!range.collapsed)wrapper.append(range.extractContents());
          if(!wrapper.hasChildNodes())wrapper.textContent='\u200b';
          range.insertNode(wrapper);range.selectNodeContents(wrapper);
          if(wrapper.textContent==='\u200b')range.collapse(false);
          restore(range);
        }
      }
    }
    writeRich(active);updateActiveTools();
  }
  function wrapBlock(){
    const wrapper=document.createElement('div');wrapper.append(...active.childNodes);active.append(wrapper);return wrapper;
  }
  function updateActiveTools(){
    const node=selection?elementFor(selection):null;
    const style=tools?.querySelector('.composer-menu .fold-trigger');
    if(style)style.textContent=node?.closest('h1,h2,h3')?.tagName||'Aa';
    for(const [name,selector] of Object.entries({strong:'strong,b',em:'em,i',u:'u',s:'s,strike',sup:'sup',sub:'sub'})){
      root.querySelector('[data-format="'+name+'"]')?.setAttribute('aria-pressed',node&&active?.contains(node)&&node.closest(selector)?'true':'false');
    }
  }
  function capture(){
    const sel=getSelection();
    if(!sel?.rangeCount)return;
    const range=sel.getRangeAt(0),element=elementFor(range).closest('.rich-note[contenteditable]');
    if(element&&surface.contains(element)&&element.contains(range.commonAncestorContainer)){
      active=element;selection=range.cloneRange();updateActiveTools();
    }
  }
  function symbolGroups(){
    const group=root.querySelector('.symbol-favorites');
    if(!group)return;
    const key=root.querySelector('[data-music-category]').value;
    const q=root.querySelector('[data-music-search]').value.trim().toLowerCase();
    const all=Object.values(music).flat(),labels=new Map(all.map(item=>[item.split(' ')[0],item]));
    const entries=q?all.filter(item=>item.toLowerCase().includes(q)):key==='Избранное'?favorites:key==='Недавние'?recent:music[key];
    group.innerHTML=entries.map(item=>{
      const code=item.split(' ')[0],full=labels.get(code)||code,label=full.slice(code.length).trim()||code;
      return '<div class="symbol-entry"><button type="button" data-symbol="'+escape(code)+'" title="'+escape(label)+'"><b>'+escape(code)+'</b><small>'+escape(label)+'</small></button>'+
        '<button type="button" data-star="'+escape(code)+'" aria-label="Избранное · '+escape(label)+'" aria-pressed="'+favorites.includes(code)+'">'+(favorites.includes(code)?'★':'☆')+'</button></div>';
    }).join('')||'<p class="meta">Символов пока нет.</p>';
  }
  root.addEventListener('pointerdown',event=>{
    capture();
    if(event.target.closest('[data-format],[data-symbol]'))event.preventDefault();
  });
  root.addEventListener('focusin',capture);
  root.addEventListener('keyup',capture);
  root.addEventListener('pointerup',capture);
  root.addEventListener('compositionstart',()=>{composing=true;});
  root.addEventListener('compositionend',event=>{
    composing=false;
    if(event.target.matches('.rich-note')){capture();writeRich(event.target,true);}
  });
  root.addEventListener('input',event=>{
    if(event.target.matches('[data-music-search],[data-music-category]')){symbolGroups();return;}
    if(event.target.matches('[data-note-find]')){updateSummary();return;}
    if(!composing&&!event.isComposing&&event.target.matches('.rich-note')){capture();writeRich(event.target,true);}
  });
  surface.addEventListener('click',event=>{if(!preview&&event.target===surface){const el=surface.querySelector('.note-block:last-child .rich-note');if(el)focusEnd(el);else addBlock('text');}});
  root.addEventListener('paste',event=>{
    if(!event.target.closest('.rich-note[contenteditable]'))return;
    event.preventDefault();capture();insert(event.clipboardData.getData('text/plain'));
  });
  root.addEventListener('drop',event=>{if(event.target.closest('.rich-note[contenteditable]'))event.preventDefault();});
  root.addEventListener('click',event=>{
    const target=event.target.closest('button');
    if(!target)return;
    if(target.hasAttribute('data-jump')){
      const item=[...surface.children].find(n=>n.dataset.block===target.dataset.jump);
      const heading=item?.querySelectorAll('.rich-note :is(h1,h2,h3)')[Number(target.dataset.heading)];
      (heading||item)?.scrollIntoView({block:'center'});return;
    }
    if(preview)return;
    const command=target.dataset.format;
    if(command){
      if(target.closest('[data-block]'))contextual(command,target);else format(command);
      const menu=target.closest('.composer-menu');if(menu)menu.removeAttribute('open');
    }
    if(target.dataset.symbol){
      lastSymbol=target.dataset.symbol;
      insert(lastSymbol);recent=[lastSymbol,...recent.filter(s=>s!==lastSymbol)].slice(0,12);
      remember('lad-note-symbol-recent',recent);symbolGroups();root.querySelector('.music-panel')?.removeAttribute('open');
    }
    if(target.hasAttribute('data-picker-close')){target.closest('lad-fold').removeAttribute('open');root.querySelector('.music-panel .fold-trigger').focus();}
    if(target.hasAttribute('data-star')){
      lastSymbol=target.dataset.star;
      if(!lastSymbol){notify('Сначала вставьте символ.');return;}
      favorites=favorites.includes(lastSymbol)?favorites.filter(s=>s!==lastSymbol):[...favorites,lastSymbol].slice(-20);
      remember('lad-note-symbol-favorites',favorites);symbolGroups();
    }
  });
  root.addEventListener('keydown',event=>{
    if(preview||event.isComposing||!(event.ctrlKey||event.metaKey))return;
    const editingText=Boolean(event.target.closest('.rich-note'));
    if(!editingText&&!event.target.closest('[data-block]'))return;
    const key=event.key.toLowerCase();
    const shortcuts={b:'strong',i:'em',u:'u',z:event.shiftKey?'redo':'undo',y:'redo'};
    if(shortcuts[key]&&(editingText||key==='z'||key==='y')){event.preventDefault();capture();format(shortcuts[key]);}
  });
  renderBlocks();symbolGroups();
  return {focus:()=>{const element=surface.querySelector('.rich-note[contenteditable]');if(element)focusEnd(element);},
    text:()=>warning.textContent.startsWith('Достигнут')&&!warning.hidden?Array.from(surface.children,(node,i)=>node.querySelector('.rich-note')?.innerText??plainBody([blocks[i]])).join('\n'):plainBody(blocks),
    hasOversize:()=>!warning.hidden&&warning.textContent.startsWith('Достигнут')};
}
