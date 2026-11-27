import {firebaseConfig, ownerUidHash} from './firebase-config.js';

const cdn = 'https://www.gstatic.com/firebasejs/11.10.0/';
export const sdk = name => import(cdn + 'firebase-' + name + '.js');

const rememberKey = 'lad-remember-session';
const cacheKey = 'lad-offline-storage';

function readChoice(key) {
  try { return localStorage.getItem(key) === 'yes'; }
  catch { return false; }
}

function writeChoice(key, enabled) {
  localStorage.setItem(key, enabled ? 'yes' : 'no');
}

function loginMessage(error) {
  return {
    'auth/popup-blocked': 'Разрешите всплывающие окна и попробуйте снова.',
    'auth/popup-closed-by-user': 'Окно входа закрыто. Вы можете повторить вход.',
    'auth/cancelled-popup-request': 'Вход прерван. Попробуйте ещё раз.',
    'auth/network-request-failed': 'Не удалось связаться с Google. Проверьте подключение к интернету.',
    'auth/unauthorized-domain': 'Адрес этого сайта не добавлен в настройки входа.',
    'auth/operation-not-allowed': 'Вход через Google сейчас недоступен.'
  }[error?.code] || 'Не удалось войти. Попробуйте ещё раз.';
}

export function paintAvatar(target, user) {
  const google = user?.providerData?.find(profile => profile.providerId === 'google.com');
  const name = user?.displayName || google?.displayName || user?.email || 'Лад';
  target.textContent = Array.from(name.trim())[0]?.toLocaleUpperCase('ru') || 'Л';
  try {
    const url = new URL(user?.photoURL || google?.photoURL);
    if (url.protocol !== 'https:' || url.username || url.password ||
        !(url.hostname === 'googleusercontent.com' || url.hostname.endsWith('.googleusercontent.com'))) return;
    const photo = new Image();
    photo.alt = '';
    photo.referrerPolicy = 'no-referrer';
    photo.onload = () => target.replaceChildren(photo);
    photo.src = url.href;
  } catch { /* The initial remains visible. */ }
}

export async function enter() {
  try {
    if(sessionStorage.getItem('lad-open-local')==='yes'){
      sessionStorage.removeItem('lad-open-local');
      return null;
    }
  } catch { /* The default entry remains available. */ }
  const gate = document.querySelector('#entry');
  const status = gate.querySelector('#entry-status');
  const actions = gate.querySelector('#entry-actions');
  const google = gate.querySelector('#google-entry');
  const local = gate.querySelector('#local-entry');
  const out = gate.querySelector('#gate-out');
  const remember = gate.querySelector('#remember');
  const cache = gate.querySelector('#trusted');
  remember.checked = readChoice(rememberKey);
  cache.checked = readChoice(cacheKey);

  return new Promise(resolve => {
    let started = false;
    let stopWatching;
    let popupPending = false;
    let selectedCache;

    function reveal(text) {
      status.textContent = text;
      actions.hidden = false;
    }

    local.onclick = () => {
      if (started || popupPending) return;
      started = true;
      stopWatching?.();
      resolve(null);
    };

    async function initialize() {
      if (firebaseConfig.projectId !== 'harmony-9c576' || !firebaseConfig.apiKey) {
        throw new Error('Missing cloud configuration');
      }
      const [appModule, api] = await Promise.all([sdk('app'), sdk('auth')]);
      if (started) return;
      const app = appModule.initializeApp(firebaseConfig);
      const persistence = enabled => enabled ? api.browserLocalPersistence : api.browserSessionPersistence;
      const auth = api.initializeAuth(app, {
        persistence: persistence(remember.checked),
        popupRedirectResolver: api.browserPopupRedirectResolver
      });

      async function setRemember(enabled) {
        const previous = readChoice(rememberKey);
        writeChoice(rememberKey, enabled);
        try { await api.setPersistence(auth, persistence(enabled)); }
        catch (error) {
          writeChoice(rememberKey, previous);
          throw error;
        }
      }

      google.onclick = async () => {
        if (started || popupPending) return;
        popupPending = true;
        selectedCache = cache.checked;
        google.disabled = local.disabled = remember.disabled = cache.disabled = true;
        status.textContent = 'Вход через Google…';
        try {
          if (remember.checked !== readChoice(rememberKey)) await setRemember(remember.checked);
          await api.signInWithPopup(auth, new api.GoogleAuthProvider());
        } catch (error) {
          selectedCache = undefined;
          reveal(loginMessage(error));
        } finally {
          popupPending = false;
          remember.disabled = cache.disabled = local.disabled = false;
          google.disabled = started;
        }
      };

      out.onclick = async () => {
        try { await api.signOut(auth); }
        catch { reveal('Не удалось выйти. Попробуйте снова.'); }
      };

      stopWatching = api.onAuthStateChanged(auth, async user => {
        if (started) return;
        if (!user) {
          out.hidden = true;
          google.disabled = popupPending;
          reveal(navigator.onLine ? '' : 'Сейчас нет сети. Можно открыть локальный кабинет.');
          return;
        }
        try {
          const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(user.uid));
          const hash = Array.from(new Uint8Array(digest), byte => byte.toString(16).padStart(2, '0')).join('');
          if (started || auth.currentUser?.uid !== user.uid) return;
          if (!ownerUidHash || hash !== ownerUidHash) {
            out.hidden = false;
            google.disabled = false;
            reveal(!ownerUidHash ? 'Подтвердите UID владельца: ' + user.uid :
              'Этот аккаунт не имеет доступа. Войдите с аккаунтом владельца.');
            return;
          }
          started = true;
          stopWatching();
          actions.hidden = true;
          status.textContent = 'Открываем кабинет…';
          if (selectedCache !== undefined) {
            try { writeChoice(cacheKey, selectedCache); }
            catch { cache.checked = false; }
          }
          const session = {
            app, user, trusted: readChoice(cacheKey),
            remember: readChoice(rememberKey),
            async setRemember(enabled) {
              await setRemember(enabled);
              this.remember = enabled;
            },
            setOffline: enabled => writeChoice(cacheKey, enabled),
            logout: () => api.signOut(auth)
          };
          const watchSession = api.onAuthStateChanged(auth, next => {
            if (next?.uid === user.uid) return;
            watchSession();
            document.body.classList.add('locked');
            document.getElementById('main').replaceChildren();
            document.querySelector('dialog[open]')?.close();
            window.dispatchEvent(new Event('lad-session-ended'));
            location.reload();
          });
          resolve(session);
        } catch {
          reveal('Не удалось восстановить вход. Можно открыть локальный кабинет.');
        }
      });
    }

    initialize().catch(() => {
      if (started) return;
      reveal('Сервис входа недоступен. Можно открыть локальный кабинет.');
    });
  });
}
