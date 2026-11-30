import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { transform } from 'esbuild';
import { hooks, loadFrontend } from './helpers/load-frontend.mjs';

const icons = ['ArrowLeft','ChevronLeft','ChevronRight','Edit2','Heart','Trash2',
  'Thermometer','Droplets','Circle','FileText','Plus','Loader2'];

test('Mis registros: dos modos, misma fecha, selector compacto', async () => {
  const source = await readFile('src/pages/RecordsPage.jsx', 'utf8');
  assert.match(source, /const \[recordsViewMode, setRecordsViewMode\] = useState\('monthly'\)/);
  assert.match(source, /displayMode=\{recordsViewMode\}/);
  assert.match(source, /recordsViewMode !== 'monthly' && 'hidden'/);
  assert.match(source, /'Mensual'/);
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
