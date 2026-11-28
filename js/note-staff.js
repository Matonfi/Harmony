import {accidentals,clefs,durations,escape,uid} from './note-content.js';
import {glyphs} from './music-glyphs.js';

const base={treble:30,bass:18,alto:24,tenor:22};
const signs={'#':'sharp',b:'flat',n:'natural','##':'doubleSharp',bb:'doubleFlat'};
const durationNames=['Целая','Половинная','Четвертная','Восьмая','Шестнадцатая','Тридцать вторая'];
const letterNames=['До','Ре','Ми','Фа','Соль','Ля','Си'];
const yBottom=112,step=5,barWidth=224,barStart=158,staffHeight=208;
const scale=0.04;
export const noteLength=n=>64/2**durations.indexOf(n.duration)*(n.dot?1.5:1);
export const measureLength=b=>b.beats*64/b.beatUnit;

function glyph(name,x,y){
  return '<path d="'+glyphs[name]+'" transform="translate('+x+' '+y+') scale('+scale+' '+(-scale)+')" fill="currentColor"/>';
}
function line(x,y,x2,y2,width=1){
  return '<line x1="'+x+'" y1="'+y+'" x2="'+x2+'" y2="'+y2+'" stroke="currentColor" stroke-width="'+width+'"/>';
}
const yFor=(block,pitch)=>yBottom-(pitch-base[block.clef])*step;
const lane=tick=>Math.max(0,tick);
const xFor=(block,measure,tick)=>barStart+measure*barWidth+16+Math.min(190,lane(tick)/measureLength(block)*185);
const noteLabel=pitch=>letterNames[(pitch%7+7)%7]+Math.floor(pitch/7);
const pitchClamp=p=>Math.max(12,Math.min(57,p));
function keyPitches(block){
  const sharp={treble:[38,35,39,36,33,37,34],bass:[24,21,25,22,26,23,27],alto:[31,28,32,29,26,30,27],tenor:[31,28,25,29,26,30,27]};
  const flat={treble:[34,37,33,36,32,35,31],bass:[20,23,19,22,25,21,24],alto:[27,30,26,29,25,28,24],tenor:[27,30,26,29,25,28,24]};
  return (block.key>0?sharp:flat)[block.clef].slice(0,Math.abs(block.key));
}
function rhythmicPositions(block,measure){
  const groups=new Map();
  for(const note of block.notes){
    if(note.measure!==measure)continue;
    const group=groups.get(note.tick)||[];
    group.push(note);groups.set(note.tick,group);
  }
  return [...groups.entries()].sort(([a],[b])=>a-b);
}
export function measureStatus(block,measure){
  let end=0,overflow=false,gap=false;
  const limit=measureLength(block);
  for(const [tick,notes] of rhythmicPositions(block,measure)){
    if(tick>end)gap=true;
    if(tick<end)overflow=true;
    end=Math.max(end,tick+Math.max(...notes.map(noteLength)));
  }
  if(end>limit||overflow)return 'Переполнен или есть пересечение';
  return end<limit||gap?'Не заполнен':'Заполнен';
}
function renderPosition(block,measure,tick,notes,selected){
  const x=xFor(block,measure,tick),pitched=notes.filter(n=>!n.rest).sort((a,b)=>a.pitch-b.pitch);
  const ys=pitched.map(n=>yFor(block,n.pitch));
  const down=ys.length&&ys.reduce((sum,y)=>sum+y,0)/ys.length<yBottom-20;
  const anyStem=pitched.find(n=>n.duration!=='w');
  let html='';
  let previous=-Infinity,offset=0,accidentalColumn=0;
  for(const note of pitched){
    offset=note.pitch-previous===1?(offset?0:6):0;
    previous=note.pitch;
    const xx=x+offset,y=yFor(block,note.pitch);
    html+='<g data-note="'+escape(note.id)+'" color="'+(note.id===selected?'#5948b3':'#252436')+'">';
    for(let ledger=yBottom+10;ledger<=y;ledger+=10)html+=line(xx-4,ledger,xx+15,ledger);
    for(let ledger=yBottom-50;ledger>=y;ledger-=10)html+=line(xx-4,ledger,xx+15,ledger);
    if(note.acc)html+=glyph(signs[note.acc],x-13-8*accidentalColumn++,y);
    html+=glyph(note.duration==='w'?'headWhole':note.duration==='h'?'headHalf':'headBlack',xx,y);
    if(note.dot)html+='<circle cx="'+(xx+14)+'" cy="'+(y-2)+'" r="1.7" fill="currentColor"/>';
    html+='<rect x="'+(xx-4)+'" y="'+(y-5)+'" width="21" height="10" fill="transparent"/></g>';
  }
  if(anyStem){
    const xx=x+(down?1:11),y=down?Math.min(...ys):Math.max(...ys);
    const end=down?Math.max(...ys)+31:Math.min(...ys)-31;
    html+=line(xx,y,xx,end,1.25);
    if(['8','16','32'].includes(anyStem.duration))html+=glyph('flag'+anyStem.duration+(down?'Down':'Up'),xx,end);
  }
  for(const note of notes.filter(n=>n.rest)){
    const y=note.duration==='w'?yBottom-30:yBottom-20;
    html+='<g data-note="'+escape(note.id)+'" color="'+(note.id===selected?'#5948b3':'#252436')+'">'+
      glyph('rest'+note.duration,x,y)+(note.dot?'<circle cx="'+(x+13)+'" cy="'+(y-2)+'" r="1.7" fill="currentColor"/>':'')+
      '<rect x="'+(x-4)+'" y="'+(y-13)+'" width="22" height="26" fill="transparent"/></g>';
  }
  const label=block.labels[measure+':'+tick];
  if(label)html+='<text x="'+x+'" y="194" font-family="sans-serif" font-size="13" fill="#5948b3">'+escape(label)+'</text>';
  return html;
}
export function renderStaff(block,selected=''){
  const width=barStart+block.measures*barWidth+8;
  const pitches=block.notes.filter(note=>!note.rest).map(note=>yFor(block,note.pitch));
  const top=Math.min(0,...pitches.map(y=>y-43));
  const height=Math.max(staffHeight,...pitches.map(y=>y+43))-top;
  let svg='<svg class="music-staff" xmlns="http://www.w3.org/2000/svg" viewBox="0 '+top+' '+width+' '+height+
    '" width="'+width+'" height="'+height+'" role="img" aria-label="'+escape(block.caption||'Нотный стан')+'" color="#252436"><title>'+escape(block.caption||'Нотный стан')+'</title>'+
    '<rect y="'+top+'" width="'+width+'" height="'+height+'" fill="#fff"/>';
  for(let i=0;i<5;i++)svg+=line(8,yBottom-i*10,width-8,yBottom-i*10);
  for(let m=0;m<=block.measures;m++)svg+=line(m?barStart+m*barWidth:8,yBottom-40,m?barStart+m*barWidth:8,yBottom);
  svg+=glyph(block.clef==='treble'?'gClef':block.clef==='bass'?'fClef':'cClef',16,
    yBottom-({treble:10,bass:30,alto:20,tenor:30}[block.clef]));
  const key=keyPitches(block);
  key.forEach((pitch,index)=>{svg+=glyph(block.key>0?'sharp':'flat',53+index*11,yFor(block,pitch));});
  const timeX=64+11*key.length;
  svg+='<text fill="currentColor" x="'+timeX+'" y="'+(yBottom-22)+'" font-family="serif" font-weight="bold" font-size="19">'+block.beats+
    '</text><text fill="currentColor" x="'+timeX+'" y="'+(yBottom-2)+'" font-family="serif" font-weight="bold" font-size="19">'+block.beatUnit+'</text>';
  for(let measure=0;measure<block.measures;measure++){
    for(const [tick,notes] of rhythmicPositions(block,measure))svg+=renderPosition(block,measure,tick,notes,selected);
  }
  return svg+'</svg>';
}

const options=(items,current)=>items.map(([value,label])=>'<option value="'+escape(value)+'"'+(String(value)===String(current)?' selected':'')+'>'+escape(label)+'</option>').join('');
const select=(name,items,value)=>'<select data-field="'+name+'">'+options(items,value)+'</select>';
const number=(name,value,min,max)=>'<input type="number" data-field="'+name+'" value="'+value+'" min="'+min+'" max="'+max+'">';
const button=(action,label)=>'<button type="button" class="button compact" data-staff="'+action+'">'+label+'</button>';

export function staffControls(block){
  return '<lad-fold class="staff-editor"><button type="button" class="fold-trigger">Инструменты нотации</button><div>'+
    '<lad-fold class="staff-settings"><button type="button" class="fold-trigger" aria-expanded="false">Ключ, тональность, размер и такты</button><div class="staff-fields">'+
    '<label>Ключ'+select('clef',Object.entries(clefs),block.clef)+'</label>'+
    '<label>Ключевые знаки'+select('key',Array.from({length:15},(_,i)=>[i-7,i===7?'До мажор / ля минор':i<7?7-i+' ♭':i-7+' ♯']),block.key)+'</label>'+
    '<label>Доли'+number('beats',block.beats,1,12)+'</label><label>Единица доли'+select('beatUnit',[2,4,8,16].map(n=>[n,n]),block.beatUnit)+'</label>'+
    '<label>Такты'+number('measures',block.measures,1,8)+'</label></div></lad-fold>'+
    '<label class="staff-caption">Подпись<input type="text" data-field="caption" maxlength="2000" value="'+escape(block.caption)+'"></label>'+
    '<div class="staff-fields staff-note-controls">'+
    '<label>Длительность'+select('duration',durations.map((d,i)=>[d,durationNames[i]]),'q')+'</label>'+
    '<label>Альтерация'+select('acc',Object.entries(accidentals),'')+'</label>'+
    '<label>Такт'+number('measure',1,1,block.measures)+'</label><label>Позиция, 1/128'+number('tick',0,0,measureLength(block)*2-1)+'</label>'+
    '<label>Высота'+select('pitch',Array.from({length:46},(_,i)=>[i+12,noteLabel(i+12)]),32)+'</label>'+
    '<label class="staff-check"><input type="checkbox" data-field="dot">С точкой</label><label class="staff-check"><input type="checkbox" data-field="rest">Пауза</label>'+
    '<label class="staff-check"><input type="checkbox" data-field="chord">Добавлять в аккорд</label>'+
    '<label>Функция или ступень<input data-field="label" maxlength="80" placeholder="T, V₇, D7"></label></div>'+
    '<div class="staff-actions">'+button('add','Добавить ноту')+button('edit','Изменить выбранную')+button('copy','Дублировать')+
      button('remove','Удалить выбранную')+button('label','Подписать позицию')+button('svg','Экспорт SVG')+'</div>'+
    '<p class="meta">Нажмите на стан или выберите высоту и позицию. Режим аккорда сохраняет текущую ритмическую позицию.</p></div></lad-fold>';
}

export function bindStaff(node,block,commit,download){
  const output=node.querySelector('.staff-output');
  const field=key=>node.querySelector('[data-field="'+key+'"]');
  const editing=Boolean(field('measure'));
  let selected='';
  function repaint(){
    output.innerHTML=renderStaff(block,selected);
    const rhythm=node.querySelector('.staff-rhythm');
    if(rhythm)rhythm.textContent=Array.from({length:block.measures},(_,i)=>'Такт '+(i+1)+': '+measureStatus(block,i)).join(' · ');
    if(editing){
      field('measure').max=block.measures;
      field('tick').max=measureLength(block)*2-1;
      for(const key of ['edit','copy','remove'])node.querySelector('[data-staff="'+key+'"]').disabled=!selected;
    }
  }
  function pick(note){
    selected=note?.id||'';
    if(note)for(const k of ['measure','tick','pitch','duration','acc','dot','rest']){
      const input=field(k);
      if(input.type==='checkbox')input.checked=note[k];
      else input.value=k==='measure'?note[k]+1:k==='tick'?note[k]*2:note[k];
    }
    repaint();
  }
  function readNote(){
    const measure=Number(field('measure').value)-1,tick=Number(field('tick').value)/2;
    if(!field('measure').value||!field('tick').value||!Number.isInteger(measure)||measure<0||measure>=block.measures||tick<0||tick>=measureLength(block)||!Number.isInteger(tick*2))return null;
    return {measure,tick,pitch:Number(field('pitch').value),duration:field('duration').value,
      acc:field('acc').value,dot:field('dot').checked,rest:field('rest').checked};
  }
  function apply(next){
    if(!commit(next))return false;
    block=next;repaint();return true;
  }
  function writeNote(mode){
    const data=readNote();
    if(!data)return;
    const original=block.notes.find(n=>n.id===selected);
    if(mode==='copy'&&original){
      Object.assign(data,original);
      const offset=original.tick+noteLength(original);
      data.measure=original.measure+(offset>=measureLength(block)?1:0);
      data.tick=offset>=measureLength(block)?0:offset;
      if(data.measure>=block.measures){node.querySelector('.staff-rhythm').textContent='Добавьте такт перед дублированием этой ноты.';return;}
    }
    const note={...data,id:mode==='edit'&&original?original.id:uid()};
    const notes=block.notes.filter(n=>n.id!==note.id);
    const samePosition=notes.filter(n=>n.measure===note.measure&&n.tick===note.tick);
    if(samePosition.some(n=>n.rest||note.rest||n.pitch===note.pitch||n.duration!==note.duration||n.dot!==note.dot)){
      node.querySelector('.staff-rhythm').textContent='В одной позиции используйте разные высоты и одинаковую длительность, либо одну паузу.';
      return;
    }
    if(!apply({...block,notes:[...notes,note]}))return;
    pick(note);
    if(mode==='add'&&!field('chord').checked){
      selected='';repaint();
      const next=note.tick+noteLength(note);
      if(next<measureLength(block))field('tick').value=next*2;
      else if(note.measure+1<block.measures){field('measure').value=note.measure+2;field('tick').value=0;}
    }
  }
  if(editing){
    const editor=node.querySelector('.staff-editor');
    output.addEventListener('click',event=>{
      const existing=event.target.closest('[data-note]');
      if(existing){editor.setAttribute('open','');pick(block.notes.find(note=>note.id===existing.dataset.note));return;}
      const svg=output.querySelector('svg'),point=svg.createSVGPoint(),matrix=svg.getScreenCTM();
      if(!matrix)return;
      point.x=event.clientX;point.y=event.clientY;
      const {x,y}=point.matrixTransform(matrix.inverse());
      if(x<barStart||y<svg.viewBox.baseVal.y||y>svg.viewBox.baseVal.y+svg.viewBox.baseVal.height)return;
      editor.setAttribute('open','');
      const clickedMeasure=Math.min(block.measures-1,Math.floor((x-barStart)/barWidth));
      if(!field('chord').checked){
        const slot=Math.max(0,(x-barStart-clickedMeasure*barWidth-16)/185)*measureLength(block);
        const grid=noteLength({duration:field('duration').value,dot:field('dot').checked});
        const tick=Math.min(measureLength(block)-.5,Math.round(slot/grid)*grid);
        field('measure').value=clickedMeasure+1;
        field('tick').value=tick*2;
      }
      field('pitch').value=pitchClamp(base[block.clef]+Math.round((yBottom-y)/step));
      writeNote('add');
    });
    node.addEventListener('change',event=>{
      const key=event.target.dataset.field;
      if(!['clef','key','beats','beatUnit','measures','caption'].includes(key))return;
      const input=event.target;
      if(!input.checkValidity()){input.value=block[key];return;}
      const value=['clef','caption'].includes(key)?input.value:Number(input.value);
      if(key==='measures'&&block.notes.some(n=>n.measure>=value)){
        input.value=block.measures;node.querySelector('.staff-rhythm').textContent='Сначала удалите ноты из убираемых тактов.';return;
      }
      if(!apply({...block,[key]:value}))input.value=block[key];
    });
  }
  node.addEventListener('click',event=>{
    const action=event.target.closest('[data-staff]')?.dataset.staff;
    if(action==='svg'){download((block.caption||'Нотный пример')+'.svg',renderStaff(block),'image/svg+xml');return;}
    if(!editing)return;
    if(['add','edit','copy'].includes(action))writeNote(action);
    if(action==='remove'&&selected){
      const next={...block,notes:block.notes.filter(n=>n.id!==selected)};
      if(apply(next))pick(null);
    }
    if(action==='label'){
      const note=readNote();
      if(!note)return;
      const label=field('label').value.trim(),key=note.measure+':'+note.tick;
      const labels={...block.labels};
      if(label)labels[key]=label;else delete labels[key];
      apply({...block,labels});
    }
  });
  repaint();
}
