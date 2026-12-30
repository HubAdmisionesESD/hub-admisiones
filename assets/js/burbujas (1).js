/* ── Burbujas de jefes de equipo (JE) ──
 * Lista editable y compartida: Vero, Lisel y Matías (editables) + burbujas nuevas (forma, color y nombre a elegir).
 * Se guarda en el Worker de Cloudflare (clave esd_je_burbujas_v1) con copia local de respaldo.
 * Crear, editar o borrar pide la contraseña común del Hub. */
(function () {
  'use strict';
  var KEY = 'esd_je_burbujas_v1';
  var WORKER_URL = ((window.HUB_CONFIG || {}).WORKER_URL || '').replace(/\/+$/, '');

  /* ───────── Formas (viewBox 0 0 100 100) ───────── */
  function estrella(n, R, r) {
    var p = [];
    for (var i = 0; i < n * 2; i++) {
      var a = -Math.PI / 2 + i * Math.PI / n, rad = i % 2 ? r : R;
      p.push((50 + rad * Math.cos(a)).toFixed(1) + ' ' + (52 + rad * Math.sin(a)).toFixed(1));
    }
    return 'M' + p.join(' L') + ' Z';
  }
  var FORMAS = [
    { id: 'hexagono', nombre: 'Hexágono', d: 'M50 3 L92 27 L92 73 L50 97 L8 73 L8 27 Z' },
    { id: 'rombo', nombre: 'Rombo', d: 'M50 2 L98 50 L50 98 L2 50 Z' },
    { id: 'escudo', nombre: 'Escudo', d: 'M50 3 L92 15 L92 50 C92 74 73 89 50 97 C27 89 8 74 8 50 L8 15 Z' },
    { id: 'circulo', nombre: 'Círculo', d: 'M50 4 A46 46 0 1 1 49.9 4 Z' },
    { id: 'cuadrado', nombre: 'Cuadrado', d: 'M22 5 H78 Q95 5 95 22 V78 Q95 95 78 95 H22 Q5 95 5 78 V22 Q5 5 22 5 Z' },
    { id: 'octogono', nombre: 'Octógono', d: 'M32 4 L68 4 L96 32 L96 68 L68 96 L32 96 L4 68 L4 32 Z' },
    { id: 'triangulo', nombre: 'Triángulo', d: 'M50 6 L95 88 L5 88 Z' },
    { id: 'estrella', nombre: 'Estrella', d: estrella(5, 48, 27) },
    { id: 'gota', nombre: 'Gota', d: 'M50 3 C50 3 14 42 14 63 C14 83 30 97 50 97 C70 97 86 83 86 63 C86 42 50 3 50 3 Z' },
    { id: 'blob', nombre: 'Abstracta', d: 'M52 4 C74 2 96 20 94 46 C93 70 80 94 54 96 C28 98 6 80 5 54 C4 28 28 6 52 4 Z' },
    { id: 'flor', nombre: 'Flor', d: 'M50 8 C62 -2 80 6 78 22 C94 20 102 38 92 50 C102 62 94 80 78 78 C80 94 62 102 50 92 C38 102 20 94 22 78 C6 80 -2 62 8 50 C-2 38 6 20 22 22 C20 6 38 -2 50 8 Z' }
  ];
  function forma(id) { for (var i = 0; i < FORMAS.length; i++) if (FORMAS[i].id === id) return FORMAS[i]; return FORMAS[9]; }

  var COLORES = ['original', '#8B5CF6', '#F97316', '#EF4444', '#EC4899', '#10B981', '#06B6D4', '#3B82F6', '#EAB308'];

  /* ───────── Datos ───────── */
  var DEFAULTS = [
    { id: 'vero', nombre: 'Vero', forma: 'hexagono', color: 'original', href: 'vero/index.html', fijo: true },
    { id: 'lisel', nombre: 'Lisel', forma: 'rombo', color: 'original', href: 'lisel/index.html', fijo: true },
    { id: 'matias', nombre: 'Matías', forma: 'escudo', color: 'original', href: 'matias/index.html', fijo: true }
  ];
  function clone(o) { return JSON.parse(JSON.stringify(o)); }
  function norm(list) {
    if (!Array.isArray(list)) return clone(DEFAULTS);
    var out = list.filter(function (x) { return x && x.id && x.nombre; });
    DEFAULTS.slice().reverse().forEach(function (d) {
      if (!out.some(function (x) { return x.id === d.id; })) out.unshift(clone(d));
    });
    out.forEach(function (x) {
      for (var i = 0; i < DEFAULTS.length; i++) if (DEFAULTS[i].id === x.id) { x.fijo = true; x.href = DEFAULTS[i].href; }
      if (!x.fijo) x.href = 'equipo/index.html?id=' + encodeURIComponent(x.id);
    });
    return out;
  }
  var items;
  try { items = norm(JSON.parse(localStorage.getItem(KEY) || 'null')); } catch (e) { items = clone(DEFAULTS); }
  function saveLocal() { try { localStorage.setItem(KEY, JSON.stringify(items)); } catch (e) { /* sin almacenamiento */ } }

  function applyOp(list, op) {
    if (op.t === 'del') return list.filter(function (x) { return x.id !== op.id; });
    var found = false;
    var out = list.map(function (x) { if (x.id === op.item.id) { found = true; return op.item; } return x; });
    if (!found) out.push(op.item);
    return out;
  }
  function parseRemote(data) {
    if (!data || data.value == null) return null;
    try { var v = typeof data.value === 'string' ? JSON.parse(data.value) : data.value; return Array.isArray(v) ? norm(v) : null; }
    catch (e) { return null; }
  }
  var pending = 0;
  function change(op) {
    items = norm(applyOp(items.slice(), op));
    saveLocal(); render();
    if (!WORKER_URL) return;
    pending++;
    fetch(WORKER_URL + '/kv?key=' + encodeURIComponent(KEY))
      .then(function (r) { return r.json(); })
      .then(function (data) {
        var base = parseRemote(data);
        var merged = base ? norm(applyOp(base, op)) : items;
        return fetch(WORKER_URL + '/kv', {
          method: 'POST', headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ key: KEY, value: merged })
        }).then(function () { items = merged; saveLocal(); });
      })
      .catch(function () { /* sin red: queda la copia local */ })
      .then(function () { pending--; render(); });
  }
  function loadRemote(cb) {
    if (!WORKER_URL || pending) { if (cb) cb(items); return; }
    fetch(WORKER_URL + '/kv?key=' + encodeURIComponent(KEY))
      .then(function (r) { return r.json(); })
      .then(function (data) {
        var v = parseRemote(data);
        if (v && !pending) { items = v; saveLocal(); render(); }
      })
      .catch(function () { /* se usa la copia local */ })
      .then(function () { if (cb) cb(items); });
  }

  /* ───────── Colores ───────── */
  function rgb(h) { var n = parseInt(h.slice(1), 16); return [n >> 16 & 255, n >> 8 & 255, n & 255]; }
  function hex(a) { return '#' + a.map(function (v) { return ('0' + Math.round(v).toString(16)).slice(-2); }).join(''); }
  function mezcla(h, con, t) { var a = rgb(h); return hex(a.map(function (v, i) { return v + (con[i] - v) * t; })); }
  function paleta(color) {
    if (color === 'original' || !/^#[0-9a-f]{6}$/i.test(color)) {
      return { f1: '#FFFFFF', f2: '#EDE9FE', s1: '#FB923C', s2: '#8B5CF6', txt: '#2E1F7A', glow: '139,92,246' };
    }
    var c = rgb(color);
    return { f1: '#FFFFFF', f2: mezcla(color, [255, 255, 255], 0.86), s1: color, s2: mezcla(color, [0, 0, 0], 0.35), txt: mezcla(color, [0, 0, 0], 0.62), glow: c.join(',') };
  }
  function esc(s) { return String(s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }

  function svgForma(it, uid) {
    var p = paleta(it.color);
    return '<svg class="sh" viewBox="0 0 100 100" aria-hidden="true"><defs>' +
      '<linearGradient id="bf' + uid + '" x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stop-color="' + p.f1 + '"/><stop offset="100%" stop-color="' + p.f2 + '"/></linearGradient>' +
      '<linearGradient id="bs' + uid + '" x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stop-color="' + p.s1 + '"/><stop offset="100%" stop-color="' + p.s2 + '"/></linearGradient></defs>' +
      '<path d="' + forma(it.forma).d + '" fill="url(#bf' + uid + ')" stroke="url(#bs' + uid + ')" stroke-width="2.6" stroke-linejoin="round" vector-effect="non-scaling-stroke"/></svg>';
  }

  /* ───────── Pintado de la cuadrícula ───────── */
  var PENCIL = '<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><path d="M11 4H4a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7"/><path d="M18.5 2.5a2.121 2.121 0 0 1 3 3L12 15l-4 1 1-4z"/></svg>';
  var grid = document.getElementById('jeGrid');

  function render() {
    if (!grid) return;
    var h = '';
    items.forEach(function (it, i) {
      var p = paleta(it.color);
      h += '<div class="je-item" data-id="' + esc(it.id) + '" style="--glow:rgba(' + p.glow + ',.45);--glow-h:rgba(' + p.glow + ',.85)">' +
        '<a class="shape-wrap" href="' + esc(it.href) + '" aria-label="Equipo de ' + esc(it.nombre) + ', matrículas">' +
        '<div class="beat" style="animation-delay:' + (i * 0.35).toFixed(2) + 's"><div class="shape">' + svgForma(it, i) +
        '<span class="sh-name" style="color:' + p.txt + '">' + esc(it.nombre) + '</span></div></div><span class="num">0</span></a>' +
        '<button type="button" class="je-edit" data-edit="' + esc(it.id) + '" aria-label="Editar ' + esc(it.nombre) + '" title="Editar">' + PENCIL + '</button></div>';
    });
    h += '<div class="je-item"><button type="button" class="shape-wrap je-add" id="jeAdd" aria-label="Crear burbuja nueva">' +
      '<div class="beat"><div class="shape"><svg class="sh" viewBox="0 0 100 100" aria-hidden="true"><path d="M6 12 L94 12 L50 94 Z" fill="rgba(139,92,246,0.06)" stroke="#8B5CF6" stroke-width="2" stroke-dasharray="6 6" stroke-linejoin="round" vector-effect="non-scaling-stroke"/></svg>' +
      '<span class="je-plus" style="position:relative;top:-12px">+</span></div></div><span class="je-add-t">Nueva burbuja</span></button></div>';
    grid.innerHTML = h;
  }

  /* ───────── Editor ───────── */
  var ed = null;
  function cerrarEditor() { if (ed) { ed.remove(); ed = null; } document.removeEventListener('keydown', onKey); }
  function onKey(e) { if (e.key === 'Escape') cerrarEditor(); }

  function abrirEditor(it) {
    cerrarEditor();
    var nuevo = !it;
    var d = nuevo ? { id: 'je' + Date.now().toString(36) + Math.random().toString(36).slice(2, 5), nombre: '', forma: 'blob', color: '#8B5CF6' } : clone(it);

    ed = document.createElement('div');
    ed.className = 'be-overlay';
    ed.innerHTML = '<div class="be-modal" role="dialog" aria-modal="true" aria-label="' + (nuevo ? 'Nueva burbuja' : 'Editar burbuja') + '">' +
      '<h3>' + (nuevo ? 'Nueva burbuja' : 'Editar burbuja') + '</h3>' +
      '<div class="be-body"><div class="be-prev"><div class="be-prev-box"></div></div><div class="be-form">' +
      '<label class="be-l" for="beNombre">Nombre</label><input id="beNombre" class="be-in" type="text" maxlength="14" autocomplete="off" placeholder="Nombre">' +
      '<div class="be-l">Forma</div><div class="be-formas" id="beFormas"></div>' +
      '<div class="be-l">Color</div><div class="be-colores" id="beColores"></div></div></div>' +
      '<div class="be-err" id="beErr" hidden>Escribe un nombre.</div>' +
      '<div class="be-btns"><button type="button" class="be-btn del" id="beDel" hidden>Eliminar</button><span class="be-sp"></span>' +
      '<button type="button" class="be-btn cancel" id="beCancel">Cancelar</button><button type="button" class="be-btn ok" id="beOk">Guardar</button></div></div>';
    document.body.appendChild(ed);
    document.addEventListener('keydown', onKey);

    var $ = function (id) { return ed.querySelector('#' + id); };
    var inp = $('beNombre'); inp.value = d.nombre;

    function pinta() {
      var prev = ed.querySelector('.be-prev-box'), p = paleta(d.color);
      prev.style.setProperty('--glow', 'rgba(' + p.glow + ',.45)');
      prev.innerHTML = '<div class="shape">' + svgForma(d, 'p') + '<span class="sh-name" style="color:' + p.txt + '">' + esc(inp.value || 'Nombre') + '</span></div>';
      var fh = '';
      FORMAS.forEach(function (f) {
        fh += '<button type="button" class="be-forma' + (f.id === d.forma ? ' on' : '') + '" data-f="' + f.id + '" title="' + f.nombre + '" aria-label="' + f.nombre + '"><svg viewBox="0 0 100 100" aria-hidden="true"><path d="' + f.d + '" fill="none" stroke="currentColor" stroke-width="5" stroke-linejoin="round"/></svg></button>';
      });
      $('beFormas').innerHTML = fh;
      var ch = '';
      COLORES.forEach(function (c) {
        var bg = c === 'original' ? 'linear-gradient(135deg,#FB923C,#8B5CF6)' : c;
        ch += '<button type="button" class="be-color' + (c === d.color ? ' on' : '') + '" data-c="' + c + '" style="background:' + bg + '" title="' + (c === 'original' ? 'Original' : c) + '" aria-label="Color ' + (c === 'original' ? 'original' : c) + '"></button>';
      });
      var propio = COLORES.indexOf(d.color) < 0;
      ch += '<label class="be-color be-custom' + (propio ? ' on' : '') + '" title="Elegir otro color" style="' + (propio ? 'background:' + d.color : '') + '"><input type="color" id="beCustom" value="' + (/^#[0-9a-f]{6}$/i.test(d.color) ? d.color : '#8b5cf6') + '" aria-label="Elegir otro color"><span>' + (propio ? '' : '+') + '</span></label>';
      $('beColores').innerHTML = ch;
    }
    pinta();

    inp.addEventListener('input', function () {
      var s = ed.querySelector('.be-prev-box .sh-name'); if (s) s.textContent = inp.value || 'Nombre';
      $('beErr').hidden = true;
    });
    ed.addEventListener('click', function (e) {
      if (e.target === ed) { cerrarEditor(); return; }
      var f = e.target.closest('[data-f]'); if (f) { d.forma = f.getAttribute('data-f'); pinta(); return; }
      var c = e.target.closest('[data-c]'); if (c) { d.color = c.getAttribute('data-c'); pinta(); }
    });
    ed.addEventListener('input', function (e) {
      if (e.target.id === 'beCustom') {
        d.color = e.target.value;
        var prev = ed.querySelector('.be-prev-box'), p = paleta(d.color);
        prev.style.setProperty('--glow', 'rgba(' + p.glow + ',.45)');
        prev.innerHTML = '<div class="shape">' + svgForma(d, 'p') + '<span class="sh-name" style="color:' + p.txt + '">' + esc(inp.value || 'Nombre') + '</span></div>';
      }
    });
    ed.addEventListener('change', function (e) { if (e.target.id === 'beCustom') { d.color = e.target.value; pinta(); } });

    $('beCancel').addEventListener('click', cerrarEditor);
    $('beOk').addEventListener('click', function () {
      var nombre = inp.value.trim();
      if (!nombre) { $('beErr').hidden = false; inp.focus(); return; }
      d.nombre = nombre;
      if (nuevo) d.href = 'equipo/index.html?id=' + encodeURIComponent(d.id);
      else d.href = it.href;
      if (it && it.fijo) d.fijo = true;
      cerrarEditor();
      change({ t: 'up', item: d });
    });
    var del = $('beDel');
    if (!nuevo && !it.fijo) {
      del.hidden = false;
      var armado = false;
      del.addEventListener('click', function () {
        if (!armado) { armado = true; del.textContent = '¿Seguro? Pulsa otra vez'; return; }
        cerrarEditor();
        change({ t: 'del', id: it.id });
      });
    }
    setTimeout(function () { inp.focus(); }, 30);
  }

  function protegido(msg, fn) {
    if (window.HubAuth) window.HubAuth.ask(msg, fn); else fn();
  }

  if (grid) {
    grid.addEventListener('click', function (e) {
      var b = e.target.closest('[data-edit]');
      if (b) {
        var id = b.getAttribute('data-edit');
        var it = items.filter(function (x) { return x.id === id; })[0];
        if (it) protegido('Introduce la contraseña para editar la burbuja de ' + it.nombre + '.', function () { abrirEditor(it); });
        return;
      }
      if (e.target.closest('#jeAdd')) protegido('Introduce la contraseña para crear una burbuja nueva.', function () { abrirEditor(null); });
    });
    render();
    loadRemote();
  }

  window.HubBurbujas = { load: loadRemote, lista: function () { return items; } };
})();
