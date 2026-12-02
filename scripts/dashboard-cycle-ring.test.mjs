import { test } from 'node:test';
import assert from 'node:assert/strict';
import { loadFrontend, hooks } from './helpers/load-frontend.mjs';

const palette = await loadFrontend('src/config/fertilitySymbols.js', {}, ['getSymbolAppearance', 'getSymbolColorPalette']);
const { bindings } = hooks();
let uid = 0;
const { DashboardCycleRing, DashboardHeaderRibbons } = await loadFrontend(
  'src/components/dashboard/DashboardCycleRing.jsx',
  { ...bindings, ...palette, useId: () => `:r${uid++}:` },
  ['DashboardCycleRing', 'DashboardHeaderRibbons']
);

function nodes(root) {
  if (Array.isArray(root)) return root.flatMap(nodes);
  if (!root || typeof root !== 'object' || !root.type) return [];
  return [root, ...nodes(root.props.children)];
}
const select = (tree, type) => nodes(tree).filter((n) => n.type === type);
const svg = (tree) => select(tree, 'svg')[0];
const segments = (tree) => select(tree, 'path').filter((n) => typeof n.props.key === 'number');
const tree = (overrides = {}) => DashboardCycleRing({ currentDay: 63, selectedDay: 63, ...overrides });
const textOf = (value) => (Array.isArray(value) ? value.map(textOf).join('') : value?.props ? textOf(value.props.children) : value ?? '');

test('el anillo respeta el intervalo indicado por el padre', () => {
  const a = tree();
  const b = tree({
    selectedDay: 1,
    rangeStartDay: 1,
  });

  assert.equal(segments(a).length, 28);
  assert.equal(segments(a)[0].props.key, 36);
  assert.equal(segments(a).at(-1).props.key, 63);

  assert.equal(segments(b).length, 28);
  assert.equal(segments(b)[0].props.key, 1);
  assert.equal(segments(b).at(-1).props.key, 28);

  assert.match(svg(a).props['aria-label'], /días 36 a 63/);
  assert.match(svg(b).props['aria-label'], /días 1 a 28/);

  for (const ring of [a, b]) {
    assert.equal(
      select(ring, 'path').filter(
        n => n.props.fill === '#863B56'
      ).length,
      1
    );
  }
});

test('ciclo corto: conserva días futuros sin inventar datos ni días negativos', () => {
  const a = tree({ currentDay: 3, selectedDay: 3, days: [{ day: 4, hasRecord: true, symbol: 'red' }] });
  assert.equal(segments(a)[0].props.key, 1);
  assert.equal(segments(a).at(-1).props.key, 28);
  assert.equal(segments(a)[3].props.fill, '#E6EBF0');
assert.match(segments(a)[3].props.d, /A71 71/);
assert.match(segments(a)[3].props.d, /A57 57/);
assert.match(segments(a)[2].props.d, /A75 75/);
assert.match(segments(a)[2].props.d, /A53 53/);
  assert.match(svg(a).props['aria-label'], /días 1 a 3/);
  assert.doesNotMatch(textOf(select(a, 'desc')[0]), /Día 4:/);
  assert.equal(tree({ currentDay: 0 }), null);
});

test('conserva paleta, blanco fértil, sin símbolo, sin registro y manchado', () => {
  const symbols = ['red', 'green', 'white', 'yellow', 'none', 'spot'];
  const a = tree({ days: symbols.map((symbol, i) => ({ day: 36 + i, hasRecord: true, symbol })) });
  for (const [i, symbol] of symbols.entries()) {
    if (symbol === 'spot') assert.match(segments(a)[i].props.fill, /^url\(#dashboard-ring-spot-/);
    else assert.equal(segments(a)[i].props.fill, palette.getSymbolColorPalette(symbol).main);
  }
  const whiteOutline = select(a, 'path').find(
  n => n.props.key === 'white-38'
);

assert.ok(whiteOutline);
assert.equal(whiteOutline.props.fill, 'none');
assert.equal(whiteOutline.props.stroke, '#DF6687');
assert.equal(Number(whiteOutline.props.strokeWidth), 1.8);
assert.equal(segments(a)[6].props.fill, '#E4E8ED');
  assert.notEqual(segments(a)[4].props.fill, segments(a)[6].props.fill);
  assert.notEqual(select(a, 'pattern')[0].props.id, select(tree(), 'pattern')[0].props.id);
});

test('pico y postpico mantienen información visual y accesible', () => {
  const a = tree({ days: ['P', '1', '2', '3'].map((peakStatus, i) => ({ day: 60 + i, hasRecord: i === 0, symbol: 'green', peakStatus })) });
  const labels = select(a, 'text').map(textOf);
  for (const label of ['×', '1', '2', '3']) assert.ok(labels.includes(label));
  const description = textOf(select(a, 'desc')[0]);
  assert.match(description, /Día 60: .*pico/);
  assert.match(description, /Día 63: Sin registro, postpico \+3/);
});

test('anillo y cintas no capturan gestos ni son botones', () => {
  const a = tree(), header = DashboardHeaderRibbons();
  for (const n of [...nodes(a), ...nodes(header)]) {
    assert.notEqual(n.type, 'button');
    assert.ok(!Object.keys(n.props).some((key) => /^on[A-Z]/.test(key)));
  }
  assert.match(svg(a).props.className, /pointer-events-none/);
  assert.equal(svg(header).props['aria-hidden'], 'true');
  assert.equal(select(header, 'path').length, 3);
});

test('DASH-02: reflejo con geometría existente, limitado al intervalo y bajo juntas y marcas', () => {
  const a = tree({ confirmationScope: 'scope', days: [
    { day: 62, isoDate: '2026-12-01', hasRecord: true, symbol: 'white', peakStatus: 'P' },
    { day: 63, isoDate: '2026-12-02', hasRecord: true, symbol: 'spot' },
    { day: 1, isoDate: '2026-10-01', hasRecord: true, symbol: 'green' },
  ] });
  const all = nodes(a);
  const reflections = select(a, 'path').filter(n => n.props.className === 'segment-confirmation');
  assert.equal(reflections.length, 2);
  for (const [i, day] of [62, 63].entries()) {
    assert.equal(reflections[i].props.d, segments(a).find(n => n.props.key === day).props.d);
    assert.match(reflections[i].props.fill, /dashboard-ring-gloss-/);
    assert.ok(all.indexOf(reflections[i]) < all.findIndex(n => n.type === 'line'));
  }
  assert.match(segments(a).find(n => n.props.key === 63).props.fill, /dashboard-ring-spot-/);
  assert.ok(select(a, 'text').some(n => textOf(n) === '×'));
  const ribbons = DashboardHeaderRibbons({ confirmationScope: 'scope' });
  assert.equal(svg(ribbons).props['data-dashboard-scope'], 'scope');
  assert.ok(select(ribbons, 'path').every(n => n.props.className === 'ribbon'));
});
