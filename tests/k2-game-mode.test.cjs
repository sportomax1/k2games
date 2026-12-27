const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const path = require('node:path');
const source = fs.readFileSync(path.join(__dirname, '../vendor/k2-game-mode.js'), 'utf8');

function environment(nativeZoom = false) {
  const listeners = new Map();
  vm.runInNewContext(source, {
    document: {
      documentElement: { hasAttribute: name => name === 'data-k2-native-zoom' && nativeZoom },
      addEventListener: (type, fn, options) => listeners.set(type, { fn, options })
    },
    getComputedStyle: node => ({ userSelect: node.selection || 'none' })
  });
  const emit = (type, { matching = [], selection, ctrlKey = false, cancelable = true, textNode = false } = {}) => {
    const node = {
      nodeType: 1, selection,
      closest: selector => matching.some(match => selector.includes(match)) ? {} : null
    };
    const event = {
      target: textNode ? { nodeType: 3, parentElement: node } : node,
      ctrlKey, cancelable, defaultPrevented: false,
      preventDefault() { this.defaultPrevented = true; }
    };
    listeners.get(type)?.fn(event);
    return event.defaultPrevented;
  };
  return { listeners, emit };
}

test('blocks unwanted browser selection, callout, drag and gesture defaults', () => {
  const { emit } = environment();
  for (const type of ['selectstart', 'contextmenu', 'dragstart', 'gesturestart', 'gesturechange']) {
    assert.equal(emit(type), true, type);
  }
  assert.equal(emit('selectstart', { textNode: true }), true);
  assert.equal(emit('wheel', { ctrlKey: true }), true);
});

test('preserves text editing, explicit native interactions, and draggable pieces', () => {
  const { emit } = environment();
  for (const target of ['input', 'textarea', 'select', '[contenteditable]']) {
    for (const type of ['selectstart', 'contextmenu', 'dragstart']) {
      assert.equal(emit(type, { matching: [target] }), false, target + ' ' + type);
    }
  }
  assert.equal(emit('selectstart', { matching: ['[data-k2-selectable]'] }), false);
  assert.equal(emit('selectstart', { selection: 'text' }), false);
  assert.equal(emit('selectstart', { selection: 'all' }), false);
  assert.equal(emit('contextmenu', { matching: ['[data-k2-native-menu]'] }), false);
  assert.equal(emit('dragstart', { matching: ['[draggable="true" i]'] }), false);
  assert.equal(emit('dragstart', { matching: ['[data-k2-native-drag]'] }), false);
});

test('never intercepts normal scrolling, pointer controls, pinch handlers, or keyboard input', () => {
  const { listeners, emit } = environment();
  for (const type of ['click', 'dblclick', 'pointerdown', 'pointermove', 'pointerup', 'touchstart',
    'touchmove', 'touchend', 'keydown', 'keyup', 'scroll', 'gamepadconnected']) {
    assert.equal(listeners.has(type), false, type);
  }
  assert.equal(emit('wheel'), false);
  assert.equal(emit('gesturestart', { cancelable: false }), false);
  assert.equal(listeners.get('wheel').options.passive, false);
});

test('explicit native page zoom opt-in is honored', () => {
  const { emit } = environment(true);
  assert.equal(emit('gesturestart'), false);
  assert.equal(emit('gesturechange'), false);
  assert.equal(emit('wheel', { ctrlKey: true }), false);
  assert.equal(emit('selectstart'), true);
});
