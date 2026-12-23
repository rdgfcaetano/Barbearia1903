/* Painel do barbeiro — avança a senha e muda o status. */
(function () {
  'use strict';

  const $ = (s) => document.querySelector(s);
  const pad = (n) => String(n).padStart(3, '0');
  const isDemo = Store.mode === 'demo';
  const led = LED.create($('#led'));
  led.set('---');

  let state = null;
  let busy = false;

  /* ---------- Login ---------- */
  if (isDemo) {
    $('#demoBanner').hidden = false;
    $('#emailField').hidden = true;
    $('#passLabel').textContent = 'PIN do painel';
    $('#pass').setAttribute('inputmode', 'numeric');
    $('#loginHint').textContent = 'Modo demonstração: o PIN é ' + ((window.BARBEARIA_CONFIG || {}).demoPin || '1903') + '.';
  }

  Store.onAuth((u) => {
    $('#login').hidden = !!u;
    $('#panel').hidden = !u;
    $('#logout').hidden = !u;
    if (!u) setTimeout(() => $(isDemo ? '#pass' : '#email').focus(), 60);
  });

  $('#loginForm').addEventListener('submit', async (e) => {
    e.preventDefault();
    const btn = $('#loginBtn');
    $('#loginErr').textContent = '';
    btn.disabled = true;
    btn.textContent = 'Entrando…';
    try {
      await Store.signIn($('#email').value.trim(), $('#pass').value);
      $('#pass').value = '';
    } catch (err) {
      $('#loginErr').textContent = err.message || 'Não foi possível entrar.';
      const p = $('#pass');
      p.classList.remove('err'); void p.offsetWidth; p.classList.add('err');
    } finally {
      btn.disabled = false;
      btn.textContent = 'Entrar';
    }
  });
  $('#pass').addEventListener('input', () => $('#pass').classList.remove('err'));
  $('#logout').addEventListener('click', () => Store.signOut());

  /* ---------- Render ---------- */
  const STATUS_TEXT = { aberto: 'Clientes veem: Aberto', pausa: 'Clientes veem: Em pausa', fechado: 'Clientes veem: Fechado' };

  function ago(t) {
    if (!t) return 'Ainda sem chamadas';
    const s = Math.max(0, (Date.now() - t) / 1000);
    if (s < 45) return 'Atualizado agora';
    const m = Math.round(s / 60);
    if (m < 60) return 'Atualizado há ' + m + ' min';
    const h = Math.round(m / 60);
    return h < 24 ? 'Atualizado há ' + h + ' h' : 'Atualizado em ' + new Date(t).toLocaleDateString('pt-BR');
  }

  function render() {
    const s = state;
    led.set(s.atual > 0 ? pad(s.atual) : '---');
    $('#led').setAttribute('aria-label', s.atual > 0 ? 'Senha atual: ' + s.atual : 'Nenhuma senha chamada');
    $('#nextNum').textContent = pad(s.atual + 1);
    $('#next').setAttribute('aria-label', 'Chamar próxima senha, ' + (s.atual + 1));
    $('#back').disabled = s.atual <= 0;
    $('#updated').textContent = ago(s.atualizadoEm);
    $('#statusMeta').textContent = STATUS_TEXT[s.status];
    document.querySelectorAll('input[name="status"]').forEach((r) => { r.checked = r.value === s.status; });
  }

  Store.subscribe((s) => { state = s; render(); });
  setInterval(() => { if (state) $('#updated').textContent = ago(state.atualizadoEm); }, 20000);

  Store.onConnection((ok) => {
    const c = $('#conn');
    c.classList.toggle('on', ok);
    c.classList.toggle('off', !ok && state !== null);
    $('#connText').textContent = ok ? (isDemo ? 'Demo' : 'Ao vivo') : (state ? 'Sem conexão' : 'Conectando');
    $('#next').disabled = !ok;
  });

  /* ---------- Ações ---------- */
  let toastTimer;
  function toast(msg, err) {
    const t = $('#toast');
    t.textContent = msg;
    t.classList.toggle('err', !!err);
    t.classList.add('show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => t.classList.remove('show'), 2200);
  }

  async function act(fn, okMsg) {
    if (busy) return false;
    busy = true;
    if (navigator.vibrate) navigator.vibrate(12);
    try {
      const res = await Store.update(fn);
      if (okMsg) toast(typeof okMsg === 'function' ? okMsg(res) : okMsg);
      return true;
    } catch (e) {
      console.error(e);
      toast('Não foi possível salvar. Confira a internet.', true);
      return false;
    } finally {
      setTimeout(() => { busy = false; }, 350);
    }
  }

  function callNext() {
    act((s) => {
      const n = s.atual + 1;
      return {
        ...s,
        atual: n,
        status: s.status === 'fechado' ? 'aberto' : s.status,
        historico: [{ n, t: Date.now() }, ...s.historico].slice(0, 8)
      };
    }, (r) => 'Senha ' + pad(r.atual) + ' chamada').then((ok) => {
      if (ok) {
        const c = $('#ledCase');
        c.classList.remove('flash'); void c.offsetWidth; c.classList.add('flash');
      }
    });
  }

  function goBack() {
    if (!state || state.atual <= 0) return;
    act((s) => ({
      ...s,
      atual: Math.max(0, s.atual - 1),
      historico: s.historico[0] && s.historico[0].n === s.atual ? s.historico.slice(1) : s.historico
    }), (r) => r.atual ? 'Voltou para a ' + pad(r.atual) : 'Voltou para o início');
  }

  const nextBtn = $('#next');
  nextBtn.addEventListener('click', (e) => {
    const r = nextBtn.getBoundingClientRect();
    const size = Math.max(r.width, r.height) / 2;
    const dot = document.createElement('span');
    dot.className = 'ripple';
    dot.style.width = dot.style.height = size + 'px';
    dot.style.left = ((e.clientX || r.left + r.width / 2) - r.left - size / 2) + 'px';
    dot.style.top = ((e.clientY || r.top + r.height / 2) - r.top - size / 2) + 'px';
    nextBtn.appendChild(dot);
    setTimeout(() => dot.remove(), 650);
    callNext();
  });
  $('#back').addEventListener('click', goBack);

  document.querySelectorAll('input[name="status"]').forEach((r) => {
    r.addEventListener('change', () => {
      const v = r.value;
      const msg = { aberto: 'Barbearia aberta', pausa: 'Pausa ativada', fechado: 'Barbearia fechada' }[v];
      act((s) => ({ ...s, status: v }), msg);
    });
  });

  /* Definir número */
  const dlgSet = $('#dlgSet');
  const setInp = $('#setInp');
  $('#setBtn').addEventListener('click', () => {
    setInp.value = state && state.atual ? String(state.atual) : '';
    setInp.classList.remove('err');
    dlgSet.showModal();
    setTimeout(() => setInp.select(), 30);
  });
  setInp.addEventListener('input', () => { setInp.value = setInp.value.replace(/\D/g, '').slice(0, 4); setInp.classList.remove('err'); });
  $('#setForm').addEventListener('submit', (e) => {
    e.preventDefault();
    const n = parseInt(setInp.value, 10);
    if (!Number.isFinite(n) || n < 0) {
      setInp.classList.remove('err'); void setInp.offsetWidth; setInp.classList.add('err');
      return;
    }
    dlgSet.close();
    act((s) => ({
      ...s,
      atual: n,
      historico: n > 0 ? [{ n, t: Date.now() }, ...s.historico.filter((x) => x.n !== n)].slice(0, 8) : s.historico
    }), 'Senha definida: ' + pad(n));
  });

  /* Novo dia */
  const dlgReset = $('#dlgReset');
  $('#resetBtn').addEventListener('click', () => dlgReset.showModal());
  $('#resetForm').addEventListener('submit', (e) => {
    e.preventDefault();
    dlgReset.close();
    act((s) => ({ ...s, atual: 0, historico: [] }), 'Novo dia: fila zerada');
  });

  document.querySelectorAll('[data-close]').forEach((b) =>
    b.addEventListener('click', () => b.closest('dialog').close()));
  document.querySelectorAll('dialog').forEach((d) =>
    d.addEventListener('click', (e) => { if (e.target === d) d.close(); }));

  /* Manter tela ligada */
  let wakeLock = null;
  let wantWake = localStorage.getItem('b1903:wake') === '1';
  const wakeBtn = $('#wakeBtn');
  if (!('wakeLock' in navigator)) {
    wakeBtn.hidden = true;
  } else {
    const applyWake = async () => {
      wakeBtn.setAttribute('aria-pressed', String(wantWake));
      try {
        if (wantWake && !wakeLock && document.visibilityState === 'visible') {
          wakeLock = await navigator.wakeLock.request('screen');
          wakeLock.addEventListener('release', () => { wakeLock = null; });
        } else if (!wantWake && wakeLock) {
          await wakeLock.release();
          wakeLock = null;
        }
      } catch (e) { /* o navegador pode recusar (bateria fraca, etc.) */ }
    };
    wakeBtn.addEventListener('click', () => {
      wantWake = !wantWake;
      localStorage.setItem('b1903:wake', wantWake ? '1' : '0');
      applyWake();
      toast(wantWake ? 'A tela vai ficar ligada' : 'A tela pode apagar normalmente');
    });
    document.addEventListener('visibilitychange', applyWake);
    applyWake();
  }

  /* Atalhos de teclado (computador) */
  document.addEventListener('keydown', (e) => {
    if ($('#panel').hidden || document.querySelector('dialog[open]')) return;
    const tag = (e.target.tagName || '').toLowerCase();
    if (tag === 'input' || tag === 'textarea') return;
    if (e.code === 'Space' || e.key === 'ArrowRight') {
      if (e.code === 'Space' && (tag === 'button' || tag === 'a')) return; // o próprio botão já reage ao Espaço
      e.preventDefault();
      if (!nextBtn.disabled) callNext();
    } else if (e.key === 'ArrowLeft') {
      e.preventDefault();
      goBack();
    }
  });
})();
