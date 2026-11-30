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
  'Thermometer','Droplets','Circle','FileText','Plus','Loader2'];

test('DayDetail grande: título, cabecera, acciones y navegación sin sección duplicada de símbolo', async () => {
  const h = hooks();
  const calls = [];
  const { DayDetailFullScreen } = await loadFrontend('src/components/DayDetailFullScreen.jsx', {
    ...h.bindings,
    useEffect: () => undefined,
    createPortal: child => child,
    document: { body: {} },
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
