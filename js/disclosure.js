let panelId=0;
class Disclosure extends HTMLElement {
  static observedAttributes=['open'];
  connectedCallback(){queueMicrotask(()=>this.sync());}
  attributeChangedCallback(){this.sync();}
  sync(){
    const trigger=this.querySelector(':scope > .fold-trigger');
    if(!trigger)return;
    const ids=Array.from(this.children).filter(node=>node!==trigger).map(node=>{
      if(!node.id)node.id='lad-panel-'+(++panelId);
      return node.id;
    });
    trigger.setAttribute('aria-controls',ids.join(' '));
    trigger.setAttribute('aria-expanded',String(this.hasAttribute('open')));
  }
}
customElements.define('lad-fold',Disclosure);
document.addEventListener('click',event=>{
  const trigger=event.target.closest('.fold-trigger');
  const fold=trigger?.parentElement;
  document.querySelectorAll('lad-fold:is(.composer-menu,.music-panel)[open]').forEach(menu=>{
    if(!event.composedPath().includes(menu))menu.removeAttribute('open');
  });
  if(fold?.matches('lad-fold'))fold.toggleAttribute('open');
});
document.addEventListener('keydown',event=>{
  if(event.key!=='Escape')return;
  const menu=event.target.closest('lad-fold[open]')||document.querySelector('lad-fold.music-panel[open]');
  if(menu){event.preventDefault();menu.removeAttribute('open');menu.querySelector('.fold-trigger')?.focus();}
});
