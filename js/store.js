/*
 * Store — guarda e sincroniza o estado da fila.
 * Usa Firebase Realtime Database quando configurado; senão, modo demonstração (localStorage).
 *
 * Estado: { atual, status: 'aberto'|'pausa'|'fechado', atualizadoEm, historico: [{n, t}] }
 */
(function () {
  'use strict';

  const cfg = window.BARBEARIA_CONFIG || {};
  const fb = cfg.firebase;
  const useFirebase = !!(fb && fb.apiKey && fb.databaseURL);

  const KEY = 'b1903:fila';
  const AUTH_KEY = 'b1903:demo-auth';
  const STATUS = ['aberto', 'pausa', 'fechado'];

  function normalize(v) {
    v = v || {};
    let h = v.historico;
    if (h && !Array.isArray(h)) h = Object.values(h);
    return {
      atual: Math.max(0, parseInt(v.atual, 10) || 0),
      status: STATUS.includes(v.status) ? v.status : 'fechado',
      atualizadoEm: Number(v.atualizadoEm) || 0,
      historico: (h || [])
        .filter((x) => x && Number.isFinite(Number(x.n)))
        .map((x) => ({ n: Number(x.n), t: Number(x.t) || 0 }))
        .slice(0, 8)
    };
  }

  function stamp(s) {
    s.atualizadoEm = Date.now();
    return s;
  }

  const listeners = new Set();
  const connListeners = new Set();
  const authListeners = new Set();
  let state = null;
  let connected = false;
  let user = null;
  let authKnown = false;

  const emit = () => listeners.forEach((f) => f(state));
  const connEmit = () => connListeners.forEach((f) => f(connected));
  const authEmit = () => { authKnown = true; authListeners.forEach((f) => f(user)); };

  let impl = {};
  let resolveReady;
  const ready = new Promise((r) => (resolveReady = r));

  const api = {
    mode: useFirebase ? 'firebase' : 'demo',
    ready,
    subscribe(fn) {
      listeners.add(fn);
      if (state) fn(state);
      return () => listeners.delete(fn);
    },
    onConnection(fn) {
      connListeners.add(fn);
      fn(connected);
      return () => connListeners.delete(fn);
    },
    onAuth(fn) {
      authListeners.add(fn);
      if (authKnown) fn(user);
      return () => authListeners.delete(fn);
    },
    async update(fn) { await ready; return impl.update(fn); },
    async signIn(email, pass) { await ready; return impl.signIn(email, pass); },
    async signOut() { await ready; return impl.signOut(); }
  };
  window.Store = api;

  /* ---------- Modo demonstração ---------- */
  if (!useFirebase) {
    const read = () => {
      try { return normalize(JSON.parse(localStorage.getItem(KEY))); }
      catch (e) { return normalize(null); }
    };

    state = read();
    connected = true;

    window.addEventListener('storage', (e) => {
      if (e.key === KEY) { state = read(); emit(); }
    });

    impl.update = async (fn) => {
      const next = stamp(normalize(fn(read())));
      localStorage.setItem(KEY, JSON.stringify(next));
      state = next;
      emit();
      return next;
    };
    impl.signIn = async (_email, pin) => {
      if (String(pin).trim() !== String(cfg.demoPin || '1903')) throw new Error('PIN incorreto.');
      sessionStorage.setItem(AUTH_KEY, '1');
      user = { demo: true };
      authEmit();
    };
    impl.signOut = async () => {
      sessionStorage.removeItem(AUTH_KEY);
      user = null;
      authEmit();
    };

    user = sessionStorage.getItem(AUTH_KEY) ? { demo: true } : null;
    authKnown = true;
    resolveReady();
    return;
  }

  /* ---------- Firebase ---------- */
  const V = '10.12.2';
  const base = 'https://www.gstatic.com/firebasejs/' + V + '/';

  const authMsg = (code) => ({
    'auth/invalid-credential': 'E-mail ou senha incorretos.',
    'auth/invalid-email': 'E-mail inválido.',
    'auth/wrong-password': 'E-mail ou senha incorretos.',
    'auth/user-not-found': 'E-mail ou senha incorretos.',
    'auth/too-many-requests': 'Muitas tentativas. Espere um pouco e tente de novo.',
    'auth/network-request-failed': 'Sem conexão com a internet.'
  }[code] || 'Não foi possível entrar. Tente de novo.');

  Promise.all([
    import(base + 'firebase-app.js'),
    import(base + 'firebase-database.js'),
    import(base + 'firebase-auth.js')
  ]).then(([appMod, db, auth]) => {
    const app = appMod.initializeApp(fb);
    const database = db.getDatabase(app);
    const ref = db.ref(database, 'fila');

    db.onValue(ref, (snap) => { state = normalize(snap.val()); emit(); },
      (err) => console.error('[Store] leitura falhou', err));
    db.onValue(db.ref(database, '.info/connected'), (s) => { connected = !!s.val(); connEmit(); });

    const au = auth.getAuth(app);
    auth.onAuthStateChanged(au, (u) => { user = u; authEmit(); });

    impl.update = async (fn) => {
      const res = await db.runTransaction(ref, (cur) => stamp(normalize(fn(normalize(cur)))));
      return normalize(res.snapshot.val());
    };
    impl.signIn = (email, pass) =>
      auth.signInWithEmailAndPassword(au, email, pass).catch((e) => { throw new Error(authMsg(e.code)); });
    impl.signOut = () => auth.signOut(au);

    resolveReady();
  }).catch((e) => {
    console.error('[Store] não foi possível carregar o Firebase', e);
    connected = false;
    connEmit();
  });
})();
