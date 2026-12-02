import { useCallback, useEffect, useMemo, useRef } from 'react';
import { bleConfirmationKey, bleDashboardConfirmation } from '@/lib/dashboardConfirmation';

// Presentation queue only. It never writes records or changes the selected date.
export function createDashboardConfirmationPlayer(scope, doc = document, win = window) {
  const queue = [];
  const active = new Map();
  let frame = null, disposed = false;
  const scoped = () => [...doc.querySelectorAll('[data-dashboard-scope]')]
    .filter(node => node.dataset.dashboardScope === scope);
  const visible = node => node.getClientRects().length > 0;
  const blocked = () => [...doc.querySelectorAll('[role="dialog"], [role="alertdialog"], [role="menu"], [role="listbox"]')]
    .some(node => node.dataset.dashboardSurface !== 'full' && visible(node)) ||
    [...doc.querySelectorAll('[aria-label="Temperaturas Bluetooth pendientes"]')]
      .some(node => visible(node) && node.querySelector('[aria-expanded="true"]'));
  const stop = node => {
    const item = active.get(node);
    if (!item) return;
    win.clearTimeout(item.timer);
    node.classList.remove(item.name);
    active.delete(node);
  };
  const replay = (node, name, duration) => {
    stop(node);
    node.classList.remove(name);
    void node.getBoundingClientRect();
    node.classList.add(name);
    const dateNode = node.closest('[data-confirm-date]');
    active.set(node, { name, dateNode, date: dateNode?.dataset.confirmDate,
      timer: win.setTimeout(() => stop(node), duration) });
  };
  const drain = () => {
    frame = null;
    // React can reuse a control or SVG path for another day; stop its old pulse.
    for (const [node, item] of active) {
      if (!node.isConnected || item.dateNode?.dataset.confirmDate !== item.date) stop(node);
    }
    if (disposed || !queue.length || blocked() || doc.visibilityState === 'hidden') return;
    const roots = scoped();
    if (!roots.length) return;
    const full = roots.find(node => node.dataset.dashboardSurface === 'full' && visible(node));
    const surface = full || roots.find(node => node.dataset.dashboardSurface === 'compact' && visible(node));
    // One operation, one wave; consecutive operations restart only their own effects.
    for (const changes of queue.splice(0)) {
      for (const root of roots) {
        if (root.dataset.confirmWaves !== undefined) replay(root, 'confirm-waves', 1800);
      }
      for (const change of changes) {
        if (surface?.dataset.confirmDate === change.isoDate) {
          for (const node of surface.querySelectorAll('[data-confirm-field]')) {
            if (change.fields.includes(node.dataset.confirmField) && visible(node)) {
              node.classList.add('confirmable');
              replay(node, 'confirm-field', 1700);
            }
          }
        }
        if (change.fields.includes('symbol')) {
          for (const root of roots) {
            for (const node of root.querySelectorAll('.segment-confirmation')) {
              if (node.dataset.confirmDate === change.isoDate) replay(node, 'confirm-segment', 2200);
            }
          }
        }
      }
    }
  };
  const schedule = () => { if (!disposed && frame === null) frame = win.requestAnimationFrame(drain); };
  const observer = new win.MutationObserver(schedule);
  observer.observe(doc.body, { childList: true, subtree: true, attributes: true,
    attributeFilter: ['data-state', 'data-confirm-date', 'class', 'hidden', 'style'] });
  doc.addEventListener('visibilitychange', schedule);
  return {
    enqueue(changes) { if (!disposed && changes.some(change => change.fields.length)) { queue.push(changes); schedule(); } },
    dispose() {
      disposed = true; queue.length = 0;
      observer.disconnect(); doc.removeEventListener('visibilitychange', schedule);
      if (frame !== null) win.cancelAnimationFrame(frame);
      for (const node of active.keys()) stop(node);
    },
  };
}

export default function useDashboardConfirmation({ userId, cycleId, readings = [] }) {
  const scope = JSON.stringify([userId, cycleId]);
  const owner = useMemo(() => ({ scope }), [scope]);
  const player = useRef(null);
  const seen = useRef(null);
  const latestReadings = useRef(readings);
  latestReadings.current = readings;
  useEffect(() => {
    const instance = createDashboardConfirmationPlayer(scope);
    player.current = { owner, instance };
    // Seed on mount/scope change, including combined verification: old receipts
    // are not new saves. Pending readings can still confirm later.
    seen.current = new Set(latestReadings.current.filter(row => row.importStatus === 'incorporated').map(bleConfirmationKey));
    return () => { instance.dispose(); player.current = null; };
  }, [owner, scope]);
  const confirm = useCallback(changes => {
    if (player.current?.owner === owner) player.current.instance.enqueue(changes);
  }, [owner]);
  useEffect(() => {
    for (const row of readings) {
      if (row.importStatus !== 'incorporated') continue;
      const key = bleConfirmationKey(row);
      if (seen.current?.has(key)) continue;
      seen.current?.add(key);
      const change = bleDashboardConfirmation(row, userId, cycleId);
      if (change) confirm([change]);
    }
  }, [readings, userId, cycleId, confirm]);
  return confirm;
}
