/*
 * Watch Face Studio — pure model logic (no DOM).
 * Works in the browser (window.WFSModel) and in Node (module.exports).
 */
(function (root) {
  'use strict';

  var SIZE = 466;
  var RADIUS = SIZE / 2;
  var FORMAT = 'wfs-project';
  var VERSION = 1;
  var nextId = 1;

  var LAYER_TYPES = ['image', 'hand', 'text', 'rect', 'circle'];
  var HAND_KINDS = ['hour', 'minute', 'second', 'static'];
  var TEXT_TOKENS = ['HH', 'mm', 'ss', 'Y', 'MM', 'DD'];

  function createLayer(type, props) {
    if (LAYER_TYPES.indexOf(type) === -1) {
      throw new Error('Unknown layer type: ' + type);
    }
    var base = {
      id: 'L' + nextId++,
      type: type,
      name: type,
      x: 133,
      y: 133,
      w: 200,
      h: 200,
      rotation: 0,
      opacity: 1,
      visible: true,
      src: null,
      // text
      text: type === 'text' ? '{HH}:{mm}' : '',
      fontSize: 64,
      color: '#ffffff',
      align: 'center',
      // shapes
      fill: '#ffffff',
      stroke: '#ffffff',
      strokeWidth: 2,
      // hand
      hand: 'hour',
      pivotX: 0.5,
      pivotY: 0.9
    };
    return Object.assign(base, props || {});
  }

  function resetIds(startAt) {
    nextId = startAt || 1;
  }

  function resolveText(template, date) {
    var p = function (n) { return String(n).padStart(2, '0'); };
    var map = {
      HH: p(date.getHours()),
      mm: p(date.getMinutes()),
      ss: p(date.getSeconds()),
      Y: String(date.getFullYear()),
      MM: p(date.getMonth() + 1),
      DD: p(date.getDate())
    };
    return String(template).replace(/\{(HH|mm|ss|Y|MM|DD)\}/g, function (_, k) {
      return map[k];
    });
  }

  /** Clock angle in degrees (0 = 12 o'clock, clockwise). Static hands return 0. */
  function handAngle(kind, date) {
    var s = date.getSeconds() + date.getMilliseconds() / 1000;
    var m = date.getMinutes() + s / 60;
    var h = (date.getHours() % 12) + m / 60;
    if (kind === 'hour') return h * 30;
    if (kind === 'minute') return m * 6;
    if (kind === 'second') return s * 6;
    return 0;
  }

  /** Corners of the layer's box after rotation, in canvas coordinates. */
  function layerCorners(l) {
    var cx = l.x + l.w / 2;
    var cy = l.y + l.h / 2;
    var a = (l.rotation || 0) * Math.PI / 180;
    var cos = Math.cos(a), sin = Math.sin(a);
    var pts = [[-l.w / 2, -l.h / 2], [l.w / 2, -l.h / 2], [l.w / 2, l.h / 2], [-l.w / 2, l.h / 2]];
    return pts.map(function (p) {
      return [cx + p[0] * cos - p[1] * sin, cy + p[0] * sin + p[1] * cos];
    });
  }

  /** True when any corner of the layer's box lies outside the watch circle. */
  function leavesCircle(l) {
    return layerCorners(l).some(function (c) {
      var dx = c[0] - RADIUS, dy = c[1] - RADIUS;
      return Math.sqrt(dx * dx + dy * dy) > RADIUS;
    });
  }

  function warningsFor(layers) {
    var out = [];
    layers.forEach(function (l) {
      if (!l.visible) return;
      if (l.type === 'image' && !l.src) out.push(l.name + ': görsel yüklenmemiş.');
      if (l.type === 'hand' && !l.src) out.push(l.name + ': el görseli yüklenmemiş.');
      if (leavesCircle(l)) out.push(l.name + ': kenarı yuvarlak ekran dışına taşıyor.');
    });
    return out;
  }

  /** Markdown handoff spec: one row per layer, in drawing order (bottom first). */
  function designSpec(layers, meta) {
    meta = meta || {};
    var lines = [];
    lines.push('# ' + (meta.title || 'Watch face spec'));
    lines.push('');
    lines.push('Tuval: ' + SIZE + ' x ' + SIZE + ' px, yuvarlak ekran. Koordinatlar sol üstten başlar.');
    lines.push('');
    lines.push('| # | Ad | Tür | x | y | w | h | Döndürme | Opaklık | Görünür |');
    lines.push('|---|----|-----|---|---|---|---|----------|---------|---------|');
    layers.forEach(function (l, i) {
      lines.push([
        i + 1, l.name, l.type,
        Math.round(l.x), Math.round(l.y), Math.round(l.w), Math.round(l.h),
        Math.round(l.rotation) + '°', Math.round(l.opacity * 100) + '%', l.visible ? 'evet' : 'hayır'
      ].join(' | ').replace(/^/, '| ').replace(/$/, ' |'));
    });
    var dyn = layers.filter(function (l) {
      return l.type === 'text' && /\{(HH|mm|ss|Y|MM|DD)\}/.test(l.text);
    });
    if (dyn.length) {
      lines.push('');
      lines.push('## Dinamik metinler');
      dyn.forEach(function (l) {
        lines.push('- ' + l.name + ': `' + l.text + '`');
      });
    }
    var hands = layers.filter(function (l) { return l.type === 'hand'; });
    if (hands.length) {
      lines.push('');
      lines.push('## El dönüşleri');
      hands.forEach(function (l) {
        lines.push('- ' + l.name + ': ' + l.hand + ', pivot (' + l.pivotX + ', ' + l.pivotY + ') oranında');
      });
    }
    var warn = warningsFor(layers);
    if (warn.length) {
      lines.push('');
      lines.push('## Uyarılar');
      warn.forEach(function (w) { lines.push('- ' + w); });
    }
    lines.push('');
    return lines.join('\n');
  }

  function exportProject(layers, meta) {
    return {
      format: FORMAT,
      version: VERSION,
      size: SIZE,
      meta: meta || {},
      layers: layers.map(function (l) {
        var copy = Object.assign({}, l);
        return copy;
      })
    };
  }

  function importProject(obj) {
    if (!obj || obj.format !== FORMAT) throw new Error('Geçersiz proje dosyası.');
    if (obj.version !== VERSION) throw new Error('Desteklenmeyen sürüm: ' + obj.version);
    if (!Array.isArray(obj.layers)) throw new Error('Katmanlar eksik.');
    var maxId = 0;
    var layers = obj.layers.map(function (raw) {
      if (LAYER_TYPES.indexOf(raw.type) === -1) throw new Error('Bilinmeyen tür: ' + raw.type);
      var n = parseInt(String(raw.id).replace(/^L/, ''), 10);
      if (!isNaN(n) && n > maxId) maxId = n;
      return Object.assign(createLayerWithoutId(raw.type), raw);
    });
    nextId = maxId + 1;
    return { layers: layers, meta: obj.meta || {} };
  }

  function createLayerWithoutId(type) {
    var l = createLayer(type);
    nextId--; // createLayer consumed one id; the imported id replaces it
    return l;
  }

  var api = {
    SIZE: SIZE,
    RADIUS: RADIUS,
    LAYER_TYPES: LAYER_TYPES,
    HAND_KINDS: HAND_KINDS,
    TEXT_TOKENS: TEXT_TOKENS,
    createLayer: createLayer,
    resetIds: resetIds,
    resolveText: resolveText,
    handAngle: handAngle,
    layerCorners: layerCorners,
    leavesCircle: leavesCircle,
    warningsFor: warningsFor,
    designSpec: designSpec,
    exportProject: exportProject,
    importProject: importProject
  };

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = api;
  } else {
    root.WFSModel = api;
  }
})(typeof window !== 'undefined' ? window : globalThis);
