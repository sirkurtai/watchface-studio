(function () {
  'use strict';

  var M = window.WFSModel;
  var SIZE = M.SIZE;
  var HISTORY_LIMIT = 50;

  var canvas = document.getElementById('stage');
  var ctx = canvas.getContext('2d');
  var layerList = document.getElementById('layers');
  var propsEl = document.getElementById('props');
  var warnEl = document.getElementById('warnings');
  var fileInput = document.getElementById('file');
  var liveToggle = document.getElementById('live');
  var maskToggle = document.getElementById('mask');

  var layers = [];
  var selectedId = null;
  var images = {};          // layer id -> HTMLImageElement
  var history = [];
  var future = [];
  var pendingAddType = null;
  var pendingHandKind = 'hour';

  // ---------- state & history ----------

  function snapshot() {
    return JSON.stringify(layers);
  }

  function pushHistory() {
    history.push(snapshot());
    if (history.length > HISTORY_LIMIT) history.shift();
    future = [];
  }

  function restore(json) {
    layers = JSON.parse(json);
    layers.forEach(function (l) { if (l.src && !images[l.id]) loadImage(l); });
    if (!layers.some(function (l) { return l.id === selectedId; })) selectedId = null;
    renderAll();
  }

  function undo() {
    if (!history.length) return;
    future.push(snapshot());
    restore(history.pop());
  }

  function redo() {
    if (!future.length) return;
    history.push(snapshot());
    restore(future.pop());
  }

  function selected() {
    return layers.find(function (l) { return l.id === selectedId; }) || null;
  }

  function loadImage(layer) {
    var img = new Image();
    img.onload = function () { draw(); };
    img.src = layer.src;
    images[layer.id] = img;
  }

  // ---------- drawing ----------

  function drawLayer(l, now, forEditor) {
    if (!l.visible) return;
    ctx.save();
    ctx.globalAlpha = l.opacity;

    if (l.type === 'hand') {
      var angle = l.hand === 'static' ? l.rotation : M.handAngle(l.hand, now) + l.rotation;
      var px = l.x + l.w * l.pivotX;
      var py = l.y + l.h * l.pivotY;
      ctx.translate(px, py);
      ctx.rotate(angle * Math.PI / 180);
      var img = images[l.id];
      if (img && img.complete && img.naturalWidth) {
        ctx.drawImage(img, -l.w * l.pivotX, -l.h * l.pivotY, l.w, l.h);
      }
    } else {
      ctx.translate(l.x + l.w / 2, l.y + l.h / 2);
      ctx.rotate(l.rotation * Math.PI / 180);
      var half = { x: -l.w / 2, y: -l.h / 2, w: l.w, h: l.h };
      if (l.type === 'image') {
        var im = images[l.id];
        if (im && im.complete && im.naturalWidth) {
          ctx.drawImage(im, half.x, half.y, half.w, half.h);
        }
      } else if (l.type === 'rect') {
        ctx.fillStyle = l.fill;
        ctx.fillRect(half.x, half.y, half.w, half.h);
        if (l.strokeWidth > 0) {
          ctx.strokeStyle = l.stroke;
          ctx.lineWidth = l.strokeWidth;
          ctx.strokeRect(half.x, half.y, half.w, half.h);
        }
      } else if (l.type === 'circle') {
        ctx.beginPath();
        ctx.ellipse(0, 0, l.w / 2, l.h / 2, 0, 0, Math.PI * 2);
        ctx.fillStyle = l.fill;
        ctx.fill();
        if (l.strokeWidth > 0) {
          ctx.strokeStyle = l.stroke;
          ctx.lineWidth = l.strokeWidth;
          ctx.stroke();
        }
      } else if (l.type === 'text') {
        ctx.fillStyle = l.color;
        ctx.font = l.fontSize + 'px sans-serif';
        ctx.textAlign = l.align;
        ctx.textBaseline = 'middle';
        var x = l.align === 'left' ? half.x : l.align === 'right' ? half.x + half.w : 0;
        ctx.fillText(M.resolveText(l.text, now), x, 0);
      }
    }
    ctx.restore();

    if (forEditor && l.id === selectedId) {
      drawSelection(l);
    }
  }

  function drawSelection(l) {
    var pts = M.layerCorners(l);
    ctx.save();
    ctx.strokeStyle = '#3b82f6';
    ctx.lineWidth = 2;
    ctx.setLineDash([6, 4]);
    ctx.beginPath();
    pts.forEach(function (p, i) {
      if (i === 0) ctx.moveTo(p[0], p[1]); else ctx.lineTo(p[0], p[1]);
    });
    ctx.closePath();
    ctx.stroke();
    ctx.restore();
  }

  function draw(forEditor) {
    if (forEditor === undefined) forEditor = true;
    var now = new Date();
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, SIZE, SIZE);
    var masked = forEditor && maskToggle.checked;
    ctx.fillStyle = masked ? '#1f2937' : '#000000';
    ctx.fillRect(0, 0, SIZE, SIZE);
    if (masked) {
      ctx.fillStyle = '#000000';
      ctx.beginPath();
      ctx.arc(SIZE / 2, SIZE / 2, SIZE / 2, 0, Math.PI * 2);
      ctx.fill();
    }

    ctx.save();
    if (masked) {
      ctx.beginPath();
      ctx.arc(SIZE / 2, SIZE / 2, SIZE / 2, 0, Math.PI * 2);
      ctx.clip();
    }
    layers.forEach(function (l) { drawLayer(l, now, forEditor); });
    ctx.restore();

    if (forEditor) {
      ctx.save();
      ctx.strokeStyle = '#334155';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.arc(SIZE / 2, SIZE / 2, SIZE / 2 - 1, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }
  }

  // ---------- panels ----------

  function renderLayers() {
    layerList.innerHTML = '';
    for (var i = layers.length - 1; i >= 0; i--) {
      (function (l) {
        var li = document.createElement('li');
        li.className = 'layer' + (l.id === selectedId ? ' sel' : '');
        var name = document.createElement('span');
        name.textContent = l.name + ' · ' + l.type;
        var vis = document.createElement('button');
        vis.textContent = l.visible ? 'Gizle' : 'Göster';
        vis.onclick = function (e) {
          e.stopPropagation();
          pushHistory();
          l.visible = !l.visible;
          renderAll();
        };
        li.appendChild(name);
        li.appendChild(vis);
        li.onclick = function () { selectedId = l.id; renderAll(); };
        layerList.appendChild(li);
      })(layers[i]);
    }
  }

  function field(label, prop, value, type, extra) {
    var attrs = Object.assign({ type: type || 'number' }, extra || {});
    var attrStr = Object.keys(attrs).map(function (k) { return k + '="' + attrs[k] + '"'; }).join(' ');
    return '<label>' + label + '<input data-prop="' + prop + '" value="' + value + '" ' + attrStr + '></label>';
  }

  function renderProps() {
    var l = selected();
    if (!l) {
      propsEl.innerHTML = '<p class="muted">Bir katman seçin ya da yeni ekleyin.</p>';
      return;
    }
    var html = '';
    html += '<label>Ad<input data-prop="name" value="' + escapeAttr(l.name) + '"></label>';
    html += '<div class="grid2">' +
      field('x', 'x', round(l.x)) + field('y', 'y', round(l.y)) +
      field('genişlik', 'w', round(l.w)) + field('yükseklik', 'h', round(l.h)) +
      field('döndürme°', 'rotation', round(l.rotation)) +
      field('opaklık', 'opacity', l.opacity, 'number', { step: '0.05', min: '0', max: '1' }) +
      '</div>';
    html += '<label class="inline"><input type="checkbox" data-prop="visible"' + (l.visible ? ' checked' : '') + '> Görünür</label>';

    if (l.type === 'text') {
      html += '<label>Metin (ör. {HH}:{mm})<input data-prop="text" value="' + escapeAttr(l.text) + '"></label>';
      html += '<div class="grid2">' + field('punto', 'fontSize', l.fontSize) +
        field('renk', 'color', l.color, 'text') + '</div>';
      html += '<label>Hizalama<select data-prop="align">' +
        ['left', 'center', 'right'].map(function (a) {
          return '<option value="' + a + '"' + (a === l.align ? ' selected' : '') + '>' + a + '</option>';
        }).join('') + '</select></label>';
      html += '<p class="muted small">Tokenler: {HH} {mm} {ss} {Y} {MM} {DD}</p>';
    }
    if (l.type === 'rect' || l.type === 'circle') {
      html += '<div class="grid2">' + field('dolgu', 'fill', l.fill, 'text') +
        field('çizgi', 'stroke', l.stroke, 'text') + field('çizgi kalınlığı', 'strokeWidth', l.strokeWidth) + '</div>';
    }
    if (l.type === 'hand') {
      html += '<label>El<select data-prop="hand">' +
        M.HAND_KINDS.map(function (k) {
          return '<option value="' + k + '"' + (k === l.hand ? ' selected' : '') + '>' + k + '</option>';
        }).join('') + '</select></label>';
      html += '<div class="grid2">' + field('pivot x (0-1)', 'pivotX', l.pivotX, 'number', { step: '0.05' }) +
        field('pivot y (0-1)', 'pivotY', l.pivotY, 'number', { step: '0.05' }) + '</div>';
    }
    html += '<div class="row"><button data-act="up">Yukarı</button><button data-act="down">Aşağı</button>' +
      '<button data-act="dup">Kopyala</button><button data-act="del" class="danger">Sil</button></div>';
    propsEl.innerHTML = html;
  }

  function renderWarnings() {
    var w = M.warningsFor(layers);
    warnEl.innerHTML = w.length
      ? w.map(function (x) { return '<li>' + escapeHtml(x) + '</li>'; }).join('')
      : '<li class="muted">Uyarı yok.</li>';
  }

  function renderAll() {
    renderLayers();
    renderProps();
    renderWarnings();
    draw();
  }

  function round(n) { return Math.round(n * 10) / 10; }
  function escapeAttr(s) { return String(s).replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;'); }
  function escapeHtml(s) { return String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;'); }

  // ---------- adding & editing ----------

  function addLayer(type, props) {
    pushHistory();
    var count = layers.filter(function (l) { return l.type === type; }).length + 1;
    var l = M.createLayer(type, Object.assign({ name: type + ' ' + count }, props || {}));
    layers.push(l);
    selectedId = l.id;
    renderAll();
    return l;
  }

  function addImageFromFile(file, type, extra) {
    var reader = new FileReader();
    reader.onload = function () {
      var l = addLayer(type, Object.assign({ src: reader.result }, extra || {}));
      loadImage(l);
    };
    reader.readAsDataURL(file);
  }

  document.getElementById('add-image').onclick = function () {
    pendingAddType = { type: 'image' };
    fileInput.click();
  };
  document.getElementById('add-hand').onclick = function () {
    pendingAddType = { type: 'hand', hand: pendingHandKind };
    fileInput.click();
  };
  document.getElementById('add-text').onclick = function () { addLayer('text', { w: 300, h: 80 }); };
  document.getElementById('add-rect').onclick = function () { addLayer('rect', { w: 200, h: 40, fill: '#1e293b', stroke: '#1e293b', strokeWidth: 0 }); };
  document.getElementById('add-circle').onclick = function () { addLayer('circle', { w: 120, h: 120, fill: 'rgba(255,255,255,0.1)', stroke: '#ffffff', strokeWidth: 2 }); };

  fileInput.onchange = function () {
    var file = fileInput.files[0];
    if (file && pendingAddType) {
      addImageFromFile(file, pendingAddType.type, pendingAddType.hand ? { hand: pendingAddType.hand, w: 20, h: 160, pivotX: 0.5, pivotY: 0.9 } : { w: 200, h: 200, x: 133, y: 133 });
    }
    pendingAddType = null;
    fileInput.value = '';
  };

  propsEl.addEventListener('change', function (e) {
    var l = selected();
    if (!l) return;
    var prop = e.target.getAttribute('data-prop');
    if (!prop) return;
    pushHistory();
    var v;
    if (e.target.type === 'checkbox') v = e.target.checked;
    else if (e.target.type === 'number') v = parseFloat(e.target.value);
    else v = e.target.value;
    if (typeof v === 'number' && isNaN(v)) return renderProps();
    if (prop === 'opacity') v = Math.min(1, Math.max(0, v));
    if (prop === 'pivotX' || prop === 'pivotY') v = Math.min(1, Math.max(0, v));
    l[prop] = v;
    renderAll();
  });

  propsEl.addEventListener('click', function (e) {
    var act = e.target.getAttribute('data-act');
    var l = selected();
    if (!act || !l) return;
    var i = layers.indexOf(l);
    pushHistory();
    if (act === 'del') {
      layers.splice(i, 1);
      delete images[l.id];
      selectedId = null;
    } else if (act === 'up' && i < layers.length - 1) {
      layers.splice(i, 1); layers.splice(i + 1, 0, l);
    } else if (act === 'down' && i > 0) {
      layers.splice(i, 1); layers.splice(i - 1, 0, l);
    } else if (act === 'dup') {
      var freshId = M.createLayer(l.type).id;
      var c = M.createLayer(l.type, Object.assign({}, l, { id: freshId, name: l.name + ' kopya', x: l.x + 10, y: l.y + 10 }));
      layers.splice(i + 1, 0, c);
      if (images[l.id]) { images[c.id] = images[l.id]; }
      selectedId = c.id;
    }
    renderAll();
  });

  // ---------- pointer: select & drag ----------

  function toStage(e) {
    var r = canvas.getBoundingClientRect();
    return [(e.clientX - r.left) * SIZE / r.width, (e.clientY - r.top) * SIZE / r.height];
  }

  function hit(x, y) {
    for (var i = layers.length - 1; i >= 0; i--) {
      var l = layers[i];
      if (!l.visible) continue;
      if (x >= l.x && x <= l.x + l.w && y >= l.y && y <= l.y + l.h) return l;
    }
    return null;
  }

  var drag = null;
  canvas.addEventListener('pointerdown', function (e) {
    var p = toStage(e);
    var l = hit(p[0], p[1]);
    selectedId = l ? l.id : null;
    if (l) {
      pushHistory();
      drag = { id: l.id, dx: p[0] - l.x, dy: p[1] - l.y };
      canvas.setPointerCapture(e.pointerId);
    }
    renderAll();
  });
  canvas.addEventListener('pointermove', function (e) {
    if (!drag) return;
    var p = toStage(e);
    var l = layers.find(function (x) { return x.id === drag.id; });
    if (!l) return;
    l.x = Math.round(p[0] - drag.dx);
    l.y = Math.round(p[1] - drag.dy);
    renderProps();
    draw();
  });
  canvas.addEventListener('pointerup', function () {
    if (drag) { drag = null; renderAll(); }
  });

  document.addEventListener('keydown', function (e) {
    if (e.target.tagName === 'INPUT' || e.target.tagName === 'SELECT' || e.target.tagName === 'TEXTAREA') return;
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z') { e.preventDefault(); e.shiftKey ? redo() : undo(); }
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'y') { e.preventDefault(); redo(); }
    if ((e.key === 'Delete' || e.key === 'Backspace') && selectedId) {
      pushHistory();
      var l = selected();
      layers.splice(layers.indexOf(l), 1);
      selectedId = null;
      renderAll();
    }
  });

  // ---------- live clock ----------

  setInterval(function () { if (liveToggle.checked) draw(); }, 250);
  liveToggle.onchange = function () { draw(); };
  maskToggle.onchange = function () { draw(); };

  // ---------- export / import ----------

  function download(name, blob) {
    var a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = name;
    document.body.appendChild(a);
    a.click();
    setTimeout(function () { URL.revokeObjectURL(a.href); a.remove(); }, 1000);
  }

  document.getElementById('export-png').onclick = function () {
    draw(false);
    canvas.toBlob(function (blob) {
      download('watch-face.png', blob);
      draw(true);
    }, 'image/png');
  };

  document.getElementById('export-json').onclick = function () {
    var obj = M.exportProject(layers, { title: 'Watch face' });
    download('watch-face.wfs.json', new Blob([JSON.stringify(obj, null, 2)], { type: 'application/json' }));
  };

  document.getElementById('export-spec').onclick = function () {
    var md = M.designSpec(layers, { title: 'Watch face spec' });
    download('watch-face-spec.md', new Blob([md], { type: 'text/markdown' }));
  };

  document.getElementById('import-json').onclick = function () {
    pendingAddType = { type: 'json' };
    var input = document.createElement('input');
    input.type = 'file';
    input.accept = '.json,application/json';
    input.onchange = function () {
      var f = input.files[0];
      if (!f) return;
      var reader = new FileReader();
      reader.onload = function () {
        try {
          var parsed = M.importProject(JSON.parse(reader.result));
          pushHistory();
          layers = parsed.layers;
          images = {};
          layers.forEach(function (l) { if (l.src) loadImage(l); });
          selectedId = null;
          renderAll();
        } catch (err) {
          alert('Yüklenemedi: ' + err.message);
        }
      };
      reader.readAsText(f);
    };
    input.click();
  };

  document.getElementById('undo').onclick = undo;
  document.getElementById('redo').onclick = redo;

  renderAll();
})();
