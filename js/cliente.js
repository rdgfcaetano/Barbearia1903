/* Página do cliente — acompanha a senha atual em tempo real. */
(function () {
  'use strict';

  const $ = (s) => document.querySelector(s);
  const pad = (n) => String(n).padStart(3, '0');
  const MINE_KEY = 'b1903:minha';
  const ALERT_KEY = 'b1903:alerta';
  const BASE_TITLE = document.title;

  const led = LED.create($('#led'));
  led.set('---');

  let state = null;
  let mine = parseInt(localStorage.getItem(MINE_KEY), 10) || null;
  let alertsOn = localStorage.getItem(ALERT_KEY) === '1';
  let lastAlertKey = null;

  if (Store.mode === 'demo') $('#demoNote').hidden = false;

  /* ---------- Tempo relativo ---------- */
  function ago(t) {
    if (!t) return '';
    const s = Math.max(0, (Date.now() - t) / 1000);
    if (s < 45) return 'Atualizado agora';
    const m = Math.round(s / 60);
    if (m < 60) return 'Atualizado há ' + m + ' min';
    const h = Math.round(m / 60);
    if (h < 24) return 'Atualizado há ' + h + ' h';
    return 'Atualizado em ' + new Date(t).toLocaleDateString('pt-BR');
  }
  const hhmm = (t) => new Date(t).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' });

  /* ---------- Render ---------- */
  const STATUS_TEXT = { aberto: 'Aberto', pausa: 'Em pausa', fechado: 'Fechado' };

  function render(prev) {
    const s = state;
    const st = $('#status');
    st.dataset.status = s.status;
    $('#statusText').textContent = STATUS_TEXT[s.status];

    const showNum = s.atual > 0 && s.status !== 'fechado';
    const changed = led.set(showNum ? pad(s.atual) : '---');
    $('#led').setAttribute('aria-label', showNum ? 'Senha atual: ' + s.atual : 'Nenhuma senha em atendimento');
    if (changed && prev && prev.atual !== s.atual) flash();

    let msg;
    if (s.status === 'fechado') msg = 'A barbearia está fechada agora. Volte mais tarde!';
    else if (s.status === 'pausa') msg = 'Pausa rápida. Já já o atendimento continua.';
    else if (s.atual === 0) msg = 'O atendimento vai começar em instantes.';
    else msg = 'Ao vivo: esta página se atualiza sozinha.';
    $('#heroMsg').textContent = msg;
    $('#updated').textContent = ago(s.atualizadoEm);

    renderRecent();
    renderMine();
    maybeAlert(prev);
  }

  function flash() {
    const c = $('#ledCase');
    c.classList.remove('flash');
    void c.offsetWidth;
    c.classList.add('flash');
  }

  function renderRecent() {
    const list = $('#recent');
    const h = state.historico;
    list.replaceChildren(...h.slice(0, 6).map((x) => {
      const li = document.createElement('li');
      li.innerHTML = '<span class="r-num">' + pad(x.n) + '</span><span class="r-time">' + (x.t ? hhmm(x.t) : '') + '</span>';
      return li;
    }));
    $('#recentEmpty').hidden = h.length > 0;
    list.hidden = h.length === 0;
  }

  function renderMine() {
    const form = $('#mineForm');
    const view = $('#mineView');
    const card = $('#mine');

    if (!mine) {
      form.hidden = false;
      view.hidden = true;
      card.classList.remove('turn');
      document.title = BASE_TITLE;
      return;
    }
    form.hidden = true;
    view.hidden = false;
    $('#tNum').textContent = pad(mine);
    $('#tStub').textContent = pad(mine);

    if (!state) return;
    const pos = mine - state.atual;
    const title = $('#posTitle');
    const sub = $('#posSub');
    card.classList.toggle('turn', pos === 0 && state.atual > 0);

    if (pos === 0 && state.atual > 0) {
      title.textContent = 'É a sua vez!';
      sub.textContent = 'Sua senha está sendo chamada agora. Pode sentar na cadeira.';
      document.title = '● Sua vez! · Barbearia 1903';
    } else if (pos < 0) {
      title.textContent = 'Sua senha já foi chamada';
      sub.textContent = 'Se você perdeu a vez, fale com o barbeiro. Pegou uma senha nova? Toque em “Trocar senha”.';
      document.title = BASE_TITLE;
    } else if (pos === 1) {
      title.innerHTML = 'Você é o <em>próximo</em>!';
      sub.textContent = 'Já pode ir para a barbearia. Sua vez é depois de quem está na cadeira.';
      document.title = '● Você é o próximo · Barbearia 1903';
    } else {
      title.innerHTML = 'Você é o <em>' + pos + 'º</em> da fila';
      const ahead = pos - 1;
      sub.textContent = ahead === 1
        ? '1 pessoa na sua frente, sem contar quem está na cadeira.'
        : ahead + ' pessoas na sua frente, sem contar quem está na cadeira.';
      document.title = '(' + pos + 'º) ' + BASE_TITLE;
    }

    if (state.status === 'fechado' && pos > 0) {
      sub.textContent = 'A barbearia está fechada agora. A fila volta a andar quando abrir.';
    } else if (state.status === 'pausa' && pos > 0) {
      sub.textContent += ' O barbeiro está numa pausa rápida.';
    }

    renderTrack(pos);
  }

  function renderTrack(pos) {
    const track = $('#track');
    if (pos < 1 || state.atual === 0) { track.replaceChildren(); track.hidden = true; return; }
    track.hidden = false;
    const nums = [];
    for (let n = state.atual; n <= mine; n++) nums.push(n);
    let items = nums;
    if (nums.length > 8) items = [nums[0], nums[1], null, ...nums.slice(-4)];
    track.replaceChildren(...items.map((n) => {
      const li = document.createElement('li');
      if (n === null) { li.className = 'gap'; li.textContent = '···'; return li; }
      li.textContent = pad(n);
      if (n === state.atual) { li.className = 'now'; li.title = 'Na cadeira'; }
      if (n === mine) { li.className = 'me'; li.title = 'Você'; }
      return li;
    }));
  }

  /* ---------- Avisos ---------- */
  let audio = null;
  function unlockAudio() {
    try {
      audio = audio || new (window.AudioContext || window.webkitAudioContext)();
      if (audio.state === 'suspended') audio.resume();
    } catch (e) { audio = null; }
  }
  function ding(times) {
    if (!audio) return;
    const now = audio.currentTime;
    const notes = times === 2 ? [988, 784, 988, 784] : [988, 784];
    notes.forEach((f, i) => {
      const o = audio.createOscillator();
      const g = audio.createGain();
      o.type = 'sine';
      o.frequency.value = f;
      const t = now + i * 0.32;
      g.gain.setValueAtTime(0.0001, t);
      g.gain.exponentialRampToValueAtTime(0.35, t + 0.02);
      g.gain.exponentialRampToValueAtTime(0.0001, t + 0.9);
      o.connect(g).connect(audio.destination);
      o.start(t);
      o.stop(t + 1);
    });
  }

  function maybeAlert(prev) {
    if (!prev || !mine || prev.atual === state.atual) return;
    const pos = mine - state.atual;
    if (pos !== 0 && pos !== 1) return;
    const key = mine + ':' + state.atual;
    if (key === lastAlertKey) return;
    lastAlertKey = key;

    const text = pos === 0 ? 'É a sua vez! Senha ' + pad(mine) + '.' : 'Você é o próximo! Pode ir para a barbearia.';
    if (navigator.vibrate) navigator.vibrate(pos === 0 ? [300, 120, 300, 120, 300] : [200, 100, 200]);
    if (!alertsOn) return;
    ding(pos === 0 ? 2 : 1);
    if (document.hidden && 'Notification' in window && Notification.permission === 'granted') {
      try { new Notification('Barbearia 1903', { body: text, tag: 'b1903' }); } catch (e) { /* alguns celulares não suportam */ }
    }
  }

  function setAlerts(on) {
    alertsOn = on;
    localStorage.setItem(ALERT_KEY, on ? '1' : '0');
    $('#alertBtn').setAttribute('aria-pressed', String(on));
  }

  $('#alertBtn').addEventListener('click', () => {
    const on = !alertsOn;
    setAlerts(on);
    if (on) {
      unlockAudio();
      ding(1);
      if ('Notification' in window && Notification.permission === 'default') {
        Notification.requestPermission().catch(() => {});
      }
    }
  });
  setAlerts(alertsOn);
  // O navegador só libera som depois de um toque na página
  document.addEventListener('pointerdown', () => { if (alertsOn) unlockAudio(); }, { once: true });

  /* ---------- Formulário ---------- */
  const inp = $('#inp');
  inp.addEventListener('input', () => {
    inp.value = inp.value.replace(/\D/g, '').slice(0, 4);
    inp.classList.remove('err');
  });
  $('#form').addEventListener('submit', (e) => {
    e.preventDefault();
    const n = parseInt(inp.value, 10);
    if (!n || n < 1) {
      inp.classList.remove('err');
      void inp.offsetWidth;
      inp.classList.add('err');
      inp.focus();
      return;
    }
    mine = n;
    lastAlertKey = null;
    localStorage.setItem(MINE_KEY, String(n));
    inp.value = '';
    renderMine();
  });
  $('#changeBtn').addEventListener('click', () => {
    mine = null;
    localStorage.removeItem(MINE_KEY);
    renderMine();
    inp.focus();
  });

  /* ---------- Conexão ---------- */
  Store.onConnection((ok) => {
    const c = $('#conn');
    c.classList.toggle('on', ok);
    c.classList.toggle('off', !ok && state !== null);
    $('#connText').textContent = ok ? 'Ao vivo' : (state ? 'Sem conexão' : 'Conectando');
  });

  Store.subscribe((s) => {
    const prev = state;
    state = s;
    render(prev);
  });

  renderMine();
  setInterval(() => { if (state) $('#updated').textContent = ago(state.atualizadoEm); }, 20000);
})();
