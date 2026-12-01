import { useState, useEffect, useMemo } from 'react';
import { DndContext, closestCenter, KeyboardSensor, PointerSensor, useSensor, useSensors } from '@dnd-kit/core';
import { arrayMove, SortableContext, sortableKeyboardCoordinates, useSortable, verticalListSortingStrategy } from '@dnd-kit/sortable';
import { CSS } from '@dnd-kit/utilities';
import { GripVertical, RotateCcw } from 'lucide-react';
import { getCollectors } from '../../api/collectors.js';
import { getSequence, saveSequence, resetSequence } from '../../api/sequence.js';
import { applySequence } from '../../utils/sequence.js';
import { errorMessage, formatDate } from '../../utils/helpers.js';
import { SkeletonRows } from '../common/Loading.jsx';
import { toast, confirmDialog } from '../common/Toast.jsx';

const sameOrder = (a, b) => a.length === b.length && a.every((c, i) => c.id === b[i].id);

/**
 * Arrange the order of the Collect screen: drag the handle, or tap a position number and type a new one.
 * Owners / admins can also arrange a collector's order.
 */
export default function ArrangeSequence({ user, customers, onClose, onSaved }) {
  const manager = user.role !== 'COLLECTOR';
  const [collectors, setCollectors] = useState([]);
  const [targetId, setTargetId] = useState(user.id);
  const [saved, setSaved] = useState(null); // order as stored on the server
  const [order, setOrder] = useState([]);
  const [info, setInfo] = useState(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const own = targetId === user.id;

  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 4 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates })
  );

  useEffect(() => {
    if (!manager) return;
    getCollectors()
      .then((res) => setCollectors((res.data?.data || []).filter((c) => c.isActive)))
      .catch((err) => toast.error(errorMessage(err, 'Failed to load collectors')));
  }, [manager]);

  // the customers the chosen person collects from, in account-number order
  const list = useMemo(
    () => (own ? customers : customers.filter((c) => c.assignments?.some((a) => a.collectorId === targetId))),
    [customers, own, targetId]
  );

  useEffect(() => {
    let cancelled = false;
    setSaved(null);
    setError('');
    getSequence(targetId)
      .then((res) => {
        if (cancelled) return;
        const arranged = applySequence(list, res.data.data.customerIds);
        setInfo(res.data.data);
        setSaved(arranged);
        setOrder(arranged);
      })
      .catch((err) => !cancelled && setError(errorMessage(err, 'Failed to load the order')));
    return () => {
      cancelled = true;
    };
  }, [targetId, list]);

  const changed = saved !== null && !sameOrder(order, saved);

  const discardOk = async () =>
    !changed || (await confirmDialog({ title: 'Discard your changes?', message: 'The new order has not been saved.', confirmLabel: 'Discard' }));

  const move = (from, to) => setOrder((o) => arrayMove(o, from, Math.max(0, Math.min(o.length - 1, to))));

  const onDragEnd = ({ active, over }) => {
    if (!over || active.id === over.id) return;
    move(order.findIndex((c) => c.id === active.id), order.findIndex((c) => c.id === over.id));
  };

  const save = async () => {
    setBusy(true);
    try {
      const ids = order.map((c) => c.id);
      await saveSequence(ids, targetId);
      toast.success('Order saved');
      onSaved(targetId, ids);
      onClose();
    } catch (err) {
      toast.error(errorMessage(err, 'Failed to save the order'));
    } finally {
      setBusy(false);
    }
  };

  const reset = async () => {
    const ok = await confirmDialog({ title: 'Reset the order?', message: 'Customers will be listed by account number again.', confirmLabel: 'Reset' });
    if (!ok) return;
    setBusy(true);
    try {
      await resetSequence(targetId);
      setSaved(list);
      setOrder(list);
      setInfo(null);
      onSaved(targetId, []);
      toast.success('Order reset to account number');
    } catch (err) {
      toast.error(errorMessage(err, 'Failed to reset the order'));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-3">
      <div className="sticky top-14 z-20 bg-white rounded-xl p-4 border border-gray-200 shadow-sm space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h1 className="text-lg font-bold text-gray-900">Arrange order</h1>
          <div className="flex flex-wrap gap-2">
            <button type="button" className="btn-outline text-sm !py-1.5" onClick={reset} disabled={busy || saved === null}>
              <RotateCcw className="h-4 w-4" /> Reset
            </button>
            <button type="button" className="btn-secondary text-sm !py-1.5" onClick={async () => (await discardOk()) && onClose()} disabled={busy}>
              Cancel
            </button>
            <button type="button" className="btn-primary text-sm !py-1.5" onClick={save} disabled={busy || !changed}>
              {busy ? 'Saving…' : 'Save'}
            </button>
          </div>
        </div>
        {manager && (
          <label className="block">
            <span className="block text-xs font-semibold text-gray-500 uppercase mb-1">Order of</span>
            <select
              className="input-field text-sm"
              value={targetId}
              onChange={async (e) => {
                const next = e.target.value;
                if (await discardOk()) setTargetId(next);
              }}
            >
              <option value={user.id}>Myself</option>
              {collectors.map((c) => (
                <option key={c.id} value={c.id}>{c.name}</option>
              ))}
            </select>
          </label>
        )}
        <p className="text-xs text-gray-500">
          Drag ≡ to move a customer, or tap the number and type a new position.
          {info?.updatedAt ? ` Last saved by ${info.updatedByName} on ${formatDate(info.updatedAt)}.` : ''}
        </p>
      </div>

      <div className="bg-white rounded-xl border border-gray-200 shadow-sm overflow-hidden">
        {error ? (
          <p className="text-center py-10 text-sm text-red-600">{error}</p>
        ) : saved === null ? (
          <div className="p-4">
            <SkeletonRows rows={7} />
          </div>
        ) : order.length === 0 ? (
          <p className="text-center py-10 text-sm text-gray-400">No customers are assigned.</p>
        ) : (
          <DndContext sensors={sensors} collisionDetection={closestCenter} onDragEnd={onDragEnd}>
            <SortableContext items={order.map((c) => c.id)} strategy={verticalListSortingStrategy}>
              <ul className="divide-y divide-gray-100">
                {order.map((c, i) => (
                  <Row key={c.id} customer={c} position={i + 1} total={order.length} onMove={(to) => move(i, to - 1)} />
                ))}
              </ul>
            </SortableContext>
          </DndContext>
        )}
      </div>
    </div>
  );
}

function Row({ customer, position, total, onMove }) {
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({ id: customer.id });
  const [typed, setTyped] = useState(null); // null = not editing the position

  const apply = () => {
    const n = Number.parseInt(typed, 10);
    setTyped(null);
    if (Number.isFinite(n) && n !== position) onMove(n);
  };

  return (
    <li
      ref={setNodeRef}
      style={{ transform: CSS.Translate.toString(transform), transition }}
      className={`flex items-center gap-2 px-2 py-2 bg-white ${isDragging ? 'relative z-10 shadow-lg' : ''}`}
    >
      <button
        type="button"
        className="p-2 text-gray-400 cursor-grab active:cursor-grabbing touch-none"
        aria-label={`Drag ${customer.name}`}
        {...attributes}
        {...listeners}
      >
        <GripVertical className="h-5 w-5" />
      </button>
      {typed === null ? (
        <button
          type="button"
          className="w-14 flex-shrink-0 rounded-lg border border-gray-200 py-1 text-sm font-bold text-primary-600 tabular-nums"
          onClick={() => setTyped(String(position))}
          aria-label={`Position ${position}, change`}
        >
          {position}
        </button>
      ) : (
        <input
          type="number"
          inputMode="numeric"
          min="1"
          max={total}
          autoFocus
          value={typed}
          onFocus={(e) => e.target.select()}
          onChange={(e) => setTyped(e.target.value)}
          onBlur={apply}
          onKeyDown={(e) => {
            if (e.key === 'Enter') apply();
            if (e.key === 'Escape') setTyped(null);
          }}
          className="input-field !w-14 flex-shrink-0 !py-1 !px-1 text-center font-bold"
          aria-label="New position"
        />
      )}
      <span className="flex-1 min-w-0 truncate font-semibold text-gray-900">{customer.name}</span>
      <span className="font-mono text-xs text-gray-500">#{customer.accountNo}</span>
    </li>
  );
}
