import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import * as dateFns from 'date-fns';
import { transform } from 'esbuild';
import { loadFrontend, hooks } from './helpers/load-frontend.mjs';
import * as config from '../src/chart/core/chartDisplayConfig.js';
import * as preferences from '../src/lib/preferences/index.js';
import { computePersonalizedLayout } from '../src/chart/core/computePersonalizedLayout.js';
import { resolveDisplayScroll } from '../src/chart/core/resolveDisplayScroll.js';
import * as canvasUtils from '../src/chart/renderers/canvas/canvasUtils.js';
import * as symbols from '../src/config/fertilitySymbols.js';
import { normalizeTemp } from '../src/chart/core/temperatureUtils.js';
import { getDayRangeBounds, fitPhaseLabel } from '../src/chart/core/chartDisplayGeometry.js';
import { drawTemperatureGrid } from '../src/chart/renderers/canvas/drawTemperatureGrid.js';

const { computeChartLayout, computeRowsLayout } = await loadFrontend('src/chart/core/computeChartLayout.js', { ...config, computePersonalizedLayout }, ['computeChartLayout', 'computeRowsLayout']);
const { buildChartRenderModel } = await loadFrontend('src/chart/core/buildChartRenderModel.js', { ...dateFns, normalizeTemp }, ['buildChartRenderModel']);
const fixtures = JSON.parse(await readFile(new URL('./fixtures/chart-standard-layout.json', import.meta.url)));
const input = fixtures[0].input;
const makeLayout = (preset, options = {}) => computeChartLayout({ ...input, visibleDays: config.CHART_PRESETS[preset].days.portrait, displayConfig: config.normalizeChartDisplayConfig(preset), ...options });
const makeModel = (preset, dataPoints = []) => buildChartRenderModel({ layout: makeLayout(preset), dataPoints, tempMin: 36.1, tempMax: 37.5, tempRange: 1.4, today: new Date(2026, 11, 3) });

test('missing, old and malformed preferences normalize deterministically without changing other preferences', () => {
  for (const value of [undefined, null, false, 32, {}, { preset: '__proto__', thermalMode: 'invalid' }]) {
    assert.deepEqual(config.normalizeChartDisplayConfig(value), config.normalizeChartDisplayConfig('standard'));
  }
  for (const preset of Object.keys(config.CHART_PRESETS)) {
    const normalized = config.normalizeChartDisplayConfig(preset);
    assert.deepEqual(config.normalizeChartDisplayConfig(normalized), normalized);
    const stored = preferences.normalizeStoredPreferences({ chartDisplay: preset, showRelationsRow: false, manualCpm: 7 });
    assert.equal(stored.chartDisplay.preset, preset);
    assert.equal(stored.showRelationsRow, false);
    assert.equal(stored.manualCpm, 7);
    const patch = preferences.normalizePreferencePatch({ chartDisplay: normalized }, stored);
    assert.deepEqual(Object.keys(patch.normalizedPatch), ['chartDisplay']);
    assert.equal(patch.hasFertilityUpdate, false);
  }
  const invalid = config.normalizeChartDisplayConfig({ preset: 'balanced', days: { portrait: 0, landscape: Infinity }, curveRatio: NaN, rowWeights: { sensation: -5 }, textSize: 'small' });
  assert.equal(invalid.days.portrait, 2);
  assert.equal(invalid.days.landscape, 12);
  assert.equal(invalid.curveRatio, 0.4);
  assert.equal(invalid.rowWeights.sensation, 0.25);
  assert.equal(invalid.textSize, 12);
});

test('Estándar exactly matches pre-change geometry in eight orientation/fullscreen/relations cases', () => {
  for (const { input, expected } of fixtures) {
    for (const displayConfig of [undefined, config.normalizeChartDisplayConfig('standard')]) {
      assert.deepEqual(JSON.parse(JSON.stringify(computeChartLayout({ ...input, displayConfig }))), expected);
    }
  }
});

test('visible day targets retain standard inline landscape and use custom orientation targets', () => {
  for (const [preset, portrait, landscape] of [['standard', 8, 20], ['balanced', 5, 12], ['mucus', 4, 12], ['mucusTemperature', 4, 12]]) {
    assert.equal(config.getChartVisibleDays(preset, { orientation: 'portrait' }), portrait);
    assert.equal(config.getChartVisibleDays(preset, { orientation: 'landscape', isFullScreen: true }), landscape);
    assert.equal(config.getChartVisibleDays(preset, { orientation: 'portrait', forceLandscape: true, isFullScreen: true }), landscape);
    assert.equal(config.getChartVisibleDays(preset, { orientation: 'landscape', isFullScreen: false }), preset === 'standard' ? 28 : 12);
  }
});

test('custom geometry shares row rectangles, frees all curve space and preserves safe-area padding', () => {
  for (const preset of ['balanced', 'mucus', 'mucusTemperature']) for (const height of [260, 640]) for (const showRelationsRow of [false, true]) {
    const layout = makeLayout(preset, { dimensions: { ...input.dimensions, height, viewportHeight: height }, showRelationsRow });
    const { rows } = layout;
    assert.equal(layout.padding.left, computeChartLayout(input).padding.left);
    assert.equal(layout.padding.right, preset === 'balanced' ? computeChartLayout(input).padding.right : 8);
    const blocks = Object.values(rows.blocks);
    blocks.slice(1).forEach((block, i) => assert.equal(block.top, blocks[i].bottom));
    for (const [key, center] of [['sensation', rows.mucusSensationRowY], ['appearance', rows.mucusAppearanceRowY], ['observations', rows.observationsRowY]]) {
      assert.equal(center, rows.blocks[key].center);
      assert.ok(rows.blocks[key].height >= rows.rowLineHeight * 3 - 1e-8);
    }
    assert.equal(rows.blocks.relations != null, showRelationsRow);
    assert.equal(rows.temperatureRowY != null, preset === 'mucusTemperature');
    if (preset === 'balanced') assert.equal(layout.chartAreaHeight, Math.max(160, (height - layout.padding.top) * 0.4));
    else {
      assert.equal(layout.graphBottomY, layout.padding.top);
      assert.equal(layout.chartAreaHeight, 0);
      assert.equal(layout.effectiveChartAreaHeight, 0);
    }
    const model = buildChartRenderModel({ layout });
    assert.equal(model.rows, rows);
    assert.equal(model.graph.graphBottomY, layout.graphBottomY);
  }
});

test('export always retains the existing layout regardless of saved presentation', () => {
  for (const preset of Object.keys(config.CHART_PRESETS)) {
    const expected = computeChartLayout({ ...input, exportMode: true });
    const actual = makeLayout(preset, { visibleDays: input.visibleDays, exportMode: true });
    assert.deepEqual(JSON.parse(JSON.stringify(actual)), JSON.parse(JSON.stringify(expected)));
  }
});

test('individual model parameters distribute available space without changing inline day preferences', () => {
  const displayConfig = config.normalizeChartDisplayConfig({ preset: 'standard', textSize: 14, curveRatio: 0.4, rowWeights: { sensation: 2 }, days: { landscapeInline: 10 } });
  const layout = computeChartLayout({ ...input, displayConfig });
  assert.equal(layout.bottomRowsResponsiveFontSize(), 14);
  assert.ok(layout.rows.blocks.sensation.height > layout.rows.blocks.appearance.height);
  assert.equal(config.getChartVisibleDays(displayConfig, { orientation: 'landscape' }), 10);
});

test('SVG legend consumes shared row centers and omits thermal ticks outside curve mode', async () => {
  const h = hooks();
  const { ChartLeftLegend } = await loadFrontend('src/components/chartElements/ChartLeftLegend.jsx', {
    ...h.bindings, ...config, computeRowsLayout, Heart: 'heart', motion: { g: 'g' },
    getChartTheme: () => ({ background: {}, grid: {}, palette: {} }),
  }, ['ChartLeftLegend']);
  const texts = tree => !tree || typeof tree !== 'object' ? [] : Array.isArray(tree) ? tree.flatMap(texts) : [...(tree.type === 'text' ? [tree] : []), ...texts(tree.props?.children)];
  for (const preset of Object.keys(config.CHART_PRESETS)) {
    const layout = makeLayout(preset);
    const thermalMode = config.CHART_PRESETS[preset].thermalMode;
    const labels = texts(ChartLeftLegend({ ...layout, rows: layout.rows, thermalMode, tempMin: 36.1, tempMax: 37.5, tempRange: 1.4, reduceMotion: true }));
    assert.equal(labels.find(t => t.props.children[0] === 'Sens.').props.y, layout.rows.mucusSensationRowY);
    assert.equal(labels.find(t => t.props.children[0] === 'Apar.').props.y, layout.rows.mucusAppearanceRowY);
    assert.equal(labels.find(t => t.props.children[0] === 'Obs.').props.y, layout.rows.observationsRowY);
    assert.equal(labels.some(t => t.props.children[0] === '36.5'), thermalMode === 'curve');
    assert.equal(labels.some(t => t.props.children[0] === 'Temp.'), thermalMode === 'numeric');
    assert.ok(!labels.some(t => t.props.children[0] === 'Fase'));
    const active = texts(ChartLeftLegend({ ...layout, rows: layout.rows, thermalMode, showInterpretation: true, tempMin: 36.1, tempMax: 37.5, tempRange: 1.4, reduceMotion: true }));
    const phase = active.find(t => t.props.children[0] === 'Fase');
    assert.equal(Boolean(phase), thermalMode !== 'curve');
    if (phase) assert.equal(phase.props.y, layout.rows.blocks.interpretation.center);
  }
});

const drawingCalls = [];
const context = new Proxy({}, { get: (_, key) => (...args) => drawingCalls.push([key, ...args]), set: () => true });
const { drawBottomRows } = await loadFrontend('src/chart/renderers/canvas/drawBottomRows.js', { ...canvasUtils, ...symbols, ...config }, ['drawBottomRows']);
const drawRows = (model, cache = new Map(), overrides = {}) => {
  const layout = makeLayout(model.displayConfig?.preset ?? 'standard');
  drawingCalls.length = 0;
  drawBottomRows({ ctx: context, renderModel: model, chartWidth: layout.chartWidth, padding: layout.padding, graphBottomY: layout.graphBottomY,
    rowsZoneHeight: layout.rowsZoneHeight, textRowHeight: layout.textRowHeight, bottomRowsResponsiveFontSize: layout.bottomRowsResponsiveFontSize,
    responsiveFontSize: layout.responsiveFontSize, points: model.days, xs: model.days.map(d => d.x), ysTemp: model.days.map(() => null),
    visibleStartIndex: 0, visibleEndIndex: model.days.length - 1, totalPoints: model.days.length, textLayoutCache: cache,
    measureTextWidth: text => text.length * 6, isWithinTemperaturePlotArea: () => false, ...overrides });
  return drawingCalls.filter(c => c[0] === 'fillText');
};

test('numeric row uses only effective displayTemperature, including correction, discard, empty and future', () => {
  const data = [
    { id: 'corrected', isoDate: '2026-12-01', displayTemperature: 36.6, temperature_raw: 36.3, temperature_corrected: 36.6, use_corrected: true },
    { id: 'ignored', isoDate: '2026-12-02', displayTemperature: 36.4, ignored: true },
    { id: 'raw-only', isoDate: '2026-12-03', temperature_raw: 37.1 },
    { id: 'future', isoDate: '2026-12-04', displayTemperature: 36.9 },
  ];
  const model = makeModel('mucusTemperature', data);
  const labels = drawRows(model).filter(c => c[3] === model.rows.temperatureRowY).map(c => c[1]);
  assert.deepEqual(labels, ['36,60°', '36,40°', '–']);
  assert.equal(model.temperaturesByIndex[0].hasCorrection, true);
  assert.equal(model.days[1].ignored, true);
  assert.equal(model.days[2].displayTemperature, null);
  assert.equal(model.days[3].isFuture, true);
  assert.equal(drawingCalls.filter(c => c[0] === 'arc').length, 1, 'existing amber correction dot');
  assert.ok(drawingCalls.some(c => c[0] === 'lineTo' && c[2] === model.rows.temperatureRowY), 'discarded value strikethrough');
  assert.ok(!drawRows(makeModel('mucus', data)).some(c => c[1].includes('36,')));
});

test('nonstandard text uses available lines and full words in fullscreen; geometry participates in cache', () => {
  const model = makeModel('mucus', [{ id: 'text', isoDate: '2026-12-01', mucusSensation: 'uno dos tres cuatro cinco seis siete ocho nueve diez once doce trece' }]);
  const cache = new Map();
  const texts = drawRows(model, cache, { isFullScreen: true }).map(c => c[1]);
  assert.ok(texts.join(' ').includes('tres'));
  const keys = [...cache.keys()];
  const smaller = { ...model, rows: { ...model.rows, blocks: { ...model.rows.blocks, sensation: { ...model.rows.blocks.sensation, height: 40 } } } };
  drawRows(smaller, cache, { isFullScreen: true });
  assert.ok([...cache.keys()].some(key => !keys.includes(key)));
});

test('numeric and hidden Canvas never call thermal grid, curve, points or interpretation painters', async () => {
  for (const preset of ['standard', 'balanced', 'mucus', 'mucusTemperature']) {
    const calls = [];
    const names = ['drawChartBackground', 'drawDebugOverlay', 'drawFertilityMarkers', 'drawInterpretationBands', 'drawTemperatureGrid', 'drawTemperatureInterpretationNumbers', 'drawTemperatureLine', 'drawTemperaturePoints', 'drawBottomRows'];
    const bindings = { createSnap: () => x => x, ...Object.fromEntries(names.map(name => [name, () => calls.push(name)])) };
    const { drawChartCanvas } = await loadFrontend('src/chart/renderers/canvas/drawChartCanvas.js', bindings, ['drawChartCanvas']);
    const layout = makeLayout(preset);
    drawChartCanvas({ ctx: context, canvas: { width: 1000, height: 640 }, renderModel: makeModel(preset), theme: { background: { boardRadius: 9 } }, dpr: 2, chartWidth: layout.chartWidth, contentHeight: layout.scrollableContentHeight });
    assert.ok(calls.includes('drawBottomRows'));
    assert.equal(calls.includes('drawTemperatureGrid'), ['standard', 'balanced'].includes(preset));
    if (['mucus', 'mucusTemperature'].includes(preset)) assert.deepEqual(calls, ['drawChartBackground', 'drawBottomRows', 'drawDebugOverlay']);
  }
});

test('confirmed view change keeps a consulted visible day; ordinary editor/resize paths keep AND-05C anchor', () => {
  const previous = { displayKey: 'standard', startX: 50, dayWidth: 40, scrollLeft: 200, viewportWidth: 390 };
  const args = { previous, displayKey: 'mucus', consultedIndex: 12, getX: i => 50 + i * 75, viewportWidth: 390, fallbackLeft: 350 };
  assert.equal(resolveDisplayScroll(args), 755);
  assert.equal(resolveDisplayScroll({ ...args, displayKey: 'standard' }), 350);
  assert.equal(resolveDisplayScroll({ ...args, consultedIndex: 30 }), 350);
  assert.equal(resolveDisplayScroll({ ...args, consultedIndex: null }), 350);
});

test('sheet draft is isolated: choosing cards makes no apply call, cancellation discards it', async () => {
  const h = hooks();
  const calls = [];
  const { ChartCustomizationSheet } = await loadFrontend('src/components/chartElements/ChartCustomizationSheet.jsx', {
    ...h.bindings, ...config, useBackClose: () => {}, Dialog: {}, ArrowLeft: 'svg', ChevronRight: 'svg', SlidersHorizontal: 'svg', ChartAdvancedCustomization: 'advanced', standardPreview: '', balancedPreview: '', mucusPreview: '', numericPreview: '',
  }, ['ChartCustomizationSheet'], s => s.replace('export default function ChartCustomizationSheet', 'function ChartCustomizationSheet'));
  const value = config.normalizeChartDisplayConfig('standard');
  const render = () => h.render(() => ({ props: { value: ChartCustomizationSheet({ value, onApply: v => calls.push(v), onClose: () => calls.push('close') }) } }));
  const buttons = tree => !tree || typeof tree !== 'object' ? [] : Array.isArray(tree) ? tree.flatMap(buttons) : [...(tree.type === 'button' ? [tree] : []), ...buttons(tree.props?.children), ...buttons(tree.props?.footer)];
  let tree = render();
  buttons(tree).find(b => b.props.children[1] === 'Moco cervical').props.onClick();
  tree = render();
  assert.ok(!buttons(tree).some(b => ['Solo valor', 'Oculta', 'Gráfica'].includes(b.props.children[0])));
  assert.equal(calls.length, 0);
  assert.equal(value.preset, 'standard');
  buttons(tree).find(b => b.props.children[0] === 'Cancelar').props.onClick();
  assert.deepEqual(calls, ['close']);
  await buttons(tree).find(b => b.props.children[0] === 'Aplicar').props.onClick();
  assert.equal(calls[1].preset, 'mucus');
  assert.equal(calls[1].thermalMode, 'hidden');
  assert.equal(calls.length, 2);
  h.cleanup();
});

test('noncurve phase strip always reserves 34 px before temperature/date, independent of interpretation', () => {
  for (const preset of ['mucus', 'mucusTemperature']) {
    const enabled = makeLayout(preset, { showInterpretation: true });
    const disabled = makeLayout(preset, { showInterpretation: false });
    assert.deepEqual(enabled.rows, disabled.rows);
    const blocks = enabled.rows.blocks;
    assert.equal(blocks.interpretation.height, 34);
    assert.equal(blocks.interpretation.top, enabled.graphBottomY);
    const keys = Object.keys(blocks);
    assert.equal(keys[0], 'interpretation');
    assert.equal(keys[1], preset === 'mucusTemperature' ? 'temperature' : 'date');
    if (preset === 'mucusTemperature') assert.equal(keys[2], 'date');
  }
  assert.equal(makeLayout('balanced').rows.blocks.interpretation, undefined);
});

test('phase ranges use shared column boundaries including one day, exclusive ends and last day', () => {
  const days = [{ left: 40, right: 100 }, { left: 100, right: 160 }, { left: 160, right: 220 }];
  assert.deepEqual(getDayRangeBounds(days, 1, 1), { x: 100, width: 60 });
  assert.deepEqual(getDayRangeBounds(days, 1, 2, false), { x: 100, width: 60 });
  assert.deepEqual(getDayRangeBounds(days, 0, 3, false), { x: 40, width: 180 });
  assert.deepEqual(getDayRangeBounds(days, 2, 2), { x: 160, width: 60 });
  assert.equal(getDayRangeBounds(days, 1, 1, false), null);
  assert.equal(getDayRangeBounds([], 0, 0), null);
});

test('narrow phase labels keep complete RNF wording or yield to their accessible explanation', () => {
  const segment = { displayLabel: 'Infertilidad confirmada' };
  const measure = text => text.length * 7;
  assert.equal(fitPhaseLabel(segment, 'Infértil', 220, measure), segment.displayLabel);
  assert.equal(fitPhaseLabel(segment, 'Infértil', 80, measure), 'Infértil');
  assert.equal(fitPhaseLabel(segment, 'Infértil', 35, measure), '');
});

test('custom grid separates day bounds while standard retains its original grid coordinates', () => {
  for (const personalized of [false, true]) {
    drawingCalls.length = 0;
    const days = [{ left: 40, right: 100 }, { left: 100, right: 160 }];
    drawTemperatureGrid({ ctx: context, dayBounds: personalized ? days : null,
      theme: { grid: {} }, snap: x => x, chartWidth: 170, padding: { left: 40, right: 10, top: 20 },
      graphBottomY: 200, tempMin: 36, tempMax: 37, tempRange: 1, getY: t => t * 10,
      points: days, xs: [70, 130], visibleStartIndex: 0, visibleEndIndex: 1 });
    assert.deepEqual(drawingCalls.filter(c => c[0] === 'moveTo' && c[2] === 20).map(c => c[1]), personalized ? [40, 100] : [70, 130]);
  }
});

test('hidden temperature indicator detects measurements without changing effective selection', async () => {
  const { hasHiddenTemperatures } = await loadFrontend('src/components/chartElements/HiddenTemperatureIndicator.jsx',
    { ...hooks().bindings, normalizeTemp }, ['hasHiddenTemperatures'], s => s.replace('export default function HiddenTemperatureIndicator', 'function HiddenTemperatureIndicator'));
  for (const records of [[], [{}], [{ temperature_raw: null }], [{ measurements: [] }]]) {
    assert.equal(hasHiddenTemperatures('hidden', records), false);
  }
  for (const record of [{ temperature_raw: 36.3 }, { temperature_corrected: 36.6 },
    { displayTemperature: 36.4, ignored: true }, { temperature_chart: 36.5 },
    { measurements: [{ temperature: 36.7, selected: false }] }]) {
    const before = JSON.stringify(record);
    assert.equal(hasHiddenTemperatures('hidden', [record]), true);
    for (const mode of ['numeric', 'curve']) assert.equal(hasHiddenTemperatures(mode, [record]), false);
    assert.equal(JSON.stringify(record), before);
  }
});

test('modified JSX and JS parse without building the application', async () => {
  for (const file of ['src/pages/ChartPage.jsx', 'src/components/FertilityChart.jsx', 'src/components/chartElements/ChartLeftLegend.jsx', 'src/hooks/useFertilityChart.js', 'src/components/chartElements/ChartTooltip.jsx', 'src/chart/renderers/ChartPhaseStrip.jsx', 'src/components/chartElements/HiddenTemperatureIndicator.jsx', 'src/components/chartElements/ChartAdvancedCustomization.jsx', 'src/components/chartElements/ChartDisplayPreview.jsx']) {
    await transform(await readFile(file, 'utf8'), { loader: 'jsx' });
  }
});

test('Standard parameters preserve its curve and columns unless explicitly adjusted; reset is exact', () => {
  for (const { input: context, expected } of fixtures) {
    const original = computeChartLayout(context);
    for (const patch of [{ textSize: 16 }, { rowWeights: { sensation: 4 } }, { days: { portrait: 3, landscape: 6, landscapeInline: 14 } }]) {
      const actual = computeChartLayout({ ...context, displayConfig: config.normalizeChartDisplayConfig({ preset: 'standard', ...patch }) });
      assert.equal(actual.graphBottomY, original.graphBottomY);
      assert.equal(actual.chartAreaHeight, original.chartAreaHeight);
      assert.equal(actual.getY(36.5), original.getY(36.5));
      assert.deepEqual(actual.dayBounds, original.dayBounds);
      assert.equal(actual.padding.top, original.padding.top);
      assert.equal(actual.rows.dateRowY, original.rows.dateRowY);
    }
    const explicit = computeChartLayout({ ...context, displayConfig: config.normalizeChartDisplayConfig({ preset: 'standard', curveRatio: 0.2 }) });
    assert.equal(explicit.chartAreaHeight, Math.max(160, (original.viewportHeight - original.padding.top) * 0.2));
    assert.deepEqual(JSON.parse(JSON.stringify(computeChartLayout({ ...context, displayConfig: config.normalizeChartDisplayConfig('standard') }))), expected);
  }
});

test('customization marker and horizontal control preserve both Standard defaults without migrations', () => {
  const standard = config.normalizeChartDisplayConfig('standard');
  assert.equal(config.isCustomizedChartDisplay(standard), false);
  assert.equal(config.isCustomizedChartDisplay({ ...standard, days: { ...standard.days, portrait: 7 } }), true);
  assert.deepEqual(config.withHorizontalDays(standard, 12).days, { portrait: 8, landscape: 12, landscapeInline: 20 });
  assert.deepEqual(config.withHorizontalDays(standard, 28).days, { portrait: 8, landscape: 28, landscapeInline: 28 });
  assert.equal(config.withHorizontalDays('mucus', 12).days.landscapeInline, 12);
  const stored = { ...standard, days: { portrait: 2, landscape: 35, landscapeInline: 31 }, textSize: 9 };
  assert.deepEqual(config.normalizeChartDisplayConfig(stored), stored);
});

test('changing only Standard day count in a short cycle cannot resize its historical curve', () => {
  for (const orientation of ['portrait', 'landscape']) for (const isFullScreen of [false, true]) for (const count of [2, 8, 28]) {
    const make = displayConfig => {
      const visibleDays = config.getChartVisibleDays(displayConfig, {orientation, isFullScreen});
      const width = 390, height = orientation === 'portrait' ? 640 : 320;
      const usable = isFullScreen && orientation === 'portrait' ? width - 30 : width;
      return computeChartLayout({ ...input, displayConfig, orientation, isFullScreen, visibleDays, dataPointCount: count,
        dimensions: { width: usable / visibleDays * count, viewportWidth: width, height, viewportHeight: height } });
    };
    const original = make(config.normalizeChartDisplayConfig('standard'));
    const customized = make(config.normalizeChartDisplayConfig({preset:'standard',days:{portrait:3,landscape:6,landscapeInline:14}}));
    assert.ok(Math.abs(customized.graphBottomY - original.graphBottomY) < 1e-8);
    assert.ok(Math.abs(customized.chartAreaHeight - original.chartAreaHeight) < 1e-8);
    const largeText = make(config.normalizeChartDisplayConfig({preset:'standard',textSize:16}));
    assert.ok(largeText.getX(1) - largeText.getX(0) >= 44 - 1e-8);
    assert.ok(Math.abs(largeText.graphBottomY - original.graphBottomY) < 1e-8);
  }
});

test('extreme custom geometry stays finite, contiguous and respects minimums and export at four widths', () => {
  for (const preset of Object.keys(config.CHART_PRESETS)) for (const width of [320, 360, 390, 430])
    for (const landscape of [false, true]) for (const large of [false, true]) {
      const displayConfig = config.normalizeChartDisplayConfig({ preset, days: { portrait: large ? 10 : 3, landscape: large ? 28 : 6 },
        curveRatio: ['standard', 'balanced'].includes(preset) ? large ? 0.7 : 0.2 : 0.4,
        textSize: large ? 16 : preset === 'standard' ? 9 : 11,
        rowWeights: { sensation: large ? 4 : 0.25, appearance: large ? 0.25 : 4, observations: 1 } });
      const context = { ...input, displayConfig, orientation: landscape ? 'landscape' : 'portrait', isFullScreen: landscape,
        dimensions: { ...input.dimensions, width: width * 8, viewportWidth: width, height: landscape ? 260 : 640, viewportHeight: landscape ? 260 : 640 },
        visibleDays: config.getChartVisibleDays(displayConfig, { orientation: landscape ? 'landscape' : 'portrait', isFullScreen: landscape }) };
      const layout = computeChartLayout(context);
      for (const key of ['sensation', 'appearance', 'observations']) assert.ok(layout.rows.blocks[key].height >= layout.rows.rowLineHeight * 3 - 1e-8);
      assert.ok(Number.isFinite(layout.scrollableContentHeight) && layout.scrollableContentHeight > 0);
      assert.ok(layout.dayBounds.every(d => d.width > 0));
      for (let i = 1; i < layout.dayBounds.length; i++) assert.equal(layout.dayBounds[i - 1].right, layout.dayBounds[i].left);
      if (displayConfig.thermalMode === 'curve') assert.ok(layout.chartAreaHeight >= 160);
      else assert.equal(layout.rows.blocks.interpretation.height, 34);
      assert.deepEqual(JSON.parse(JSON.stringify(computeChartLayout({ ...context, exportMode: true }))),
        JSON.parse(JSON.stringify(computeChartLayout({ ...context, displayConfig: null, exportMode: true }))));
    }
});
