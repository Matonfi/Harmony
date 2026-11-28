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
  const densityOptions={comfortable:'Комфортная',compact:'Компактная'};
  const sizeOptions={normal:'Обычный',large:'Увеличенный',largest:'Крупный'};
  const defaults={theme:'system',accent:'theme',density:'comfortable',size:'normal',motion:false,score:false};
  const root=document.documentElement,key=root.dataset.appearanceKey||'lad-appearance-v1',scheme=matchMedia('(prefers-color-scheme:dark)');
  let prefs={...defaults},busy=false;
  try{
    const saved=JSON.parse(localStorage.getItem(key));
    for(const [k,values] of Object.entries({theme:Object.keys(themes),accent:Object.keys(accents),density:Object.keys(densityOptions),size:Object.keys(sizeOptions),motion:[true,false],score:[true,false]}))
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
  paint();
  scheme.addEventListener('change',()=>{
    if(prefs.theme==='system')paint();
    refreshSettings(document.querySelector('.appearance'));
  });

  function previewStyle(theme){
    const [,bg,paper,ink,line,accent]=themes[theme==='system'?(scheme.matches?'graphite':'light'):theme];
    return '--preview-bg:'+bg+';--preview-card:'+paper+';--preview-text:'+ink+';--preview-line:'+line+';--preview-accent:'+accent;
  }
  function swatch(accent){
    return accents[accent][root.style.colorScheme==='dark'?2:1]||themes[resolved()][5];
  }
  function choiceGroup(name,label,description,options){
    return '<fieldset class="appearance-group"><legend>'+label+'</legend>'+
      (description?'<p id="appearance-'+name+'-hint">'+description+'</p>':'')+
      '<div class="appearance-segments" data-options="'+name+'">'+
      Object.entries(options).map(([value,title])=>{
        const sample=name==='density'?'<span class="density-sample" data-sample="'+value+'"><i></i><i></i><i></i></span>':
          '<span class="text-sample" data-sample="'+value+'">Aa</span>';
        return '<label><input type="radio" name="appearance-'+name+'" data-pref="'+name+'" value="'+value+'"'+
          (prefs[name]===value?' checked':'')+(description?' aria-describedby="appearance-'+name+'-hint"':'')+'>'+
          '<span class="appearance-segment"><span aria-hidden="true">'+sample+'</span><span>'+title+'</span></span></label>';
      }).join('')+'</div></fieldset>';
  }
  function switchRow(name,label,description){
    return '<label class="setting-toggle"><span><strong id="appearance-'+name+'">'+label+'</strong>'+
      '<small id="appearance-'+name+'-hint">'+description+'</small></span>'+
      '<input type="checkbox" role="switch" data-pref="'+name+'" aria-labelledby="appearance-'+name+'" aria-describedby="appearance-'+name+'-hint"'+
      (prefs[name]?' checked':'')+'></label>';
  }
  function settings(){
    return '<div class="appearance"><section class="appearance-section" aria-labelledby="appearance-style">'+
      '<h3 id="appearance-style">Оформление</h3><div class="appearance-group"><h4 id="appearance-themes">Тема оформления</h4>'+
      '<div class="theme-grid" role="group" aria-labelledby="appearance-themes">'+Object.entries(themes).map(([key,[label]])=>
        '<button type="button" data-pick-theme="'+key+'" aria-pressed="'+(prefs.theme===key)+'">'+
        '<span class="theme-preview" style="'+previewStyle(key)+'" aria-hidden="true"><i></i><b></b></span>'+
        '<span class="theme-label">'+label+'</span></button>').join('')+'</div></div>'+
      '<div class="appearance-group"><h4 id="appearance-accent">Цвет интерфейса</h4>'+
      '<div class="accent-grid" role="group" aria-labelledby="appearance-accent">'+Object.entries(accents).map(([key,[label]])=>
        '<button type="button" title="'+label+'" data-accent="'+key+'" aria-pressed="'+(prefs.accent===key)+'" style="--swatch:'+swatch(key)+'">'+
        '<span class="accent-swatch" aria-hidden="true"></span><span>'+label+'</span></button>').join('')+
      '</div></div></section><div class="appearance-layout">'+
      '<section class="appearance-section" aria-labelledby="appearance-interface"><h3 id="appearance-interface">Интерфейс</h3>'+
      choiceGroup('density','Плотность','Размер элементов и расстояние между ними',densityOptions)+'</section>'+
      '<section class="appearance-section" aria-labelledby="appearance-editor"><h3 id="appearance-editor">Редактор заметок</h3>'+
      choiceGroup('size','Текст заметок',null,sizeOptions)+'</section></div>'+
      '<section class="appearance-section" aria-labelledby="appearance-more"><h3 id="appearance-more">Дополнительные параметры</h3>'+
      '<div class="appearance-switches">'+switchRow('motion','Уменьшенные анимации','Сократить визуальные эффекты и движения интерфейса.')+
      switchRow('score','Светлая поверхность нот','Отображать нотные примеры на светлом фоне независимо от выбранной темы.')+'</div></section>'+
      '<footer class="appearance-footer"><button type="button" class="button" data-reset-appearance>'+
      '<svg class="icon sm" aria-hidden="true"><use href="#i-sync"/></svg>Сбросить оформление</button></footer></div>';
  }
  function refreshSettings(panel){
    if(!panel)return;
    for(const button of panel.querySelectorAll('[data-pick-theme]')){
      button.setAttribute('aria-pressed',String(prefs.theme===button.dataset.pickTheme));
    }
    panel.querySelector('[data-pick-theme="system"] .theme-preview').style.cssText=previewStyle('system');
    for(const button of panel.querySelectorAll('[data-accent]')){
      button.setAttribute('aria-pressed',String(prefs.accent===button.dataset.accent));
      button.style.setProperty('--swatch',swatch(button.dataset.accent));
    }
    for(const input of panel.querySelectorAll('input[data-pref]')){
      const value=prefs[input.dataset.pref];
      input.checked=input.type==='radio'?input.value===value:value;
    }
  }
  document.addEventListener('change',e=>{
    const input=e.target;
    if(!input.matches('.appearance input[data-pref]'))return;
    prefs[input.dataset.pref]=input.type==='checkbox'?input.checked:input.value;
    save();
  });
  document.addEventListener('click',async e=>{
    const b=e.target.closest('[data-pick-theme],[data-accent],[data-reset-appearance]');if(!b||busy)return;
    if(!b.dataset.pickTheme){
      if(b.dataset.accent)prefs.accent=b.dataset.accent;else prefs={...defaults};
      save();
      refreshSettings(b.closest('.appearance'));
      return;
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
