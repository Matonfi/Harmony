(() => {
  const themes={
    system:['Системная'],light:['Light','#f6f6fa','#ffffff','#252436','#e4e2ed','#6553bd'],
    graphite:['Graphite','#15161b','#202127','#ececf1','#383941','#a99af4'],
    forest:['Forest','#101c18','#192b24','#e4eee8','#31473c','#77c49a'],
    midnight:['Midnight','#101522','#1b2335','#e6eaf6','#34415c','#91aef6'],
    paper:['Paper','#f0eadf','#fffaf1','#443b32','#ddd2c3','#865a37'],
    amethyst:['Amethyst','#1a1424','#282033','#efe6f6','#453650','#c09aef']
  };
  const accents={theme:['Акцент темы'],lavender:['Лавандовый','#6553bd','#b2a3ff'],green:['Зелёный','#287042','#85cc99'],blue:['Синий','#325eb3','#94b5ff'],teal:['Бирюзовый','#176d73','#79cfd0'],amber:['Янтарный','#875b10','#e9bd69'],graphite:['Графитовый','#525663','#b9bfce'],pink:['Розовый','#9b4269','#eba2c5']};
  const defaults={theme:'system',accent:'theme',density:'comfortable',size:'normal',motion:false,score:false};
  const key='lad-appearance-v1',root=document.documentElement,scheme=matchMedia('(prefers-color-scheme:dark)');
  let prefs={...defaults},busy=false;
  try{
    const saved=JSON.parse(localStorage.getItem(key));
    for(const [k,values] of Object.entries({theme:Object.keys(themes),accent:Object.keys(accents),density:['comfortable','compact'],size:['normal','large','largest'],motion:[true,false],score:[true,false]}))
      if(values.includes(saved?.[k]))prefs[k]=saved[k];
  }catch{}
  const resolved=()=>prefs.theme==='system'?(scheme.matches?'graphite':'light'):prefs.theme;
  function paint(){
    const name=resolved(),dark=!['light','paper'].includes(name),[,bg,surface,ink,border,base]=themes[name];
    const accent=accents[prefs.accent][dark?2:1]||base;
    Object.assign(root.dataset,{theme:name,density:prefs.density,size:prefs.size,motion:prefs.motion,score:prefs.score});
    root.style.colorScheme=dark?'dark':'light';
    for(const [token,value] of Object.entries({'theme-bg':bg,'theme-surface':surface,'theme-ink':ink,'theme-border':border,'theme-accent':accent,'on-accent':dark?'#15161b':'#fff'}))root.style.setProperty('--'+token,value);
    document.querySelector('meta[name="theme-color"]').content=bg;
  }
  function save(){paint();try{localStorage.setItem(key,JSON.stringify(prefs));}catch{}}
  paint();scheme.addEventListener('change',()=>{if(prefs.theme==='system')paint();});
  function settings(){
    const select=(k,label,items)=>'<label class="field"><span class="field-label">'+label+'</span><select data-pref="'+k+'">'+Object.entries(items).map(([v,t])=>'<option value="'+v+'" '+(prefs[k]===v?'selected':'')+'>'+t+'</option>').join('')+'</select></label>';
    return '<div class="appearance"><h3>Тема оформления</h3><div class="theme-grid">'+Object.entries(themes).map(([k,[label]])=>{
      const [,bg,paper,,line,accent]=themes[k==='system'?(scheme.matches?'graphite':'light'):k];
      return '<button type="button" data-pick-theme="'+k+'" aria-pressed="'+(prefs.theme===k)+'"><i style="--preview-bg:'+bg+';--preview-card:'+paper+';--preview-line:'+line+';--preview-accent:'+accent+'"><b></b></i>'+label+'</button>';
    }).join('')+'</div><h3>Цвет интерфейса</h3><div class="accent-grid">'+Object.entries(accents).map(([k,[label,light,dark]])=>'<button type="button" aria-label="'+label+'" title="'+label+'" data-accent="'+k+'" aria-pressed="'+(prefs.accent===k)+'" style="--swatch:'+((root.style.colorScheme==='dark'?dark:light)||themes[resolved()][5])+'"></button>').join('')+'</div>'+
    select('density','Плотность',{comfortable:'Комфортная',compact:'Компактная'})+select('size','Текст заметок',{normal:'Обычный',large:'Увеличенный',largest:'Крупный'})+
    [['motion','Уменьшенные анимации'],['score','Светлая поверхность нот']].map(([k,t])=>'<label><input type="checkbox" data-pref="'+k+'" '+(prefs[k]?'checked':'')+'> '+t+'</label>').join('')+'<button type="button" class="button" data-reset-appearance>Сбросить оформление</button></div>';
  }
  document.addEventListener('change',e=>{const k=e.target.dataset.pref;if(Object.hasOwn(defaults,k)){prefs[k]=e.target.type==='checkbox'?e.target.checked:e.target.value;save();}});
  document.addEventListener('click',async e=>{
    const b=e.target.closest('[data-pick-theme],[data-accent],[data-reset-appearance]');if(!b||busy)return;
    if(!b.dataset.pickTheme){
      if(b.dataset.accent)prefs.accent=b.dataset.accent;else prefs={...defaults};
      save();const parent=b.closest('.appearance');parent.outerHTML=settings();return;
    }
    if(b.dataset.pickTheme===prefs.theme)return;
    busy=true;const rect=b.getBoundingClientRect(),x=e.detail?e.clientX:rect.left+rect.width/2,y=e.detail?e.clientY:rect.top+rect.height/2;
    const apply=()=>{prefs.theme=b.dataset.pickTheme;save();};
    const modal=b.closest('dialog'),reduce=prefs.motion||matchMedia('(prefers-reduced-motion:reduce)').matches;
    try{
      if(!reduce&&modal.animate)await modal.animate([{opacity:1},{opacity:0}],{duration:160}).finished;
      modal.close();
      if(!reduce&&document.startViewTransition){
        const transition=document.startViewTransition(apply);await transition.ready;
        const radius=Math.hypot(Math.max(x,innerWidth-x),Math.max(y,innerHeight-y));
        root.animate({clipPath:['circle(0px at '+x+'px '+y+'px)','circle('+radius+'px at '+x+'px '+y+'px)']},{duration:560,easing:'ease-in-out',pseudoElement:'::view-transition-new(root)'});await transition.finished;
      }else{apply();if(!reduce)document.body.animate?.([{opacity:.85},{opacity:1}],180);}
    }catch{apply();}finally{busy=false;}
  });
  window.ladAppearance={settings};
})();
