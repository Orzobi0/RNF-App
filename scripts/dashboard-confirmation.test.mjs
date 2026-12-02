import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { changedDashboardFields, mergeDashboardConfirmationRecord,
  bleDashboardConfirmation, bleConfirmationKey } from '../src/lib/dashboardConfirmation.js';
import { loadFrontend, hooks } from './helpers/load-frontend.mjs';

const m = (temperature = 36.5, selected = true) => ({ temperature, selected, time: '07:00', source: 'manual' });
test('solo campos enviados y modificados; alias, vacíos y guardados repetidos', () => {
  const before = { mucus_sensation: 'Húmeda', observations: 'Uno', fertility_symbol: null, had_relations: false };
  assert.deepEqual(changedDashboardFields(before, { mucusSensation: 'Húmeda', fertility_symbol: 'none' }), []);
  const patch = { observations: 'Dos', mucusAppearance: 'Elástica', hadRelations: true };
  assert.deepEqual(changedDashboardFields(before, patch), ['appearance', 'observations', 'relations']);
  assert.deepEqual(changedDashboardFields(mergeDashboardConfirmationRecord(before, patch), patch), []);
  const aliases = mergeDashboardConfirmationRecord({ mucusSensation: 'Seca' }, { mucus_sensation: 'Mojada' });
  assert.deepEqual(changedDashboardFields(aliases, { mucusSensation: 'Mojada' }), []);
});

test('colecciones completas, parciales, desconocidas y mediciones no seleccionadas', () => {
  const before = [m(), m(36.7, false)];
  const full = measurements => ({ measurements, measurementsComplete: true });
  assert.deepEqual(changedDashboardFields({}, full([{ ...m('36,50'), id: 'new-id' }, m(36.7, false)]), before), []);
  assert.deepEqual(changedDashboardFields({}, full([m(), m(36.8, false)]), before), ['temperature']);
  assert.deepEqual(changedDashboardFields({}, full([m()]), before), ['temperature']);
  assert.deepEqual(changedDashboardFields({}, { measurements: [m()], measurementsComplete: false }, before), []);
  assert.deepEqual(changedDashboardFields({}, { measurements: [m(37)], measurementsComplete: false }, before), []);
  assert.deepEqual(changedDashboardFields({}, full([m()]), null), []);
  assert.deepEqual(changedDashboardFields({}, { ignored: true }, null), ['temperature']);
  assert.deepEqual(changedDashboardFields({}, full([{ ...m(), use_corrected: true, temperature_corrected: 36.8 }]), [m()]), ['temperature']);
});

test('BLE: solo incorporated, destino comprobado, incluida verificación combinada', () => {
  const row = { uiId: 7, savedIsoDate: '2026-12-02', attempt: { id: 'a', userId: 'u', cycleId: 'c', isoDate: '2026-12-02' } };
  for (const importStatus of ['pending', 'saving', 'uncertain', 'discarded']) {
    assert.equal(bleDashboardConfirmation({ ...row, importStatus }, 'u', 'c'), null);
  }
  const saved = { ...row, importStatus: 'incorporated', verificationCombinedSave: true };
  assert.deepEqual(bleDashboardConfirmation(saved, 'u', 'c'), { isoDate: '2026-12-02', fields: ['temperature'] });
  assert.equal(bleDashboardConfirmation(saved, 'other', 'c'), null);
  assert.equal(bleDashboardConfirmation(saved, 'u', 'other'), null);
  assert.equal(bleDashboardConfirmation({ ...saved, savedIsoDate: '2026-12-01' }, 'u', 'c'), null);
  assert.equal(bleConfirmationKey(saved), bleConfirmationKey({ ...saved }));
});

// Small DOM/clock adapter: exercise the actual queue, including overlay exit and
// reused date nodes, without starting a browser/server or waiting real seconds.
async function playerFixture() {
  let raf, observer, blocked = false;
  const timers = new Map(); let timerId = 0;
  const node = (dataset = {}, parent = null) => {
    const classes = new Set();
    return { dataset, isConnected: true, children: [], classes,
      classList: { add: name => classes.add(name), remove: name => classes.delete(name) },
      getClientRects: () => [1], getBoundingClientRect: () => ({}),
      closest() { return this.dataset.confirmDate ? this : parent; },
      querySelectorAll() { return this.children; }, querySelector: () => null,
    };
  };
  const scope = '["u","c"]', date = '2026-12-02';
  const waves = node({ dashboardScope: scope, confirmWaves: '' });
  const compact = node({ dashboardScope: scope, dashboardSurface: 'compact', confirmDate: date });
  const full = node({ dashboardScope: scope, dashboardSurface: 'full', confirmDate: date });
  for (const surface of [compact, full]) surface.children = ['temperature', 'symbol', 'sensation'].map(confirmField => node({ confirmField }, surface));
  const ring = node({ dashboardScope: scope });
  const segment = node({ confirmDate: date }); ring.children = [segment];
  let roots = [waves, compact, ring];
  // Only ring roots return reflection paths, surfaces return field controls.
  for (const root of [waves, compact, full, ring]) root.querySelectorAll = selector =>
    selector === '.segment-confirmation' ? (root === ring ? [segment] : []) : root.children;
  const doc = { body: {}, visibilityState: 'visible', addEventListener() {}, removeEventListener() {},
    querySelectorAll: selector => selector === '[data-dashboard-scope]' ? roots
      : selector.startsWith('[role=') && blocked ? [node()] : [],
  };
  const win = { requestAnimationFrame: fn => { raf = fn; return 1; }, cancelAnimationFrame: () => { raf = null; },
    setTimeout: (fn, delay) => { timers.set(++timerId, { fn, delay }); return timerId; }, clearTimeout: id => timers.delete(id),
    MutationObserver: class { constructor(fn) { observer = fn; } observe() {} disconnect() {} },
  };
  const { createDashboardConfirmationPlayer } = await loadFrontend('src/hooks/useDashboardConfirmation.js', {}, ['createDashboardConfirmationPlayer'],
    source => source.replace('export default function useDashboardConfirmation', 'function useDashboardConfirmation'));
  const player = createDashboardConfirmationPlayer(scope, doc, win);
  return { player, compact, full, waves, segment, timers,
    flush() { const fn = raf; raf = null; fn?.(); }, mutate: () => observer(),
    block: value => { blocked = value; observer(); },
    expand: () => { roots = [waves, compact, full, ring]; observer(); },
  };
}
test('cola: una onda por operación, espera al formulario y elige detalle completo visible', async () => {
  const f = await playerFixture();
  f.player.enqueue([{ isoDate: '2026-12-02', fields: [] }]); f.flush();
  assert.equal(f.timers.size, 0);
  f.block(true);
  f.player.enqueue([{ isoDate: '2026-12-02', fields: ['temperature', 'symbol'] }]); f.flush();
  assert.equal(f.timers.size, 0);
  f.expand(); f.block(false); f.flush();
  assert.ok(f.waves.classes.has('confirm-waves'));
  assert.equal(f.compact.children[0].classes.has('confirm-field'), false);
  assert.ok(f.full.children[0].classes.has('confirm-field'));
  assert.ok(f.full.children[1].classes.has('confirm-field'));
  assert.equal(f.full.children[2].classes.has('confirm-field'), false);
  assert.ok(f.segment.classes.has('confirm-segment'));
  assert.deepEqual([...f.timers.values()].map(t => t.delay).sort(), [1700, 1700, 1800, 2200]);
  f.player.dispose(); assert.equal(f.timers.size, 0);
});
test('otra fecha no resalta campos ni mueve el anillo; navegación no repite', async () => {
  const f = await playerFixture();
  f.player.enqueue([{ isoDate: '2026-11-01', fields: ['temperature', 'symbol'] }]); f.flush();
  assert.equal(f.compact.children[0].classes.has('confirm-field'), false);
  assert.equal(f.segment.classes.has('confirm-segment'), false);
  f.player.enqueue([{ isoDate: '2026-12-02', fields: ['temperature'] }]); f.flush();
  assert.ok(f.compact.children[0].classes.has('confirm-field'));
  f.compact.dataset.confirmDate = '2026-12-01'; f.mutate(); f.flush();
  assert.equal(f.compact.children[0].classes.has('confirm-field'), false);
  f.compact.dataset.confirmDate = '2026-12-02'; f.mutate(); f.flush();
  assert.equal(f.compact.children[0].classes.has('confirm-field'), false);
  f.player.dispose();
});
test('CSS exacta de maqueta, con movimiento reducido y duraciones finitas', async () => {
  const html = (await readFile('docs/diseno/FertiliApp_animaciones_DASH02.html', 'utf8')).replace(/\r\n/g, '\n');
  const css = (await readFile('src/components/dashboard/dashboardConfirmation.css', 'utf8')).replace(/\r\n/g, '\n');
  const reference = html.slice(html.indexOf('/* REFERENCIA EXACTA'), html.indexOf('@media(max-width:350px)', html.indexOf('/* REFERENCIA EXACTA')));
  assert.ok(css.startsWith(reference));
});

test('suscripción BLE no repite histórico ni refrescos, y descarta confirmaciones de otro propietario', async () => {
  const h = hooks(); const emitted = []; const disposed = [];
  const useMemo = (fn, deps) => {
    const ref = h.bindings.useRef(null);
    if (!ref.current || deps.some((d, i) => d !== ref.current.deps[i])) ref.current = { deps, value: fn() };
    return ref.current.value;
  };
  const { useDashboardConfirmation } = await loadFrontend('src/hooks/useDashboardConfirmation.js', {
    ...h.bindings, useMemo, bleConfirmationKey, bleDashboardConfirmation,
    makePlayer: scope => ({ enqueue: changes => emitted.push({ scope, changes }), dispose: () => disposed.push(scope) }),
  }, ['useDashboardConfirmation'], source => source
    .replace('export default function useDashboardConfirmation', 'function useDashboardConfirmation')
    .replace('createDashboardConfirmationPlayer(scope);', 'makePlayer(scope);'));
  const receipt = id => ({ uiId: id, importStatus: 'incorporated', savedIsoDate: '2026-12-02',
    attempt: { id: String(id), userId: 'u', cycleId: 'c', isoDate: '2026-12-02' } });
  const props = { userId: 'u', cycleId: 'c', readings: [receipt(1)] };
  const render = () => h.render(() => ({ props: { value: useDashboardConfirmation(props) } }));
  const oldConfirm = render();
  assert.equal(emitted.length, 0);
  props.readings = [receipt(1), { ...receipt(2), importStatus: 'pending' }]; render();
  assert.equal(emitted.length, 0);
  props.readings = [receipt(1), { ...receipt(2), verificationCombinedSave: true }]; render();
  assert.equal(emitted.length, 1);
  props.readings = props.readings.map(row => ({ ...row })); render();
  assert.equal(emitted.length, 1);
  props.cycleId = 'different'; render();
  oldConfirm([{ isoDate: '2026-12-02', fields: ['symbol'] }]);
  assert.equal(emitted.length, 1);
  props.cycleId = 'c'; render();
  oldConfirm([{ isoDate: '2026-12-02', fields: ['symbol'] }]);
  assert.equal(emitted.length, 1);
  h.cleanup(); assert.equal(disposed.length, 3);
});
