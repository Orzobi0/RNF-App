import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import * as dates from 'date-fns';
import { es } from 'date-fns/locale/index.js';
import computePeakStatuses from '../src/lib/computePeakStatuses.js';
import { hooks, loadFrontend } from './helpers/load-frontend.mjs';

const nodes = (value, result = []) => {
  if (Array.isArray(value)) value.forEach(v => nodes(v, result));
  else if (value?.props) { result.push(value); nodes(value.props.children, result); }
  return result;
};
async function harness() {
  const h = hooks();
  const source = await readFile('src/pages/DashboardPage.jsx', 'utf8');
  const bindings = {};
  for (const match of source.matchAll(/import\s+([\s\S]*?)\s+from\s+['"][^'"]+['"]/g)) {
    for (const name of match[1].replace(/[{},]/g, ' ').trim().split(/\s+/)) bindings[name] = name;
  }
  let user = { uid: 'one' };
  const calls = [];
  Object.assign(bindings, h.bindings, dates, { es, computePeakStatuses,
    useAuth: () => ({ user }), useFemometer: () => ({ enabled: true }),
    FERTILITY_SYMBOL_OPTIONS: [{ value: null, label: 'Sin símbolo' }],
    cn: (...v) => v.filter(Boolean).join(' '), motion: new Proxy({}, { get: (_, key) => key }),
  });
  const { CycleOverviewCard } = await loadFrontend('src/pages/DashboardPage.jsx', bindings, ['CycleOverviewCard']);
  const today = dates.format(new Date(), 'yyyy-MM-dd');
  const props = { todayIsoDate: today,
    cycleData: { id: 'cycle', startDate: dates.format(dates.addDays(new Date(), -39), 'yyyy-MM-dd'), currentDay: 40, records: [] },
    onEdit: (...args) => calls.push(args), onSaveDetails: (...args) => calls.push(args),
    onSaveMucus: (...args) => calls.push(args), onLoadMeasurements: () => [], onSaveMeasurements: () => {},
    cycleStatusSummary: { status: 'fertile-open', headline: 'Hoy', body: 'Estado de hoy' },
  };
  const render = () => nodes(h.render(() => ({ props: { value: CycleOverviewCard(props) } })));
  const detail = () => render().find(n => n.type === 'DayDetail').props;
  const ring = () => render().find(n => n.type === 'DashboardCycleRing').props;
  return { props, render, detail, ring, calls, setUser: uid => { user = { uid }; } };
}

test('Dashboard permanente: hoy, límites, fecha vacía editable y volver a hoy', async () => {
  const h = await harness();
  assert.equal(h.detail().isoDate, h.props.todayIsoDate);
  assert.equal(h.detail().onClose, undefined);
  assert.equal(h.detail().integrated, true);
  assert.equal(h.detail().dailyNavigation, true);
  assert.equal(h.detail().canNextDay, false);
  h.detail().onNextDay();
  assert.equal(h.detail().isoDate, h.props.todayIsoDate);
  for (let i = 0; i < 45; i++) h.detail().onPreviousDay();
  assert.equal(h.detail().isoDate, h.props.cycleData.startDate);
  assert.equal(h.detail().canPreviousDay, false);
  h.detail().onAdd(h.detail().isoDate, 'moco', 'mucusSensation');
  assert.equal(h.calls[0][0].isoDate, h.props.cycleData.startDate);
  assert.equal(h.calls[0][0].cycleDay, 1);
  assert.equal(h.ring().currentDay, 40);
  assert.equal(h.ring().days[0].day, 1);
assert.equal(h.ring().rangeStartDay, 1);

h.detail().onReturnToday();

assert.equal(h.detail().isToday, true);
assert.equal(h.ring().days[0].day, 13);
assert.equal(h.ring().rangeStartDay, 13);
  assert.equal(h.render().filter(n => n.type === 'DayDetail').length, 1);
  assert.equal(h.render().filter(n => n.type === 'DashboardBluetoothStatus').length, 1);
});

test('Guardar, actualizar y borrar resuelven datos por fecha sin snapshots', async () => {
  const h = await harness();
  h.detail().onPreviousDay();
  const isoDate = h.detail().isoDate;
  const record = { id: 'saved', isoDate, observations: 'Uno', fertility_symbol: 'spot' };
  h.props.cycleData.records = [record];
  assert.equal(h.detail().details.observationsText, 'Uno');
  h.props.cycleData.records = [{ ...record, id: 'replacement', observations: 'Dos' }];
  assert.equal(h.detail().details.record.id, 'replacement');
  assert.equal(h.detail().details.observationsText, 'Dos');
  h.detail().onSaveDetails(isoDate, { observations: 'Tres' });
  assert.deepEqual(h.calls[0], [isoDate, { observations: 'Tres' }]);
  h.props.cycleData.records = [];
  assert.equal(h.detail().isoDate, isoDate);
  assert.equal(h.detail().details.record.id, `placeholder-${isoDate}`);
  assert.equal(h.detail().details.hasObservations, false);
});

test('Ciclo/cuenta reinician hoy; medianoche sigue hoy pero conserva consulta anterior', async () => {
  const h = await harness();
  h.detail().onPreviousDay();
  const selected = h.detail().isoDate;
  h.props.todayIsoDate = dates.format(dates.addDays(dates.parseISO(h.props.todayIsoDate), 1), 'yyyy-MM-dd');
  h.props.cycleData.currentDay++;
  assert.equal(h.detail().isoDate, selected);
  h.detail().onReturnToday();
  h.props.todayIsoDate = dates.format(dates.addDays(dates.parseISO(h.props.todayIsoDate), 1), 'yyyy-MM-dd');
  h.props.cycleData.currentDay++;
  assert.equal(h.detail().isoDate, h.props.todayIsoDate);
  h.detail().onPreviousDay(); h.setUser('two');
  assert.equal(h.detail().isoDate, h.props.todayIsoDate);
  h.detail().onPreviousDay(); h.props.cycleData.id = 'new-cycle';
  assert.equal(h.detail().isoDate, h.props.todayIsoDate);
});

test('Anillo usa solo ciclo real, excluye placeholders/futuros y conserva postpico sin registro', async () => {
  const h = await harness();
  const peak = dates.format(dates.addDays(new Date(), -2), 'yyyy-MM-dd');
  h.props.cycleData.records = [
    { id: 'peak', isoDate: peak, peak_marker: 'peak', fertility_symbol: 'white' },
    { id: 'placeholder-today', isoDate: h.props.todayIsoDate },
    { id: 'other-cycle', isoDate: '2000-01-01', fertility_symbol: 'red' },
    { id: 'future', isoDate: '2099-01-01', fertility_symbol: 'red' },
  ];
  const days = h.ring().days;
  assert.equal(days.filter(d => d.hasRecord).length, 1);
  assert.equal(days.at(-3).symbol, 'white');
  assert.equal(days.at(-3).peakStatus, 'P');
  assert.equal(days.at(-1).hasRecord, false);
  assert.equal(days.at(-1).peakStatus, '2');
  h.props.cycleData.startDate = peak; h.props.cycleData.currentDay = 3;
  assert.equal(h.ring().days[0].day, 1);
  assert.ok(h.ring().days.slice(3).every(d => !d.hasRecord));
});

test('Resumen conserva tonos, acciones y preferencia sin separador huérfano', async () => {
  const h = await harness();
  for (const [status, color] of [['relative-infertile', 'emerald'], ['fertile-open', 'rose'], ['peak-day', 'pink'], ['postpeak-2', 'pink'], ['temperature-estimated', 'sky'], ['mucus-estimated', 'sky'], ['postovulatory-confirmed', 'blue'], ['unknown', 'slate']]) {
    h.props.cycleStatusSummary.status = status;
    assert.ok(h.render().find(n => n.props['aria-label'] === 'Abrir gráfica con interpretación').props.className.includes(color));
  }
  h.props.showDailyStatusCard = false;
  const view = h.render();
  assert.equal(view.some(n => n.props['aria-label'] === 'Abrir gráfica con interpretación'), false);
  assert.equal(view.find(n => n.props.className?.includes('grid-cols-2')).props.className.includes('border-t'), false);
  assert.ok(view.some(n => n.props['aria-label'] === 'Editar CPM'));
  assert.ok(view.some(n => n.props['aria-label'] === 'Editar T-8'));
});

test('Compacto diario: navegación, retorno, Atrás y editores únicos con fecha compartida', async () => {
  const h = hooks();
  const source = await readFile('src/components/DayDetail.jsx', 'utf8');
  const bindings = {};
  for (const match of source.matchAll(/import\s+([\s\S]*?)\s+from\s+['"][^'"]+['"]/g)) {
    for (const name of match[1].replace(/[{},]/g, ' ').trim().split(/\s+/)) bindings[name] = name;
  }
  let backs = [];
  const calls = [];
  Object.assign(bindings, h.bindings, dates, { es, useEffect: () => {},
    useAuth: () => ({ preferences: {} }), normalizeStoredPreferences: () => ({ showRelationsRow: true }),
    useBackClose: (active, close) => backs.push({ active, close }), isNativeAndroid: () => true,
    useReducedMotion: () => true, computePeakState: () => ({ mode: 'assign' }),
    measurementsFromRecord: r => r?.measurements || [],
    cn: (...v) => v.filter(Boolean).join(' '), motion: new Proxy({}, { get: (_, key) => key }),
  });
  const { DayDetail } = await loadFrontend('src/components/DayDetail.jsx', bindings, ['DayDetail']);
  const props = { formOpen: false, integrated: true, dailyNavigation: true, isToday: true, isoDate: '2026-01-03',
    canPreviousDay: true, canNextDay: false,
    details: { record: { id: 'one', measurementsLoaded: true, measurementsComplete: true, measurements: [] } },
    onPreviousDay: () => calls.push('previous'), onNextDay: () => calls.push('next'), onReturnToday: () => calls.push('today'),
    onEdit: record => calls.push({ edit: record.id }), onAdd: iso => calls.push({ add: iso }),
    onSaveDetails: (iso, values) => calls.push({ iso, values }),
  };
  const render = () => { backs = []; return nodes(h.render(() => ({ props: { value: DayDetail(props) } }))); };
  let view = render();
  assert.ok(backs.every(b => !b.active));
  assert.equal(view.find(n => n.props['aria-label'] === 'Día siguiente').props.disabled, true);
  view.find(n => n.props['aria-label'] === 'Día anterior').props.onClick();
  assert.equal(view.some(n => n.props.children.includes('Volver a hoy')), false);
  props.isToday = false; props.isoDate = '2026-01-02'; view = render();
  view.find(n => n.type === 'button' && n.props.children.includes('Volver a hoy')).props.onClick();
  assert.deepEqual(calls, ['previous', 'today']);
  view.find(n => n.props['aria-label'] === 'Ver detalle').props.onClick(); view = render();
  assert.equal(view.find(n => n.type === 'DayDetailFullScreen').props.inline, false);
  assert.equal(view.find(n => n.type === 'DayDetailFullScreen').props.isoDate, props.isoDate);
  view.find(n => n.type === 'DayDetailFullScreen').props.onObservations(); view = render();
  backs.find(b => b.active).close();
  assert.ok(render().some(n => n.type === 'DayDetailFullScreen'));
  view.find(n => n.type === 'ObservationsQuickEditSheet').props.onSave({ observations: 'Fecha correcta' });
  assert.deepEqual(calls.at(-1), { iso: props.isoDate, values: { observations: 'Fecha correcta' } });
  for (const name of ['TemperatureMeasurementsSheet', 'ObservationsQuickEditSheet', 'SymbolQuickEditSheet', 'MucusQuickEditSheet']) {
    assert.equal(view.filter(n => n.type === name).length, 1);
    assert.equal(view.find(n => n.type === name).props.isoDate, props.isoDate);
  }
  view.find(n => n.type === 'ObservationsQuickEditSheet').props.onOpenChange(false); render();
  // The pending async load must not remove the detail's back layer. The form
  // temporarily replaces its UI, then returns to current data at the same date.
  for (const saved of [true, false]) {
    props.details = { record: saved ? { id: 'one', isoDate: props.isoDate } : null };
    view = render();
    view.find(n => n.type === 'DayDetailFullScreen').props.onEditAll();
    assert.deepEqual(calls.at(-1), saved ? { edit: 'one' } : { add: props.isoDate });
    assert.ok(render().some(n => n.type === 'DayDetailFullScreen'));
    assert.ok(backs.some(b => b.active));
    props.formOpen = true;
    assert.equal(render().some(n => n.type === 'DayDetailFullScreen'), false);
    backs.find(b => b.active).close(); // The underlying detail cannot consume form Back.
    props.details = { record: { id: 'updated', isoDate: props.isoDate }, observationsText: 'Actualizado' };
    props.formOpen = false;
    const returned = render().find(n => n.type === 'DayDetailFullScreen').props;
    assert.equal(returned.isoDate, props.isoDate);
    assert.equal(returned.details.observationsText, 'Actualizado');
  }
  backs.find(b => b.active).close();
  assert.equal(render().some(n => n.type === 'DayDetailFullScreen'), false);
});
