/*
 * Store — guarda e sincroniza o estado da fila.
 * - Supabase (configurado em js/config.js): banco + tempo real + login do barbeiro.
 * - Modo demonstração: sem Supabase, guarda no próprio navegador.
 */
(function () {
  'use strict';

  const cfg = window.BARBEARIA_CONFIG || {};
  const sb = cfg.supabase;
  const useSupabase = !!(sb && sb.url && sb.anonKey);

  const KEY = 'b1903:fila';
  const DEMO_AUTH = 'b1903:demo-auth';

  const listeners = new Set();
  const connListeners = new Set();
  const authListeners = new Set();
  let state = null;
  let connected = false;
  let user = null;
  let authKnown = false;

  const emit = () => listeners.forEach((f) => f(state));
  const setConnected = (v) => { if (v !== connected) { connected = v; connListeners.forEach((f) => f(connected)); } };
  const authEmit = () => { authKnown = true; authListeners.forEach((f) => f(user)); };

  let resolveReady;
  const ready = new Promise((r) => (resolveReady = r));
  let impl = {};

  const api = {
    mode: useSupabase ? 'supabase' : 'demo',
    subscribe(fn) { listeners.add(fn); if (state) fn(state); return () => listeners.delete(fn); },
    onConnection(fn) { connListeners.add(fn); fn(connected); return () => connListeners.delete(fn); },
    onAuth(fn) { authListeners.add(fn); if (authKnown) fn(user); return () => authListeners.delete(fn); },
    async action(tipo, extra) { await ready; return impl.action(tipo, extra || {}); },
    async signIn(email, senha) { await ready; return impl.signIn(email, senha); },
    async signOut() { await ready; return impl.signOut(); }
  };
  window.Store = api;

  /* ---------- Modo demonstração ---------- */
  if (!useSupabase) {
    const read = () => {
      try { return Fila.normalize(JSON.parse(localStorage.getItem(KEY))); }
      catch (e) { return Fila.normalize(null); }
    };
    state = read();
    connected = true;
    user = sessionStorage.getItem(DEMO_AUTH) ? { demo: true } : null;
    authKnown = true;

    window.addEventListener('storage', (e) => { if (e.key === KEY) { state = read(); emit(); } });

    impl.action = async (tipo, extra) => {
      const next = Fila.apply(read(), Object.assign({ tipo }, extra));
      localStorage.setItem(KEY, JSON.stringify(next));
      state = next;
      emit();
      return next;
    };
    impl.signIn = async (_email, pin) => {
      if (String(pin).trim() !== String(cfg.demoPin || '1903')) throw new Error('PIN incorreto.');
      sessionStorage.setItem(DEMO_AUTH, '1');
      user = { demo: true };
      authEmit();
    };
    impl.signOut = async () => {
      sessionStorage.removeItem(DEMO_AUTH);
      user = null;
      authEmit();
    };
    resolveReady();
    return;
  }

  /* ---------- Supabase ---------- */
  const fromRow = (r) => Fila.normalize(r && {
    atual: r.atual,
    status: r.status,
    atualizadoEm: r.atualizado_em,
    historico: r.historico
  });

  function friendly(err) {
    const m = (err && err.message) || '';
    if (/Invalid login credentials/i.test(m)) return 'E-mail ou senha incorretos.';
    if (/Email not confirmed/i.test(m)) return 'Esse e-mail ainda não foi confirmado na Supabase.';
    if (/rate limit|too many/i.test(m)) return 'Muitas tentativas. Espere um pouco e tente de novo.';
    if (/Sem permissão/i.test(m)) return 'Esta conta não tem permissão para mexer na fila.';
    if (/inválid|desconhecida/i.test(m)) return m;
    if (/fetch|network/i.test(m)) return 'Sem conexão com a internet.';
    return 'Não foi possível salvar. Tente de novo.';
  }

  import('https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2/+esm').then(({ createClient }) => {
    const client = createClient(sb.url, sb.anonKey, {
      auth: { persistSession: true, autoRefreshToken: true, storageKey: 'b1903:auth' }
    });

    async function refresh() {
      const { data, error } = await client.from('fila').select('*').eq('id', 1).maybeSingle();
      if (!error && data) { state = fromRow(data); emit(); }
      return !error;
    }

    let channel = null;
    function connect() {
      if (channel) client.removeChannel(channel);
      channel = client
        .channel('fila-ao-vivo')
        .on('postgres_changes', { event: '*', schema: 'public', table: 'fila' }, (p) => {
          if (p.new && p.new.id === 1) { state = fromRow(p.new); emit(); }
        })
        .subscribe((status) => {
          if (status === 'SUBSCRIBED') { setConnected(true); refresh(); }
          else if (status === 'CHANNEL_ERROR' || status === 'TIMED_OUT' || status === 'CLOSED') {
            setConnected(false);
          }
        });
    }

    refresh().then((ok) => { if (!ok) setConnected(false); });
    connect();

    // Segurança: o celular pode derrubar a conexão quando a tela bloqueia
    setInterval(() => { if (!connected) { refresh(); connect(); } }, 20000);
    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState === 'visible') { refresh(); if (!connected) connect(); }
    });

    client.auth.onAuthStateChange((_event, session) => {
      user = session ? session.user : null;
      authEmit();
    });

    impl.action = async (tipo, extra) => {
      const { data, error } = await client.rpc('fila_acao', {
        p_tipo: tipo,
        p_n: extra.n == null ? null : extra.n,
        p_status: extra.status || null
      });
      if (error) {
        if (error.code === '42501' || /JWT/i.test(error.message)) {
          // sessão expirou ou conta sem permissão
          if (/JWT/i.test(error.message)) await client.auth.signOut();
        }
        throw new Error(friendly(error));
      }
      state = fromRow(Array.isArray(data) ? data[0] : data);
      emit();
      return state;
    };
    impl.signIn = async (email, senha) => {
      const { error } = await client.auth.signInWithPassword({ email: String(email).trim(), password: senha });
      if (error) throw new Error(friendly(error));
    };
    impl.signOut = async () => { await client.auth.signOut(); };

    resolveReady();
  }).catch((e) => {
    console.error('[Store] não foi possível carregar a Supabase', e);
    setConnected(false);
    authKnown = true;
    authEmit();
  });
})();
