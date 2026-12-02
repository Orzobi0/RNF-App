import { measurementSourceLabel } from '../src/lib/temperatureMeasurements.js';
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { transform } from 'esbuild';
import { hooks, loadFrontend } from './helpers/load-frontend.mjs';

const icons = ['ArrowLeft','ChevronLeft','ChevronRight','Edit2','Heart','Trash2',
  'MucusSectionIcon','Thermometer','Droplets','Circle','FileText','Plus','Loader2'];

test('Mis registros: dos modos, misma fecha, cabecera integrada', async () => {
  const source = await readFile('src/pages/RecordsPage.jsx', 'utf8');
  assert.match(source, /const \[recordsViewMode, setRecordsViewMode\] = useState\('monthly'\)/);
  assert.match(source, /displayMode=\{recordsViewMode\}/);
  assert.match(source, /recordsViewMode !== 'monthly' && 'hidden'/);
  assert.match(source, /'Calendario'/);
  assert.match(source, /'Detalle'/);
  await transform(source, { loader: 'jsx' });
});

test('DayDetail integrado no desmonta los editores y usa la misma vista grande', async () => {
  const source = await readFile('src/components/DayDetail.jsx', 'utf8');
  assert.match(source, /displayMode === 'detail' && 'hidden'/);
  assert.match(source, /inline=\{displayMode === 'detail'\}/);
  assert.match(source, /fullOpen \|\| displayMode === 'detail'/);
  await transform(source, { loader: 'jsx' });
});

test('Detalle integrado no usa portal modal ni bloquea el fondo', async () => {
  const h = hooks();
  let portalCalls = 0;
  const { DayDetailFullScreen } = await loadFrontend('src/components/DayDetailFullScreen.jsx', {
    ...h.bindings,
    useEffect: () => undefined,
    createPortal: child => { portalCalls++; return child; },
    document: { body: {} },
    useThermometerMetadata: () => ({ devices: {} }), measurementSourceLabel,
    cn: (...v) => v.filter(Boolean).join(' '),
    measurementDisplay: m => String(m.temperature),
    measurementsFromRecord: record => record?.measurements || [],
    PeakModeButton: 'PeakModeButton',
    ...Object.fromEntries(icons.map(name => [name, name])),
  }, ['DayDetailFullScreen'], s => s.replace('export default function DayDetailFullScreen', 'function DayDetailFullScreen'));
  const props = {
    inline: true, isoDate: '2026-11-29', formattedDate: '29/11/2026', cycleDay: 61,
    details: {}, record: {}, measurementCount: 0, symbolClasses: 'bg-slate-200',
    peakMode: 'assign', symbolLabel: 'Sin símbolo'
  };
  const content = DayDetailFullScreen(props);
  assert.equal(portalCalls, 0);
  assert.equal(content.props['aria-modal'], undefined);
  assert.equal(content.props.role, undefined);
  const overlay = DayDetailFullScreen({ ...props, inline: false });
  assert.equal(portalCalls, 1);
  assert.equal(overlay.props.role, 'dialog');
});
import * as dates from 'date-fns';
import { es } from 'date-fns/locale/index.js';

function tree(value, found = []) {
  if (Array.isArray(value)) value.forEach(v => tree(v, found));
  else if (value?.props) { found.push(value); tree(value.props.children, found); }
  return found;
}
async function recordsHarness(archived = false, withRecord = false) {
  const h = hooks();
  const source = await readFile('src/pages/RecordsPage.jsx', 'utf8');
  const bindings = {};
  // Imported visual components are leaves; execute the real RecordsExperience hooks and callbacks.
  for (const match of source.matchAll(/import\s+([\s\S]*?)\s+from\s+['"][^'"]+['"]/g)) {
    for (const name of match[1].replace(/[{},]/g, ' ').trim().split(/\s+/)) bindings[name] = name;
  }
  const current = { id: 'current', startDate: dates.format(dates.addDays(new Date(), -40), 'yyyy-MM-dd'), data: [] };
  const old = { id: 'old', startDate: '2025-12-28', endDate: '2026-01-03', data: [], issues: [{ type: 'duplicate' }] };
  if (withRecord) {
    const cycle = archived ? old : current;
    const isoDate = archived ? old.endDate : dates.format(new Date(), 'yyyy-MM-dd');
    cycle.data.push({ id: 'record-one', isoDate, mucusSensation: 'Húmeda', observations: 'Conservar', measurements: [] });
  }
  let back;
  let navigated;
  const loaded = [];
  Object.assign(bindings, h.bindings, dates, {
    es, useLayoutEffect: h.bindings.useEffect,
    useBackClose: (active, close) => { back = active ? close : undefined; }, isNativeAndroid: () => true,
    useLocation: () => ({ state: null }), useNavigate: () => (url => { navigated = url; }),
    useCycleData: () => ({ currentCycle: current, archivedCycles: [old], repairDialogState: {} }),
    useAuth: () => ({ preferences: {} }), normalizeStoredPreferences: () => ({ showRelationsRow: true }),
    useToast: () => ({ toast: () => {} }), useFemometer: () => ({ enabled: false }),
    loadFormMeasurements: async (record, cycleId) => { loaded.push({ record, cycleId }); return [{ id: 'm1', temperature: 36.5, selected: true }]; },
    FERTILITY_SYMBOL_OPTIONS: [{ value: 'none' }], computePeakStatuses: () => ({}),
    formatCycleTitle: () => 'Fechas del ciclo', formatCycleMeta: () => 'Metadatos',
    useThermometerMetadata: () => ({ devices: {} }), measurementSourceLabel,
    cn: (...v) => v.filter(Boolean).join(' '), buttonVariants: () => '',
    motion: new Proxy({}, { get: (_, key) => key }),
  });
  const { RecordsExperience, RecordsHeader } = await loadFrontend('src/pages/RecordsPage.jsx', bindings, ['RecordsExperience', 'RecordsHeader']);
  const props = archived ? { cycle: old } : {};
  const render = () => tree(h.render(() => ({ props: { value: RecordsExperience(props) } })));
  return { render, RecordsHeader, current, old, loaded, back: () => back?.(), navigated: () => navigated, cleanup: () => h.cleanup() };
}

test('Mis registros: ampliar comparte fecha, flechas limitadas, Atrás y ciclos archivados', async () => {
  for (const archived of [false, true]) {
    const h = await recordsHarness(archived);
    let view = h.render();
    let detail = view.find(n => n.type === 'DayDetail');
    const initial = detail.props.isoDate;
    assert.equal(detail.props.displayMode, 'monthly');
    detail.props.onExpand();
    view = h.render(); detail = view.find(n => n.type === 'DayDetail');
    assert.equal(detail.props.displayMode, 'detail'); assert.equal(detail.props.isoDate, initial);
    assert.equal(detail.props.canNextDay, false);
    detail.props.onNextDay();
    assert.equal(h.render().find(n => n.type === 'DayDetail').props.isoDate, initial);
    detail.props.onPreviousDay();
    view = h.render(); detail = view.find(n => n.type === 'DayDetail');
    const previous = dates.format(dates.addDays(dates.parseISO(initial), -1), 'yyyy-MM-dd');
    assert.equal(detail.props.isoDate, previous);
    const header = view.find(n => n.type === h.RecordsHeader);
    const headerNodes = tree(h.RecordsHeader(header.props));
    assert.ok(headerNodes.find(n => n.props['aria-label'] === 'Modo de visualización de registros'));
    assert.equal(headerNodes.filter(n => n.type === 'button' && n.props['aria-pressed'] !== undefined).length, 2);
    assert.equal(headerNodes.some(n => n.props['aria-label'] === 'Volver a mis ciclos'), false);
    assert.ok(view.find(n => n.type === 'DataIssuesBanner'));
    h.back();
    detail = h.render().find(n => n.type === 'DayDetail');
    assert.equal(detail.props.displayMode, 'monthly'); assert.equal(detail.props.isoDate, previous);
    if (archived) {
      for (let i = 0; i < 12; i++) { detail.props.onPreviousDay(); detail = h.render().find(n => n.type === 'DayDetail'); }
      assert.equal(detail.props.isoDate, h.old.startDate); assert.equal(detail.props.canPreviousDay, false);
    }
    h.cleanup();
  }
});

test('DayDetail: ampliar integrado y dashboard reutilizan contenido y editores; destino BLE visible', async () => {
  for (const integrated of [false, true]) {
    const h = hooks();
    const source = await readFile('src/components/DayDetail.jsx', 'utf8');
    const bindings = {};
    for (const match of source.matchAll(/import\s+([\s\S]*?)\s+from\s+['"][^'"]+['"]/g)) {
      for (const name of match[1].replace(/[{},]/g, ' ').trim().split(/\s+/)) bindings[name] = name;
    }
    Object.assign(bindings, h.bindings, dates, {
      es, useEffect: () => {}, useBackClose: () => {}, isNativeAndroid: () => false,
      useReducedMotion: () => true, useAuth: () => ({ preferences: {} }),
      normalizeStoredPreferences: () => ({ showRelationsRow: true }), computePeakState: () => ({ mode: 'assign' }),
      useThermometerMetadata: () => ({ devices: {} }), measurementSourceLabel,
    cn: (...v) => v.filter(Boolean).join(' '), motion: new Proxy({}, { get: (_, key) => key }),
      measurementsFromRecord: r => r?.measurements || [],
    });
    const { DayDetail } = await loadFrontend('src/components/DayDetail.jsx', bindings, ['DayDetail']);
    let mode = 'monthly'; let saves = [];
    const render = () => tree(h.render(() => ({ props: { value: DayDetail({
      id: 'day-detail-card', isoDate: '2026-11-29', displayMode: mode, integrated, onClose: () => {},
      onExpand: integrated ? () => { mode = 'detail'; } : undefined,
      details: { record: { id: 'one', measurementsLoaded: true, measurementsComplete: true, measurements: [] } },
      onSaveDetails: (iso, values) => saves.push({ iso, values }),
    }) } })));
    let view = render();
    const compact = view.find(n => n.props.id === 'day-detail-card');
    assert.equal(compact.props.className.includes('rounded-3xl'), !integrated);
    assert.equal(compact.props.className.includes('border-t '), integrated);
    assert.equal(view.some(n => n.props['aria-label'] === 'Cerrar detalle del día'), false);
    const expand = view.find(n => n.props['aria-label'] === 'Ver detalle');
    assert.ok(expand.props.children.includes('Ver detalle '));
    assert.ok(view.indexOf(expand) > view.findIndex(n => n.props['aria-label'] === 'Editar observaciones'));
    expand.props.onClick();
    view = render();
    let full = view.find(n => n.type === 'DayDetailFullScreen');
    assert.equal(full.props.inline, integrated);
    assert.equal(full.props.isoDate, '2026-11-29');
    if (integrated) {
      assert.equal(full.props.id, 'day-detail-card');
      assert.equal(view.filter(n => n.props.id === 'day-detail-card').length, 1);
    }
    full.props.onObservations();
    view = render();
    assert.equal(view.find(n => n.type === 'ObservationsQuickEditSheet').props.open, true);
    assert.equal(view.find(n => n.type === 'DayDetailFullScreen').props.gesturesDisabled, true);
    view.find(n => n.type === 'ObservationsQuickEditSheet').props.onSave({ observations: 'Texto completo' });
    assert.deepEqual(saves, [{ iso: '2026-11-29', values: { observations: 'Texto completo' } }]);
    view.find(n => n.type === 'ObservationsQuickEditSheet').props.onOpenChange(false);
    full = render().find(n => n.type === 'DayDetailFullScreen');
    await full.props.onTemperatures();
    view = render();
    assert.equal(view.find(n => n.type === 'TemperatureMeasurementsSheet').props.open, true);
    view.find(n => n.type === 'TemperatureMeasurementsSheet').props.onOpenChange(false);
    if (!integrated) {
      render().find(n => n.type === 'DayDetailFullScreen').props.onClose();
      assert.equal(render().some(n => n.type === 'DayDetailFullScreen'), false);
    }
  }
});

test('Calendario vuelve al mes de la fecha compartida y avisos quedan fuera del bloque oculto', async () => {
  const h = await recordsHarness(true);
  let view = h.render();
  const container = view.find(n => n.props.onScroll && n.props.ref);
  const fakeScroll = { style: {}, scrollLeft: 0, clientWidth: 360 };
  container.props.ref.current = fakeScroll;
  view.find(n => n.type === 'Calendar').props.onSelect(dates.parseISO('2025-12-31'));
  view = h.render();
  view.find(n => n.type === 'DayDetail').props.onExpand();
  view = h.render();
  view.find(n => n.type === 'DayDetail').props.onNextDay();
  view = h.render();
  assert.equal(view.find(n => n.type === 'DayDetail').props.isoDate, '2026-01-01');
  assert.equal(view.filter(n => n.props.className?.split(' ').includes('hidden')).some(n => tree(n).some(child => child.type === 'DataIssuesBanner')), false);
  const header = view.find(n => n.type === h.RecordsHeader);
  tree(h.RecordsHeader(header.props)).find(n => n.type === 'button' && n.props.children.includes('Calendario')).props.onClick();
  view = h.render();
  assert.equal(view.find(n => n.type === 'DayDetail').props.isoDate, '2026-01-01');
  const months = view.filter(n => n.props['data-calendar-month']);
  assert.equal(fakeScroll.scrollLeft, months.findIndex(n => n.props['data-calendar-month'] === '2026-01') * 360);
  assert.ok(view.filter(n => n.type === 'Calendar').every(n => dates.format(n.props.selected, 'yyyy-MM-dd') === '2026-01-01'));
  h.cleanup();
});

test('El botón superior edita el registro seleccionado con carga completa o añade un día vacío', async () => {
  for (const archived of [false, true]) {
    const h = await recordsHarness(archived, true);
    let view = h.render();
    const header = () => tree(h.RecordsHeader(view.find(n => n.type === h.RecordsHeader).props));
    const day = view.find(n => n.type === 'DayDetail');
    day.props.onExpand();
    view = h.render();
    header().find(n => n.props['aria-label'] === 'Editar registro seleccionado').props.onClick();
    await new Promise(resolve => setImmediate(resolve));
    view = h.render();
    const form = view.find(n => n.type === 'DataEntryForm');
    assert.equal(form.props.initialData.id, 'record-one');
    assert.equal(form.props.initialData.observations, 'Conservar');
    assert.equal(form.props.initialData.measurementsComplete, true);
    assert.equal(form.props.initialData.measurements[0].id, 'm1');
    assert.equal(form.props.isEditing, true);
    assert.equal(h.loaded.length, 1);
    form.props.onCancel();
    view = h.render();
    view.find(n => n.type === 'DayDetail').props.onPreviousDay();
    view = h.render();
    const date = view.find(n => n.type === 'DayDetail').props.isoDate;
    header().find(n => n.props['aria-label'] === (archived ? 'Añadir registro al ciclo archivado' : 'Añadir registro')).props.onClick();
    view = h.render();
    const empty = view.find(n => n.type === 'DataEntryForm');
    assert.equal(empty.props.initialData, null);
    assert.equal(empty.props.defaultIsoDate, date);
    assert.equal(h.loaded.length, 1);
    h.cleanup();
  }
});


test('Calendario integra cabecera, calendario y compacto en una sola superficie', async () => {
  const h = await recordsHarness();
  const view = h.render();
  const surface = view.find(n => n.props['data-records-surface'] === 'monthly');
  assert.ok(surface.props.className.includes('bg-white'));
  const children = tree(surface);
  assert.ok(children.some(n => n.type === h.RecordsHeader));
  assert.ok(children.some(n => n.type === 'Calendar'));
  assert.equal(children.find(n => n.type === 'DayDetail').props.integrated, true);
  const scroller = children.find(n => n.props.onScroll);
  assert.ok(scroller.props.className.includes('snap-x'));
  assert.equal(/rounded-|shadow-|border /.test(scroller.props.className), false);
  assert.equal(children.some(n => n.type === 'DataIssuesBanner'), false);
  h.cleanup();
});
