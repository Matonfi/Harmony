export const prefix='LAD-NOTE/1\n';
export const bodyLimit=790000;
export const bodyBytes=value=>new TextEncoder().encode(value).length;
export const colors=['#252436','#5948b3','#a22b3d','#236c51','#195d99','#fff2a9','#eeeafb'];
const tags=new Set('p div h1 h2 h3 blockquote ul ol li br strong b em i u s strike sup sub a span'.split(' '));
const blockTypes=new Set(['text','heading','list','quote','callout','check','table','rule','staff']);
export const durations=['w','h','q','8','16','32'];
export const clefs={treble:'Скрипичный',bass:'Басовый',alto:'Альтовый',tenor:'Теноровый'};
export const accidentals={'':'Без знака','#':'Диез','b':'Бемоль','n':'Бекар','##':'Дубль-диез','bb':'Дубль-бемоль'};
export const uid=()=>crypto.randomUUID();
export const escape=value=>String(value??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
export function safeLink(value){
  try{const url=new URL(value);return ['https:','http:','mailto:'].includes(url.protocol)?url.href:'';}
  catch{return '';}
}

export function cleanHtml(html){
  const source=document.createElement('template');
  const target=document.createElement('div');
  source.innerHTML=html;
  function append(node,parent){
    if(node.nodeType===Node.TEXT_NODE){parent.append(document.createTextNode(node.data));return;}
    if(node.nodeType!==Node.ELEMENT_NODE)return;
    const name=node.localName;
    if(['script','style','svg','math','iframe','object','template','noscript'].includes(name))return;
    let dest=parent;
    if(tags.has(name)){
      dest=document.createElement(name);
      if(name==='a'){
        const href=safeLink(node.getAttribute('href'));
        if(href){dest.href=href;dest.rel='noopener noreferrer';dest.target='_blank';}
      }
      for(const key of ['color','backgroundColor']){
        const color=node.style[key];
        if(colors.some(hex=>{
          const sample=document.createElement('span');sample.style[key]=hex;return sample.style[key]===color;
        }))dest.style[key]=color;
      }
      if(['left','center','right'].includes(node.style.textAlign))dest.style.textAlign=node.style.textAlign;
      if(['1em','2em','3em'].includes(node.style.marginInlineStart))dest.style.marginInlineStart=node.style.marginInlineStart;
      parent.append(dest);
    }
    for(const child of node.childNodes)append(child,dest);
  }
  for(const child of source.content.childNodes)append(child,target);
  return target.innerHTML;
}

export function makeBlock(type='text',html=''){
  const block={id:uid(),type};
  if(type==='staff')return {...block,clef:'treble',key:0,beats:4,beatUnit:4,measures:2,caption:'',notes:[],labels:{}};
  if(type==='table')return {...block,rows:[['',''],['','']]};
  if(type==='check')return {...block,items:[{text:'',checked:false}]};
  return type==='rule'?block:{...block,html};
}
const str=(s,max)=>typeof s==='string'&&s.length<=max;
const int=(v,lo,hi)=>Number.isInteger(v)&&v>=lo&&v<=hi;
const requireValid=(condition)=>{if(!condition)throw Error('Повреждённое содержимое заметки');};
function validateBlock(block){
  requireValid(block&&str(block.id,100)&&blockTypes.has(block.type));
  if(block.type==='staff'){
    const {clef,key,beats,beatUnit,measures,caption,notes,labels}=block;
    requireValid(Object.hasOwn(clefs,clef)&&int(key,-7,7)&&int(beats,1,12)&&[2,4,8,16].includes(beatUnit)&&int(measures,1,8)&&str(caption,2000)&&Array.isArray(notes)&&notes.length<=1024);
    const ids=new Set();
    for(const n of notes){
      requireValid(n&&str(n.id,100)&&!ids.has(n.id)&&int(n.measure,0,7)&&typeof n.tick==='number'&&int(n.tick*2,0,1534)&&int(n.pitch,-20,76)&&durations.includes(n.duration)&&typeof n.dot==='boolean'&&typeof n.rest==='boolean'&&Object.hasOwn(accidentals,n.acc));
      ids.add(n.id);
    }
    requireValid(labels&&typeof labels==='object'&&!Array.isArray(labels)&&Object.entries(labels).every(([k,v])=>/^[0-7]:\d{1,3}(?:\.5)?$/.test(k)&&str(v,80)));
    return {id:block.id,type:block.type,clef,key,beats,beatUnit,measures,caption,
      notes:notes.map(({id,measure,tick,pitch,duration,dot,rest,acc})=>({id,measure,tick,pitch,duration,dot,rest,acc})),labels:{...labels}};
  }
  if(block.type==='table'){
    requireValid(Array.isArray(block.rows)&&int(block.rows.length,1,30));
    const width=block.rows[0]?.length;
    requireValid(int(width,1,12)&&block.rows.every(row=>Array.isArray(row)&&row.length===width&&row.every(cell=>str(cell,12000))));
    return {id:block.id,type:block.type,rows:block.rows};
  }
  if(block.type==='check'){
    requireValid(Array.isArray(block.items)&&int(block.items.length,1,100)&&block.items.every(i=>i&&str(i.text,10000)&&typeof i.checked==='boolean'));
    return {id:block.id,type:block.type,items:block.items.map(({text,checked})=>({text,checked}))};
  }
  if(block.type==='rule')return {id:block.id,type:block.type};
  requireValid(str(block.html,800000));
  return {id:block.id,type:block.type,html:cleanHtml(block.html)};
}
function legacy(text){
  const inline=s=>escape(s).replace(/\*\*(.+?)\*\*/g,'<strong>$1</strong>').replace(/(?<!\*)\*([^*\n]+)\*(?!\*)/g,'<em>$1</em>');
  const blocks=[];
  let list=null;
  for(const line of text.split(/\r?\n/)){
    const bullet=/^([-*]|\d+\.)\s+(.+)$/.exec(line);
    if(bullet){
      const tag=/\d/.test(bullet[1])?'ol':'ul';
      if(list?.tag!==tag){list={tag,items:[]};blocks.push(list);}
      list.items.push('<li>'+inline(bullet[2])+'</li>');continue;
    }
    list=null;
    const heading=/^(#{1,3}) (.*)$/.exec(line);
    if(heading){const tag='h'+heading[1].length;blocks.push(makeBlock('heading','<'+tag+'>'+inline(heading[2])+'</'+tag+'>'));}
    else if(line.startsWith('> '))blocks.push(makeBlock('quote','<blockquote>'+inline(line.slice(2))+'</blockquote>'));
    else blocks.push(makeBlock('text','<p>'+inline(line)+'</p>'));
  }
  return blocks.map(b=>b.tag?makeBlock('list','<'+b.tag+'>'+b.items.join('')+'</'+b.tag+'>'):b);
}
export function decodeBody(body){
  const raw=String(body??'');
  if(!raw.startsWith('LAD-NOTE/'))return {blocks:legacy(raw),legacy:true};
  try{
    requireValid(raw.startsWith(prefix));
    const value=JSON.parse(raw.slice(prefix.length));
    requireValid(value&&Array.isArray(value.blocks)&&int(value.blocks.length,1,500));
    const blocks=value.blocks.map(validateBlock);
    requireValid(new Set(blocks.map(b=>b.id)).size===blocks.length);
    return {blocks,legacy:false};
  }catch{return {blocks:[],error:true,raw};}
}
export function encodeBody(blocks){
  const value=prefix+JSON.stringify({blocks:blocks.map(validateBlock)});
  if(blocks.length>500||bodyBytes(value)>bodyLimit)throw Error('Достигнут лимит заметки. Скачайте копию или разделите материал.');
  return value;
}
export function plainBody(value){
  const decoded=typeof value==='string'?decodeBody(value):{blocks:value};
  if(decoded.error)return 'Содержимое требует совместимой версии редактора';
  return decoded.blocks.map(block=>{
    if(block.type==='staff')return ['Нотный пример',block.caption,...Object.values(block.labels),
      ...block.notes.filter(n=>!n.rest).map(n=>['До','Ре','Ми','Фа','Соль','Ля','Си'][(n.pitch%7+7)%7]+
        ({'#':'♯',b:'♭',n:'♮','##':'𝄪',bb:'𝄫','':''}[n.acc])+Math.floor(n.pitch/7))].filter(Boolean).join(' · ');
    if(block.type==='table')return block.rows.map(row=>row.join(' | ')).join('\n');
    if(block.type==='check')return block.items.map(i=>(i.checked?'✓ ':'☐ ')+i.text).join('\n');
    if(block.type==='rule')return '—';
    const template=document.createElement('template');
    template.innerHTML=block.html.replace(/<\/(?:p|li|div|h[1-3]|blockquote)>|<br\s*\/?>/g,'\n$&');
    return template.content.textContent.trim();
  }).join('\n');
}
export function markdownBody(body){
  const decoded=decodeBody(body);
  if(decoded.error)return null;
  const markup=s=>s.replace(/[\\`*_{}\[\]()#+.!>|-]/g,'\\$&');
  function write(node){
    if(node.nodeType===Node.TEXT_NODE)return markup(node.data);
    const text=[...node.childNodes].map(write).join('');
    switch(node.localName){
      case 'h1':case 'h2':case 'h3':return '#'.repeat(Number(node.localName[1]))+' '+text+'\n\n';
      case 'strong':case 'b':return '**'+text+'**';
      case 'em':case 'i':return '*'+text+'*';
      case 'strike':case 's':return '~~'+text+'~~';
      case 'blockquote':return text.trim().split('\n').map(line=>'> '+line).join('\n')+'\n\n';
      case 'a':return node.hasAttribute('href')?'['+text+'](<'+node.href.replace(/>/g,'%3E')+'>)':text;
      case 'li':return (node.parentElement.localName==='ol'?'1. ':'- ')+text.trimEnd()+'\n';
      case 'br':return '\n';
      case 'p':case 'div':case 'ol':case 'ul':return text+'\n';
      default:return text;
    }
  }
  return decoded.blocks.map(block=>{
    if(block.type==='staff')return '> Нотный пример'+(block.caption?' — '+markup(block.caption):'')+
      '. Для редактируемых нот используйте резервную копию JSON.';
    if(block.type==='rule')return '---';
    if(block.type==='check')return block.items.map(item=>'- ['+(item.checked?'x':' ')+'] '+markup(item.text)).join('\n');
    if(block.type==='table'){
      const render=row=>'| '+row.map(cell=>markup(cell).replace(/\r?\n/g,' ')).join(' | ')+' |';
      return [render(block.rows[0]),render(block.rows[0].map(()=> '---')).replace(/\\-/g,'-'),...block.rows.slice(1).map(render)].join('\n');
    }
    const template=document.createElement('template');template.innerHTML=block.html;
    const text=write(template.content).trim();
    return block.type==='callout'?'> '+text.replace(/\n/g,'\n> '):text;
  }).join('\n\n');
}
export function noteHasStaff(body){
  return body?.startsWith(prefix)&&decodeBody(body).blocks.some(block=>block.type==='staff');
}
export const templates={
  blank:['Обычная заметка',''],lecture:['Конспект лекции','Основные понятия|Примеры|Что повторить'],
  analysis:['Анализ произведения','Форма|Тематический материал|Выводы'],
  harmony:['Гармонический анализ','Тональный план|Функции|Каденции'],
  score:['Нотная заметка',''],practice:['Самостоятельная работа','Цель|Ход работы|Результат'],
  questions:['Вопросы преподавателю','Вопросы|Ответы']
};
export function blocksFor(template){
  if(template==='score')return [makeBlock('staff'),makeBlock()];
  const headings=templates[template]?.[1];
  return headings?headings.split('|').flatMap(title=>[makeBlock('heading','<h2>'+escape(title)+'</h2>'),makeBlock()]):[makeBlock()];
}
