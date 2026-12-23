/*
 * Painel de LED (matriz de pontos 5x7) desenhado em SVG,
 * inspirado no letreiro de LED vermelho de dentro da barbearia.
 */
window.LED = (function () {
  'use strict';

  const NS = 'http://www.w3.org/2000/svg';
  const FONT = {
    '0': ['01110', '10001', '10011', '10101', '11001', '10001', '01110'],
    '1': ['00100', '01100', '00100', '00100', '00100', '00100', '01110'],
    '2': ['01110', '10001', '00001', '00010', '00100', '01000', '11111'],
    '3': ['11111', '00010', '00100', '00010', '00001', '10001', '01110'],
    '4': ['00010', '00110', '01010', '10010', '11111', '00010', '00010'],
    '5': ['11111', '10000', '11110', '00001', '00001', '10001', '01110'],
    '6': ['00110', '01000', '10000', '11110', '10001', '10001', '01110'],
    '7': ['11111', '00001', '00010', '00100', '01000', '01000', '01000'],
    '8': ['01110', '10001', '10001', '01110', '10001', '10001', '01110'],
    '9': ['01110', '10001', '10001', '01111', '00001', '00010', '01100'],
    '-': ['00000', '00000', '00000', '11111', '00000', '00000', '00000'],
    ' ': ['00000', '00000', '00000', '00000', '00000', '00000', '00000']
  };
  const CW = 5, CH = 7, GAP = 1, PAD = 1, U = 10, R = 3.7;
  let uid = 0;

  function el(name, attrs) {
    const n = document.createElementNS(NS, name);
    for (const k in attrs) n.setAttribute(k, attrs[k]);
    return n;
  }

  function create(svg) {
    const id = 'led' + (++uid);
    let chars = 0, cols = 0, lit = null, current = null, settle = 0;

    function build(n) {
      chars = n;
      cols = n * CW + (n - 1) * GAP + PAD * 2;
      const rows = CH + PAD * 2;
      svg.setAttribute('viewBox', '0 0 ' + cols * U + ' ' + rows * U);
      svg.innerHTML =
        '<defs>' +
        '<filter id="' + id + 'f" x="-20%" y="-40%" width="140%" height="180%">' +
        '<feGaussianBlur in="SourceGraphic" stdDeviation="2.4" result="b"/>' +
        '<feMerge><feMergeNode in="b"/><feMergeNode in="b"/><feMergeNode in="SourceGraphic"/></feMerge>' +
        '</filter>' +
        '<radialGradient id="' + id + 'g" cx="40%" cy="35%" r="65%">' +
        '<stop offset="0" stop-color="#ffe2d6"/><stop offset=".38" stop-color="#ff5038"/><stop offset="1" stop-color="#d2190c"/>' +
        '</radialGradient>' +
        '</defs>';

      const off = el('g', { class: 'led-off' });
      for (let y = 0; y < rows; y++) {
        for (let x = 0; x < cols; x++) {
          off.appendChild(el('circle', { cx: x * U + U / 2, cy: y * U + U / 2, r: R }));
        }
      }
      svg.appendChild(off);
      lit = el('g', { class: 'led-on', filter: 'url(#' + id + 'f)', fill: 'url(#' + id + 'g)' });
      svg.appendChild(lit);
      current = null;
    }

    function set(text) {
      text = String(text);
      if (text.length !== chars) build(text.length);
      if (text === current) return false;
      const animate = current !== null;
      current = text;

      const frag = document.createDocumentFragment();
      for (let i = 0; i < text.length; i++) {
        const glyph = FONT[text[i]] || FONT[' '];
        const ox = PAD + i * (CW + GAP);
        for (let y = 0; y < CH; y++) {
          for (let x = 0; x < CW; x++) {
            if (glyph[y][x] !== '1') continue;
            const col = ox + x;
            const c = el('circle', { cx: col * U + U / 2, cy: (PAD + y) * U + U / 2, r: R });
            if (animate) {
              c.setAttribute('class', 'anim');
              c.style.animationDelay = col * 16 + 'ms';
            }
            frag.appendChild(c);
          }
        }
      }
      lit.replaceChildren(frag);
      if (animate) {
        // garante os pontos acesos mesmo se o navegador pausar animações
        clearTimeout(settle);
        settle = setTimeout(() => {
          lit.querySelectorAll('.anim').forEach((c) => { c.removeAttribute('class'); c.style.animationDelay = ''; });
        }, cols * 16 + 650);
      }
      return animate;
    }

    return { set };
  }

  return { create };
})();
