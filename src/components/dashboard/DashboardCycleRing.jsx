import React, { useId } from 'react';
import { getSymbolAppearance, getSymbolColorPalette } from '@/config/fertilitySymbols';

const SIZE = 168;
const CENTER = SIZE / 2;
const DAYS = 28;
const RADIUS = 64;
const WIDTH = 22;
const FUTURE_WIDTH = 14;
const INNER = RADIUS - WIDTH / 2;
const OUTER = RADIUS + WIDTH / 2;
const STEP = 360 / DAYS;

const point = (r, angle) => {
  const rad = angle * Math.PI / 180;
  return [CENTER + r * Math.cos(rad), CENTER + r * Math.sin(rad)];
};

// Los sectores comparten sus límites. Solo se redondean los extremos
// del tramo transcurrido al encontrarse con el tramo futuro, o un contorno interior.
function wedge(a, b, inner, outer, roundStart = false, roundEnd = false) {
  const start = roundStart ? 1.3 : 0;
  const end = roundEnd ? 1.3 : 0;
  const deg = (distance, radius) => distance / radius * 180 / Math.PI;
  const p = (r, angle) => point(r, angle).join(' ');
  return `M${p(outer, a + deg(start, outer))} ` +
    `A${outer} ${outer} 0 0 1 ${p(outer, b - deg(end, outer))} ` +
    `Q${p(outer, b)} ${p(outer - end, b)} ` +
    `L${p(inner + end, b)} Q${p(inner, b)} ${p(inner, b - deg(end, inner))} ` +
    `A${inner} ${inner} 0 0 0 ${p(inner, a + deg(start, inner))} ` +
    `Q${p(inner, a)} ${p(inner + start, a)} ` +
    `L${p(outer - start, a)} Q${p(outer, a)} ${p(outer, a + deg(start, outer))} Z`;
}

function radialLine(r1, r2, angle, props) {
  const [x1, y1] = point(r1, angle);
  const [x2, y2] = point(r2, angle);
  return <line x1={x1} y1={y1} x2={x2} y2={y2} {...props} />;
}

// Decoración de la variante de referencia aprobada. Sin fondo rectangular propio.
export function DashboardHeaderRibbons({ confirmationScope } = {}) {
  return (
    <svg data-dashboard-scope={confirmationScope} data-confirm-waves="" aria-hidden="true" focusable="false" viewBox="0 0 340 172"
      preserveAspectRatio="none" className="pointer-events-none absolute inset-0 -z-10 h-full w-full">
      <path className="ribbon" d="M0 39 C73 67 106 75 180 38 S281 5 340 1 L340 24 C274 24 245 45 183 66 S64 83 0 58Z" fill="#EBA0B8" opacity=".15" />
      <path className="ribbon" d="M0 82 C83 43 118 92 197 80 S286 23 340 12 L340 31 C276 54 266 94 197 100 S82 68 0 106Z" fill="#D45870" opacity=".075" />
      <path className="ribbon" d="M0 91 C76 60 132 118 215 101 S299 68 340 45 L340 57 C298 86 264 115 214 115 S83 83 0 110Z" fill="#EBA0B8" opacity=".11" />
    </svg>
  );
}

/**
 * Presentación únicamente. rangeStartDay y days proceden del padre.
 * days: [{ day, hasRecord, symbol, peakStatus }]. Sin gestos ni callbacks.
 * Los días futuros son posiciones de referencia, no predicciones.
 */
function DashboardCycleRing({ confirmationScope, currentDay, selectedDay, rangeStartDay, days = [] }) {
  const uid = useId().replace(/[^a-zA-Z0-9_-]/g, '');
  const spotId = `dashboard-ring-spot-${uid}`;
  const descId = `dashboard-ring-desc-${uid}`;
  const sheenId = `dashboard-ring-sheen-${uid}`;
  const glossId = `dashboard-ring-gloss-${uid}`;
  const futureSheenId = `dashboard-ring-future-sheen-${uid}`;
  if (!Number.isInteger(currentDay) || currentDay < 1) return null;

  const latestStart = Math.max(1, currentDay - DAYS + 1);
  const firstDay = Number.isInteger(rangeStartDay)
    ? Math.max(1, Math.min(rangeStartDay, latestStart))
    : latestStart;
  const lastDay = Math.min(currentDay, firstDay + DAYS - 1);
  const hasFuture = lastDay < firstDay + DAYS - 1;
  const byDay = new Map(days.map((day) => [day.day, day]));
  const segments = Array.from({ length: DAYS }, (_, i) => {
    const day = firstDay + i;
    const info = byDay.get(day);
    const future = day > currentDay;
    const hasRecord = !future && Boolean(info?.hasRecord);
    const symbol = hasRecord ? info?.symbol : null;
    const peak = future ? null : info?.peakStatus;
    const palette = getSymbolColorPalette(symbol);
    const fill = future ? '#E6EBF0' : !hasRecord ? '#E4E8ED' :
      symbol === 'spot' ? `url(#${spotId})` : palette.main;
    const label = future ? 'Día futuro' : !hasRecord ? 'Sin registro' : getSymbolAppearance(symbol).label;
    const a = -90 + i * STEP;
    const b = a + STEP;
    const inner = future ? RADIUS - FUTURE_WIDTH / 2 : INNER;
    const outer = future ? RADIUS + FUTURE_WIDTH / 2 : OUTER;
    return { day, isoDate: info?.isoDate, a, b, mid: a + STEP / 2, fill, future, symbol, peak, label, inner, outer,
      shape: wedge(a, b, inner, outer, hasFuture && i === 0, hasFuture && day === currentDay) };
  });
  const selected = segments.find((s) => !s.future && s.day === selectedDay);
  const today = segments.find((s) => s.day === currentDay);
  const description = segments.filter((s) => !s.future).map((s) =>
    `Día ${s.day}: ${s.label}${s.peak === 'P' ? ', pico' : ['1', '2', '3'].includes(s.peak) ? `, postpico +${s.peak}` : ''}`
  ).join('. ');
  const pastShape = segments.filter(s => !s.future).map(s => s.shape).join(' ');
  const futureShape = segments.filter(s => s.future).map(s => s.shape).join(' ');

  return (
    <div className="w-full max-w-[168px] min-w-0 justify-self-end">
      <svg data-dashboard-scope={confirmationScope} viewBox={`0 0 ${SIZE} ${SIZE}`} role="img"
        aria-label={`Resumen del ciclo: días ${firstDay} a ${lastDay}. Hoy: día ${currentDay}.${selectedDay != null ? ` Día consultado: ${selectedDay}.` : ''}`}
        aria-describedby={descId} focusable="false"
        className="pointer-events-none block h-auto w-full select-none">
        <desc id={descId}>{description}</desc>
        <defs>
          <pattern id={spotId} patternUnits="userSpaceOnUse" width="5" height="5">
            <rect width="5" height="5" fill={getSymbolColorPalette('spot').main} />
            <circle cx="2.5" cy="2.5" r="1.15" fill="#FFFFFF" opacity=".95" />
          </pattern>
          {/* Dos reflejos compartidos. No se crean filtros ni degradados por día. */}
          <radialGradient id={sheenId} gradientUnits="userSpaceOnUse" cx={CENTER} cy={CENTER} r={OUTER}>
            <stop offset={INNER / OUTER} stopColor="#634B5A" stopOpacity=".15" />
            <stop offset={(INNER + 2.2) / OUTER} stopColor="#FFFFFF" stopOpacity=".43" />
            <stop offset={(RADIUS + 1) / OUTER} stopColor="#FFFFFF" stopOpacity=".04" />
            <stop offset={(OUTER - 1.7) / OUTER} stopColor="#FFFFFF" stopOpacity=".25" />
            <stop offset="1" stopColor="#634B5A" stopOpacity=".20" />
          </radialGradient>
          <radialGradient id={futureSheenId} gradientUnits="userSpaceOnUse" cx={CENTER} cy={CENTER} r={RADIUS + FUTURE_WIDTH / 2}>
            <stop offset={(RADIUS - FUTURE_WIDTH / 2) / (RADIUS + FUTURE_WIDTH / 2)} stopColor="#788597" stopOpacity=".26" />
            <stop offset=".83" stopColor="#FFFFFF" stopOpacity=".38" />
            <stop offset=".96" stopColor="#FFFFFF" stopOpacity=".08" />
            <stop offset="1" stopColor="#788597" stopOpacity=".23" />
          </radialGradient>
          <radialGradient id={glossId} gradientUnits="userSpaceOnUse" cx={CENTER} cy={CENTER} r={OUTER}>
            <stop offset=".70" stopColor="#fff" stopOpacity=".10" />
            <stop offset=".76" stopColor="#fff" stopOpacity=".7" />
            <stop offset=".88" stopColor="#fff" stopOpacity=".10" />
            <stop offset=".96" stopColor="#fff" stopOpacity=".55" />
            <stop offset="1" stopColor="#fff" stopOpacity=".12" />
          </radialGradient>
        </defs>
        {/* Base estrecha continua: rellena los encuentros redondeados y las juntas subpíxel. */}
        {hasFuture && <circle cx={CENTER} cy={CENTER} r={RADIUS} fill="none" stroke="#E6EBF0" strokeWidth={FUTURE_WIDTH} />}
        {!hasFuture && <circle cx={CENTER} cy={CENTER} r={RADIUS} fill="none" stroke="#D1D5DB" strokeWidth={WIDTH} />}
        {segments.map((s) => <path key={s.day} d={s.shape} fill={s.fill} />)}
        <path d={pastShape} fill={`url(#${sheenId})`} />
        {hasFuture && <path d={futureShape} fill={`url(#${futureSheenId})`} />}
        {confirmationScope && segments.filter(s => !s.future && s.isoDate).map(s => (
          <path key={`confirmation-${s.day}`} data-confirm-date={s.isoDate}
            className="segment-confirmation" d={s.shape} fill={`url(#${glossId})`} />
        ))}
        {/* Una única junta por límite; no se superponen los bordes de los sectores. */}
        {segments.map((s, i) => {
          const previous = segments[(i + DAYS - 1) % DAYS];
          return radialLine(Math.max(s.inner, previous.inner), Math.min(s.outer, previous.outer), s.a, {
            key: `separator-${s.day}`, stroke: s.future || previous.future ? '#9CA8B6' : '#705867',
            strokeOpacity: s.future || previous.future ? .65 : .40, strokeWidth: 1.05,
          });
        })}
        {/* Blanco fértil: contorno interior propio, por encima de las juntas y del brillo. */}
        {segments.filter(s => s.symbol === 'white').map(s => (
          <path key={`white-${s.day}`} d={wedge(s.a + .9, s.b - .9, s.inner + 1, s.outer - 1, true, true)}
            fill="none" stroke="#DF6687" strokeWidth="1.8" strokeLinejoin="round" />
        ))}
        {segments.filter(s => ['P', '1', '2', '3'].includes(s.peak)).map(s => {
          const [x, y] = point(RADIUS, s.mid);
          return <text key={`peak-${s.day}`} x={x} y={y + 3.7} textAnchor="middle" fontSize="11"
            fontWeight="700" fill="#6F233B" stroke="#FFFFFF" strokeWidth=".9" paintOrder="stroke">{s.peak === 'P' ? '×' : s.peak}</text>;
        })}
        {/* Separador fijo entre el primer y último día del intervalo. */}
{radialLine(INNER - 2, OUTER + 2, -90, {
  stroke: '#A67589',
  strokeWidth: 2.4,
  strokeLinecap: 'round',
})}
        {today && radialLine(OUTER + 2, OUTER + 6, today.mid, { stroke: '#D45870', strokeWidth: 2.4, strokeLinecap: 'round' })}
        {selected && <path d={`M${point(INNER - 2, selected.mid).join(' ')} L${point(INNER - 8, selected.mid - 4).join(' ')} L${point(INNER - 8, selected.mid + 4).join(' ')} Z`} fill="#863B56" />}
        <text x={CENTER} y={CENTER - 3} textAnchor="middle" fill="#704554" fontSize="20" fontWeight="600">{firstDay}–{lastDay}</text>
        <text x={CENTER} y={CENTER + 12} textAnchor="middle" fill="#8B6072" fontSize="9">días del ciclo</text>
      </svg>
    </div>
  );
}

export default DashboardCycleRing;
