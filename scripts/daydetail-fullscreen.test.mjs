import { measurementSourceLabel } from '../src/lib/temperatureMeasurements.js';
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { transform } from 'esbuild';
import { hooks, loadFrontend } from './helpers/load-frontend.mjs';

function nodes(value, result = []) {
  if (Array.isArray(value)) value.forEach(v => nodes(v, result));
  else if (value && typeof value === 'object' && value.props) {
    result.push(value);
    nodes(value.props.children, result);
  }
  return result;
}

const iconNames = ['ArrowLeft','ChevronLeft','ChevronRight','Edit2','Heart','Trash2',
  'MucusSectionIcon','Thermometer','Droplets','Circle','FileText','Plus','Loader2'];

test('DayDetail grande: título, cabecera, acciones y navegación sin sección duplicada de símbolo', async () => {
  const h = hooks();
  const calls = [];
  const { DayDetailFullScreen } = await loadFrontend('src/components/DayDetailFullScreen.jsx', {
    ...h.bindings,
    useEffect: () => undefined,
    createPortal: child => child,
    document: { body: {} },
    useThermometerMetadata: () => ({ devices: {} }), measurementSourceLabel,
    cn: (...classes) => classes.filter(Boolean).join(' '),
    measurementDisplay: m => `${m.temperature} °C`,
    measurementsFromRecord: record => record?.measurements || [],
    PeakModeButton: 'PeakModeButton',
    ...Object.fromEntries(iconNames.map(name => [name,name])),
  }, ['DayDetailFullScreen'], s => s.replace('export default function DayDetailFullScreen', 'function DayDetailFullScreen'));
  const view = DayDetailFullScreen({
    isoDate:'2026-11-29',formattedDate:'29/11/2026',cycleDay:61,
    details:{mucusSensation:'Húmeda',mucusAppearance:'Transparente',observationsText:'Notas muy largas'},
    record:{measurements:[{temperature:36.52, time:'07:10', selected:true}]},
    measurementCount:3, canPrevious:true,canNext:false,
    onPrevious:()=>calls.push('previous'),onNext:()=>calls.push('next'),onClose:()=>calls.push('close'),
    peakMode:'assign',peakAriaLabel:'Pico',onPeak:()=>calls.push('peak'),
    symbolLabel:'Sin símbolo',symbolUiState:'no-symbol-with-record',symbolClasses:'bg-slate-200',
    onSymbol:()=>calls.push('symbol'), onEditAll:()=>calls.push('all'),
    onTemperatures:()=>calls.push('temps'),onSensation:()=>calls.push('sens'),
    onAppearance:()=>calls.push('appearance'),onObservations:()=>calls.push('obs'),
    onRelations:()=>calls.push('relations'),onDelete:()=>calls.push('delete'),
    showRelations:true,hasPersistedRecord:true,
  });
  const all = nodes(view);
  const titles = all.filter(x=>x.type==='h2').map(x=>x.props.children.filter(v=>typeof v==='string').join(''));
  assert.deepEqual(titles, ['Temperatura','Moco cervical','Observaciones']);
  assert.ok(all.some(n => n.type==='h1' && n.props.children.includes('Detalle del día')));
  const actions = all.filter(n => n.type==='button');
  const find = label => actions.find(n=>n.props['aria-label']===label);
  assert.equal(find('Día siguiente').props.disabled,true);
  find('Día anterior').props.onClick();
  find('Editar símbolo: Sin símbolo').props.onClick();
  find('Editar registro en el formulario completo').props.onClick();
  find('Editar sensación').props.onClick();
  find('Editar apariencia').props.onClick();
  find('Editar observaciones').props.onClick();
  find('Ver o editar temperaturas').props.onClick();
  assert.deepEqual(calls,['previous','symbol','all','sens','appearance','obs','temps']);
});

test('DayDetail grande: los dos JSX y el componente base se pueden analizar', async () => {
  for (const path of ['src/components/DayDetail.jsx','src/components/DayDetailFullScreen.jsx']) {
    const content = await readFile(path,'utf8');
    await transform(content, { loader:'jsx' });
  }
});

async function renderDetail(props = {}, environment = {}) {
  const { DayDetailFullScreen } = await loadFrontend('src/components/DayDetailFullScreen.jsx', {
    ...hooks().bindings, useEffect: () => {}, createPortal: child => child,
    document: { body: {}, querySelector: () => environment.dialog || null },
    window: { innerWidth: 390, getSelection: () => ({ toString: () => environment.selection || '' }) },
    useThermometerMetadata: () => ({ devices: environment.devices || {} }), measurementSourceLabel,
    cn: (...v) => v.filter(Boolean).join(' '),
    measurementDisplay: m => `${m.use_corrected ? m.temperature_corrected : m.temperature} °C`,
    measurementsFromRecord: r => r?.measurements || [], PeakModeButton: 'PeakModeButton',
    ...Object.fromEntries(iconNames.map(name => [name, name])),
  }, ['DayDetailFullScreen'], s => s.replace('export default function DayDetailFullScreen', 'function DayDetailFullScreen'));
  return nodes(DayDetailFullScreen({ inline: true, isoDate: '2025-12-31', details: {}, measurementCount: 0, ...props }));
}
const textOf = value => Array.isArray(value) ? value.map(textOf).join(' ') : value?.props ? textOf(value.props.children) : typeof value === 'string' || typeof value === 'number' ? String(value) : '';

test('Detalle integrado: día vacío, año, textos completos, preferencias y totales honestos', async () => {
  const long = 'Observación extensa '.repeat(60) + '\nSegunda línea';
  const empty = await renderDetail({ details: { observationsText: long }, measurementCount: -1 });
  assert.equal(empty.some(n => n.type === 'h1'), false);
  assert.equal(empty.some(n => n.props['aria-label'] === 'Añadir registro'), false);
  assert.equal(empty.some(n => n.props['aria-label'] === 'Eliminar registro'), false);
  assert.equal(empty.some(n => n.props['aria-label'] === 'Sin relaciones'), false);
  assert.ok(textOf(empty).includes(long));
  assert.ok(textOf(empty).includes('2025'));
  assert.ok(textOf(empty).includes('Total de mediciones no disponible'));
  const filled = await renderDetail({ hasPersistedRecord: true, showRelations: true, hasRelations: true,
    record: { ignored: true, measurements: [{ selected: true, use_corrected: true, temperature_corrected: 36.8, time_corrected: '08:00' }] }, measurementCount: 2 });
  assert.ok(textOf(filled).includes('36.8 °C'));
  assert.ok(textOf(filled).includes('08:00'));
  assert.ok(textOf(filled).includes('Corregida'));
  assert.ok(textOf(filled).includes('Despreciada'));
  assert.ok(textOf(filled).includes('2 mediciones registradas'));
  assert.ok(filled.some(n => n.props['aria-label'] === 'Hubo relaciones'));
  assert.ok(filled.some(n => n.props['aria-label'] === 'Eliminar registro'));
});

test('Gestos reales del componente: direcciones, límites, scroll, controles, selección y editores', async () => {
  const environment = {};
  const calls = [];
  const view = await renderDetail({ canPrevious: true, canNext: true, onPrevious: () => calls.push(-1), onNext: () => calls.push(1) }, environment);
  const handlers = view.find(n => n.props.onPointerDown).props;
  const event = (x, y = 100, extra = {}) => ({ pointerType: 'touch', isPrimary: true, pointerId: 1, clientX: x, clientY: y, timeStamp: 0, target: { closest: () => null }, ...extra });
  const swipe = (start, end) => { handlers.onPointerDown(start); handlers.onPointerMove(end); handlers.onPointerUp(end); };
  swipe(event(250), event(100)); swipe(event(100), event(250));
  assert.deepEqual(calls, [1, -1]);
  for (const [start, end] of [
    [event(250), event(220)], [event(250), event(100, 300)], [event(10), event(150)],
    [event(380), event(100)], [event(250, 100, { pointerType: 'mouse' }), event(100)],
    [event(250, 100, { isPrimary: false }), event(100)],
    [event(250, 100, { target: { closest: () => ({}) } }), event(100)],
    [event(250), event(100, 100, { timeStamp: 1000 })],
  ]) swipe(start, end);
  handlers.onPointerDown(event(250)); handlers.onPointerCancel(); handlers.onPointerUp(event(100));
  environment.dialog = true; swipe(event(250), event(100)); environment.dialog = false;
  environment.selection = 'texto'; swipe(event(250), event(100));
  assert.deepEqual(calls, [1, -1]);
  for (const props of [{ canNext: false, canPrevious: false }, { canNext: true, canPrevious: true, gesturesDisabled: true }]) {
    const blocked = (await renderDetail({ ...props, onNext: () => calls.push(1), onPrevious: () => calls.push(-1) })).find(n => n.props.onPointerDown).props;
    for (const [a,b] of [[250,100],[100,250]]) { blocked.onPointerDown(event(a)); blocked.onPointerUp(event(b)); }
  }
  assert.deepEqual(calls, [1, -1]);
});

test('Acciones diarias compartidas: relaciones en cabecera y edición solo en pantalla independiente', async () => {
  const calls = [];
  for (const inline of [true, false]) {
    for (const hasPersistedRecord of [true, false]) {
      const view = await renderDetail({ inline, hasPersistedRecord, showRelations: true, hasRelations: hasPersistedRecord,
        onRelations: () => calls.push('relations'), onEditAll: () => calls.push('edit') });
      const label = hasPersistedRecord ? 'Editar registro en el formulario completo' : 'Añadir registro';
      const edit = view.find(n => n.props['aria-label'] === label);
      assert.equal(Boolean(edit), !inline);
      if (edit) edit.props.onClick();
      const actions = view.find(n =>
  n.props.className?.includes('grid-cols-3') &&
  nodes(n).some(child =>
    child.props['data-confirm-field'] === 'symbol'
  )
);

assert.ok(actions);
assert.equal(
  actions.props.className.includes('border-t'),
  inline
);
      const heart = nodes(actions).find(n => n.props['aria-label'] === (hasPersistedRecord ? 'Hubo relaciones' : 'Sin relaciones'));
      assert.equal(heart.props['aria-pressed'], hasPersistedRecord);
      heart.props.onClick();
      assert.equal(view.filter(n => n.props['aria-label'] === heart.props['aria-label']).length, 1);
    }
  }
  assert.deepEqual(calls, ['relations', 'relations', 'edit', 'relations', 'edit', 'relations']);
  const hidden = await renderDetail({ showRelations: false });
  assert.ok(hidden.some(n =>
  n.props.className?.includes('grid-cols-2') &&
  nodes(n).some(child =>
    child.props['data-confirm-field'] === 'symbol'
  )
));
  assert.equal(hidden.some(n => n.props['aria-label'] === 'Sin relaciones' || n.props['aria-label'] === 'Hubo relaciones'), false);
});


test('Presentación integrada une la navegación; independiente conserva marco y edición superior', async () => {
  for (const inline of [true, false]) {
    const view = await renderDetail({ inline, integrated: true });
    const navigationCard = view.find(n => n.type === 'section');
    assert.equal(navigationCard.props.className.includes('rounded-b-2xl'), inline);
    assert.equal(
  navigationCard.props.className.includes('border-[#E5D3DB]'),
  !inline
);
    assert.equal(view.some(n => n.type === 'header'), !inline);
    assert.equal(view.filter(n => n.type === 'h2').length, 3);
  }
});

test('Temperaturas conservan origen, nombre de dispositivo y horas original y corregida', async () => {
  const measurement = { selected: true, temperature: 36.5, time: '07:15', time_corrected: '08:00', use_corrected: true, temperature_corrected: 36.6 };
  for (const [source, devices, expected] of [
    ['manual', {}, 'Manual'], ['bluetooth', {}, 'Vinca 2'],
    ['bluetooth', { thermometer: { customName: 'Mi termómetro' } }, 'Mi termómetro'],
    [undefined, {}, 'Origen no registrado'],
  ]) {
    const view = await renderDetail({ record: { measurements: [{ ...measurement, source, device_key: 'thermometer', device_model: 'BM-Vinca2' }] } }, { devices });
    const text = textOf(view);
    assert.ok(text.includes(expected));
    assert.ok(text.includes('07:15'));
    assert.ok(/Hora corregida:\s+08:00/.test(text));
    assert.ok(text.includes('Corregida'));
  }
});
