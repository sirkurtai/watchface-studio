'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const M = require('../src/model.js');

test('resolveText fills clock tokens with zero-padded values', () => {
  const d = new Date(2026, 11, 4, 7, 5, 9); // 07:05:09
  assert.equal(M.resolveText('{HH}:{mm}:{ss}', d), '07:05:09');
  assert.equal(M.resolveText('{DD}.{MM}.{Y}', d), '04.12.2026');
  assert.equal(M.resolveText('plain', d), 'plain');
});

test('handAngle maps time to clock degrees', () => {
  const d = new Date(2026, 0, 1, 3, 30, 0); // 03:30:00
  assert.equal(M.handAngle('hour', d), 105);   // 3.5 * 30
  assert.equal(M.handAngle('minute', d), 180); // 30 * 6
  assert.equal(M.handAngle('second', d), 0);
  assert.equal(M.handAngle('static', d), 0);
});

test('createLayer rejects unknown types and applies defaults', () => {
  assert.throws(() => M.createLayer('laser'), /Unknown layer type/);
  const t = M.createLayer('text');
  assert.equal(t.type, 'text');
  assert.equal(t.text, '{HH}:{mm}');
  assert.equal(t.visible, true);
});

test('leavesCircle detects boxes outside the round screen', () => {
  const inside = M.createLayer('rect', { x: 150, y: 150, w: 100, h: 100 });
  const outside = M.createLayer('rect', { x: 0, y: 0, w: 120, h: 120 });
  assert.equal(M.leavesCircle(inside), false);
  assert.equal(M.leavesCircle(outside), true);
});

test('warningsFor reports missing images and off-screen layers', () => {
  const layers = [
    M.createLayer('image', { name: 'bg', x: 0, y: 0, w: 466, h: 466, src: null }),
    M.createLayer('rect', { name: 'corner', x: 0, y: 0, w: 80, h: 80 })
  ];
  const w = M.warningsFor(layers);
  assert.ok(w.some((s) => s.startsWith('bg:')));
  assert.ok(w.some((s) => s.startsWith('corner:')));
});

test('designSpec lists every layer in drawing order and documents tokens', () => {
  const layers = [
    M.createLayer('rect', { name: 'panel', x: 133, y: 300, w: 200, h: 40 }),
    M.createLayer('text', { name: 'clock', text: '{HH}:{mm}', x: 100, y: 100 })
  ];
  const md = M.designSpec(layers, { title: 'Test' });
  assert.match(md, /# Test/);
  assert.match(md, /\| 1 \| panel \| rect/);
  assert.match(md, /\| 2 \| clock \| text/);
  assert.match(md, /## Dinamik metinler/);
  assert.match(md, /`\{HH\}:\{mm\}`/);
});

test('project round-trips through export and import', () => {
  const layers = [M.createLayer('circle', { name: 'dot', x: 10, y: 20, w: 30, h: 30 })];
  const json = JSON.parse(JSON.stringify(M.exportProject(layers, { title: 'x' })));
  const back = M.importProject(json);
  assert.equal(back.layers.length, 1);
  assert.equal(back.layers[0].name, 'dot');
  assert.equal(back.layers[0].x, 10);
  assert.equal(back.meta.title, 'x');
});

test('importProject rejects foreign or malformed files', () => {
  assert.throws(() => M.importProject({ format: 'other', version: 1, layers: [] }), /Geçersiz/);
  assert.throws(() => M.importProject({ format: 'wfs-project', version: 9, layers: [] }), /Desteklenmeyen/);
  assert.throws(() => M.importProject({ format: 'wfs-project', version: 1, layers: [{ type: 'evil' }] }), /Bilinmeyen/);
});
