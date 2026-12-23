/*
 * Regras da fila — usadas pelo navegador (modo demonstração) e pelo servidor.
 * Estado: { atual, status: 'aberto'|'pausa'|'fechado', atualizadoEm, historico: [{n, t}] }
 */
(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.Fila = api;
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  const STATUS = ['aberto', 'pausa', 'fechado'];
  const MAX = 9999;
  const HIST = 8;

  function normalize(v) {
    v = v || {};
    let h = v.historico;
    if (h && !Array.isArray(h)) h = Object.values(h);
    return {
      atual: Math.min(MAX, Math.max(0, parseInt(v.atual, 10) || 0)),
      status: STATUS.includes(v.status) ? v.status : 'fechado',
      atualizadoEm: Number(v.atualizadoEm) || 0,
      historico: (h || [])
        .filter((x) => x && Number.isFinite(Number(x.n)))
        .map((x) => ({ n: Number(x.n), t: Number(x.t) || 0 }))
        .slice(0, HIST)
    };
  }

  /* Aplica uma ação e devolve o novo estado (não altera o original). */
  function apply(state, acao, now) {
    const s = normalize(state);
    now = now || Date.now();
    const tipo = acao && acao.tipo;
    let next;

    switch (tipo) {
      case 'proxima': {
        const n = Math.min(MAX, s.atual + 1);
        next = {
          ...s,
          atual: n,
          status: s.status === 'fechado' ? 'aberto' : s.status,
          historico: [{ n, t: now }, ...s.historico]
        };
        break;
      }
      case 'voltar':
        next = {
          ...s,
          atual: Math.max(0, s.atual - 1),
          historico: s.historico[0] && s.historico[0].n === s.atual ? s.historico.slice(1) : s.historico
        };
        break;
      case 'definir': {
        const n = parseInt(acao.n, 10);
        if (!Number.isFinite(n) || n < 0 || n > MAX) throw new Error('Número inválido.');
        next = {
          ...s,
          atual: n,
          historico: n > 0 ? [{ n, t: now }, ...s.historico.filter((x) => x.n !== n)] : s.historico
        };
        break;
      }
      case 'status':
        if (!STATUS.includes(acao.status)) throw new Error('Status inválido.');
        next = { ...s, status: acao.status };
        break;
      case 'zerar':
        next = { ...s, atual: 0, historico: [] };
        break;
      default:
        throw new Error('Ação desconhecida.');
    }

    next.historico = next.historico.slice(0, HIST);
    next.atualizadoEm = now;
    return next;
  }

  return { STATUS, MAX, normalize, apply };
});
