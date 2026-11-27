import {firebaseConfig,ownerUidHash} from './firebase-config.js';
const cdn='https://www.gstatic.com/firebasejs/11.10.0/';
export const sdk=name=>import(cdn+'firebase-'+name+'.js');
const gate=document.querySelector('#entry'), message=gate.querySelector('[role=status]');
export async function enter(){
  document.body.classList.add('locked');
  const local=gate.querySelector('#local-entry'), google=gate.querySelector('#google-entry');
  const cache=gate.querySelector('#trusted');
  return new Promise(resolve=>{
    let started=false,auth,api;
    local.onclick=()=>{if(started)return;started=true;resolve(null);};
    if(firebaseConfig.projectId!=='harmony-9c576'||!firebaseConfig.apiKey){
      message.textContent='Облако недоступно. Проверь конфигурацию проекта.';return;
    }
    google.onclick=async()=>{
      if(started)return;
      if(!auth){message.textContent='Подождите загрузки входа Google.';return;}
      try{await api.signInWithPopup(auth,new api.GoogleAuthProvider());}
      catch(e){message.textContent=({'auth/configuration-not-found':'Для этого проекта ещё требуется настроить Firebase Authentication.','auth/popup-blocked':'Разрешите всплывающее окно для входа.','auth/popup-closed-by-user':'Окно входа закрыто.','auth/unauthorized-domain':'Этот домен нужно подтвердить в Firebase Authentication.','auth/network-request-failed':'Нет связи с Google.','auth/operation-not-allowed':'Включите провайдер Google в Firebase Authentication.'})[e.code]||'Ошибка входа: '+e.code;}
    };
    (async()=>{
      const [appModule,authModule]=await Promise.all([sdk('app'),sdk('auth')]);
      if(started)return;
      const app=appModule.initializeApp(firebaseConfig);
      api=authModule;
      auth=api.initializeAuth(app,{persistence:api.browserSessionPersistence,popupRedirectResolver:api.browserPopupRedirectResolver});
      api.onAuthStateChanged(auth,async user=>{
        if(started)return;
        google.disabled=false;
        if(!user){message.textContent='Войдите в личный кабинет или откройте локальные записи.';return;}
        const hash=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(user.uid));
        const userHash=Array.from(new Uint8Array(hash),b=>b.toString(16).padStart(2,'0')).join('');
        if(started||auth.currentUser?.uid!==user.uid)return;
        if(!ownerUidHash||userHash!==ownerUidHash){
          message.textContent=!ownerUidHash?'Подтвердите UID владельца: '+user.uid:'Для этого аккаунта доступ закрыт.';
          const out=gate.querySelector('#gate-out');out.hidden=false;out.onclick=()=>api.signOut(auth).then(()=>out.hidden=true);return;
        }
        started=true;const session={app,user,trusted:cache.checked,logout:()=>api.signOut(auth)};
        api.onAuthStateChanged(auth,next=>{if(next?.uid!==user.uid){
          document.body.classList.add('locked');document.getElementById('main').replaceChildren();
          document.querySelector('dialog[open]')?.close();
          window.dispatchEvent(new Event('lad-session-ended'));location.reload();
        }});
        resolve(session);
      });
    })().catch(()=>{message.textContent='Сервис входа недоступен. Можно открыть локальный кабинет.';});
  });
}
