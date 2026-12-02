import React, { useId } from 'react';
import { getSymbolAppearance, getSymbolColorPalette } from '@/config/fertilitySymbols';

const SIZE = 168;
const CENTER = SIZE / 2;
const DAYS = 28;
const RADIUS = 61;
const WIDTH = 18;
const INNER = RADIUS - WIDTH / 2;
const OUTER = RADIUS + WIDTH / 2;
const STEP = 360 / DAYS;

const point = (r, angle) => {
  const rad = angle * Math.PI / 180;
  return [CENTER + r * Math.cos(rad), CENTER + r * Math.sin(rad)];
};

const wedge = (a, b) =>
  `M${point(OUTER, a).join(' ')} A${OUTER} ${OUTER} 0 0 1 ${point(OUTER, b).join(' ')} ` +
  `L${point(INNER, b).join(' ')} A${INNER} ${INNER} 0 0 0 ${point(INNER, a).join(' ')} Z`;

function radialLine(r1, r2, angle, props) {
  const [x1, y1] = point(r1, angle);
  const [x2, y2] = point(r2, angle);
  return <line x1={x1} y1={y1} x2={x2} y2={y2} {...props} />;
}

// Decoración de la variante de referencia aprobada. Sin fondo rectangular propio.
export function DashboardHeaderRibbons() {
  return (
    <svg aria-hidden="true" focusable="false" viewBox="0 0 340 172"
      preserveAspectRatio="none" className="pointer-events-none absolute inset-0 -z-10 h-full w-full">
      <path d="M0 39 C73 67 106 75 180 38 S281 5 340 1 L340 24 C274 24 245 45 183 66 S64 83 0 58Z" fill="#EBA0B8" opacity=".15" />
      <path d="M0 82 C83 43 118 92 197 80 S286 23 340 12 L340 31 C276 54 266 94 197 100 S82 68 0 106Z" fill="#D45870" opacity=".075" />
      <path d="M0 91 C76 60 132 118 215 101 S299 68 340 45 L340 57 C298 86 264 115 214 115 S83 83 0 110Z" fill="#EBA0B8" opacity=".11" />
    </svg>
  );
}

/**
 * Presentación únicamente. days: [{ day: number, hasRecord: boolean,
 *   symbol: string | null, peakStatus: 'P' | '1' | '2' | '3' | null }].
 * El padre obtiene day/symbol/peakStatus de sus datos reales ya normalizados.
 * Nunca calcula fases ni selecciona/edita registros. No tiene callbacks ni gestos.
 * El intervalo permanece anclado a currentDay, aunque cambie selectedDay.
 */
function DashboardCycleRing({ currentDay, selectedDay, days = [] }) {
  const uid = useId().replace(/[^a-zA-Z0-9_-]/g, '');
  const spotId = `dashboard-ring-spot-${uid}`;
  const descId = `dashboard-ring-desc-${uid}`;
  const centerId = `dashboard-ring-center-${uid}`;
const futureId = `dashboard-ring-future-${uid}`;
  if (!Number.isInteger(currentDay) || currentDay < 1) return null;

  const firstDay = Math.max(1, currentDay - DAYS + 1);
  const byDay = new Map(days.map((day) => [day.day, day]));
  const segments = Array.from({ length: DAYS }, (_, i) => {
    const day = firstDay + i;
    const info = byDay.get(day);
    const future = day > currentDay;
    const hasRecord = !future && Boolean(info?.hasRecord);
    const symbol = hasRecord ? info?.symbol : null;
    const peak = future ? null : info?.peakStatus;
    const palette = getSymbolColorPalette(symbol);
    const fill = future
  ? `url(#${futureId})`
  : !hasRecord
    ? '#E7EBF0'
    : symbol === 'spot'
      ? `url(#${spotId})`
      : palette.main;
    const label = future ? 'Día futuro' : !hasRecord ? 'Sin registro' : getSymbolAppearance(symbol).label;
    const a = -90 + i * STEP;
    return { day, a, b: a + STEP, mid: a + STEP / 2, fill, future, symbol, peak, label };
  });
  const selected = segments.find((s) => !s.future && s.day === selectedDay);
  const today = segments.find((s) => s.day === currentDay);
  const description = segments.filter((s) => !s.future).map((s) =>
    `Día ${s.day}: ${s.label}${s.peak === 'P' ? ', pico' : ['1', '2', '3'].includes(s.peak) ? `, postpico +${s.peak}` : ''}`
  ).join('. ');

  return (
    <div className="w-full max-w-[168px] min-w-0 justify-self-end">
      <svg viewBox={`0 0 ${SIZE} ${SIZE}`} role="img"
        aria-label={`Resumen del ciclo: días ${firstDay} a ${currentDay}. Hoy: día ${currentDay}.${selectedDay != null ? ` Día consultado: ${selectedDay}.` : ''}`}
        aria-describedby={descId} focusable="false"
        className="pointer-events-none block h-auto w-full select-none">
        <desc id={descId}>{description}</desc>
        <defs>
          <pattern id={spotId} patternUnits="userSpaceOnUse" width="5" height="5">
            <rect width="5" height="5" fill={getSymbolColorPalette('spot').main} />
            <circle cx="2.5" cy="2.5" r="1.15" fill="#FFFFFF" opacity=".9" />
          </pattern>
          <linearGradient id={futureId} x1="0" y1="0" x2="1" y2="1">
  <stop offset="0%" stopColor="#FFFFFF" />
  <stop offset="100%" stopColor="#F2F5F8" />
</linearGradient>

<linearGradient id={centerId} x1="0" y1="0" x2="1" y2="1">
  <stop offset="0%" stopColor="#FFFFFF" stopOpacity=".96" />
  <stop offset="100%" stopColor="#FBEFF3" stopOpacity=".98" />
</linearGradient>
        </defs>
        <circle cx={CENTER} cy={CENTER} r={RADIUS} fill="none" stroke="#E9D8DF" strokeWidth={WIDTH + 1} />
        {segments.map((s) => (
  <path
    key={s.day}
    d={wedge(s.a, s.b)}
    fill={s.fill}
    stroke={
      s.symbol === 'white'
        ? getSymbolColorPalette('white').border
        : s.future
          ? '#D6DCE4'
          : 'none'
    }
    strokeWidth={
      s.symbol === 'white'
        ? 1.25
        : s.future
          ? 1
          : 0
    }
    strokeLinejoin="round"
  />
))}
        {segments.map((s) => (
          <g key={`separator-${s.day}`}>
            {radialLine(INNER, OUTER, s.a, { stroke: '#FFF8FA', strokeWidth: 1 })}
          </g>
        ))}
        {/* Los marcadores son orientativos a tamaño pequeño; DayDetail conserva el estado completo. */}
        {segments.filter((s) => ['P', '1', '2', '3'].includes(s.peak)).map((s) => {
          const [x, y] = point(RADIUS, s.mid);
          return <text key={`peak-${s.day}`} x={x} y={y + 3} textAnchor="middle" fontSize="9"
            fontWeight="700" fill="#7F1D1D" stroke="#FFFFFF" strokeWidth="1.4" paintOrder="stroke">{s.peak === 'P' ? '×' : s.peak}</text>;
        })}
        {today && radialLine(70, 75, today.mid, { stroke: '#D45870', strokeWidth: 2.4, strokeLinecap: 'round' })}
        {selected && <path d={`M${point(INNER - 3, selected.mid).join(' ')} L${point(INNER - 9, selected.mid - 3.1).join(' ')} L${point(INNER - 9, selected.mid + 3.1).join(' ')} Z`} fill="#863B56" />}
        <text x={CENTER} y="77" textAnchor="middle" fill="#704554" fontSize="20" fontWeight="600">{firstDay}–{currentDay}</text>
        <text x={CENTER} y="92" textAnchor="middle" fill="#9B7283" fontSize="9">días del ciclo</text>
      </svg>
    </div>
  );
}

export default DashboardCycleRing;
