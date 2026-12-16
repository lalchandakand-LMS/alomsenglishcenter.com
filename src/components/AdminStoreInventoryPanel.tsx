import { useState } from 'react';
import type { Course } from '../types/lms';
import { apiClient } from '../lib/apiClient';

type InventoryApi = Pick<typeof apiClient, 'getStoreInventoryHistory' | 'updateStoreInventory'>;
type InventoryHistory = Awaited<ReturnType<typeof apiClient.getStoreInventoryHistory>>;

interface Props {
  courses: Course[];
  adminApi: InventoryApi;
  onNotify: (message: string) => void;
  onReload: () => Promise<unknown>;
}

export function AdminStoreInventoryPanel({ courses, adminApi, onNotify, onReload }: Props) {
  const [expandedId, setExpandedId] = useState<string | null>(null);
  const [historyById, setHistoryById] = useState<Record<string, InventoryHistory>>({});
  const [loadingId, setLoadingId] = useState<string | null>(null);
  const [savingId, setSavingId] = useState<string | null>(null);
  const [action, setAction] = useState<'stock_in' | 'stock_out' | 'set'>('stock_in');
  const [quantity, setQuantity] = useState('1');
  const [note, setNote] = useState('');

  const openHistory = async (courseId: string) => {
    if (expandedId === courseId) {
      setExpandedId(null);
      return;
    }
    setExpandedId(courseId);
    if (historyById[courseId]) return;
    setLoadingId(courseId);
    try {
      const result = await adminApi.getStoreInventoryHistory(courseId);
      setHistoryById((current) => ({ ...current, [courseId]: result }));
    } catch (error) {
      onNotify(error instanceof Error ? error.message : 'Unable to load stock history.');
    } finally {
      setLoadingId(null);
    }
  };

  const saveMovement = async (courseId: string) => {
    const amount = Number(quantity);
    if (!Number.isInteger(amount) || amount < 0 || (action !== 'set' && amount < 1)) {
      onNotify(action === 'set' ? 'Enter a whole stock quantity (zero is allowed).' : 'Enter a whole quantity greater than zero.');
      return;
    }
    setSavingId(courseId);
    try {
      await adminApi.updateStoreInventory(courseId, { action, quantity: amount, note: note.trim() || undefined });
      const updated = await adminApi.getStoreInventoryHistory(courseId);
      setHistoryById((current) => ({ ...current, [courseId]: updated }));
      setQuantity('1');
      setNote('');
      onNotify('Inventory updated successfully.');
      await onReload();
    } catch (error) {
      onNotify(error instanceof Error ? error.message : 'Unable to update inventory.');
    } finally {
      setSavingId(null);
    }
  };

  if (courses.length === 0) return null;

  return (
    <section className="space-y-3 rounded-2xl border border-slate-500/20 p-4 sm:p-5" data-testid="admin-store-inventory">
      <div>
        <h3 className="text-sm font-extrabold">Stock Control & Movement History</h3>
        <p className="mt-1 text-[11px] text-slate-400">Record stock received, sold/damaged stock, or set a verified physical count. Every change is recorded.</p>
      </div>
      <div className="space-y-2">
        {courses.map((course) => {
          const history = historyById[course.id];
          const isExpanded = expandedId === course.id;
          return (
            <article key={course.id} className="rounded-xl border border-slate-500/15 p-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="min-w-0">
                  <p className="truncate text-xs font-bold">{course.title}</p>
                  <p className="mt-1 text-[11px] text-slate-400">Current stock: <strong className="text-orange-400">{course.stockQuantity ?? 'Not initialized'}</strong> · Alert at {course.lowStockThreshold ?? 5}</p>
                </div>
                <button type="button" onClick={() => void openHistory(course.id)} className="rounded-lg border border-slate-500/20 px-3 py-2 text-[11px] font-bold hover:bg-slate-500/10">
                  {isExpanded ? 'Hide history' : 'Manage stock & history'}
                </button>
              </div>
              {isExpanded && (
                <div className="mt-3 space-y-3 border-t border-slate-500/15 pt-3">
                  <div className="grid grid-cols-1 gap-2 sm:grid-cols-4">
                    <select value={action} onChange={(event) => setAction(event.target.value as typeof action)} className="h-9 rounded-lg border border-slate-500/20 bg-transparent px-2 text-xs">
                      <option value="stock_in">Stock In (+)</option>
                      <option value="stock_out">Stock Out (−)</option>
                      <option value="set">Set exact quantity</option>
                    </select>
                    <input aria-label="Stock quantity" type="number" min={action === 'set' ? 0 : 1} step={1} value={quantity} onChange={(event) => setQuantity(event.target.value)} className="h-9 rounded-lg border border-slate-500/20 bg-transparent px-3 text-xs" placeholder="Quantity" />
                    <input aria-label="Stock movement note" value={note} onChange={(event) => setNote(event.target.value)} maxLength={240} className="h-9 rounded-lg border border-slate-500/20 bg-transparent px-3 text-xs" placeholder="Note / reference (optional)" />
                    <button type="button" disabled={savingId === course.id} onClick={() => void saveMovement(course.id)} className="h-9 rounded-lg bg-orange-600 px-3 text-xs font-extrabold text-white disabled:opacity-50">{savingId === course.id ? 'Saving…' : 'Save stock movement'}</button>
                  </div>
                  {loadingId === course.id ? <p className="text-xs text-slate-400">Loading movement history…</p> : history ? (
                    <div className="overflow-x-auto">
                      <table className="w-full min-w-[560px] text-left text-[11px]">
                        <thead><tr className="border-b border-slate-500/15 text-slate-400"><th className="py-2 pr-3">Date</th><th className="py-2 pr-3">Action</th><th className="py-2 pr-3">Change</th><th className="py-2 pr-3">Before → After</th><th className="py-2 pr-3">Note / Actor</th></tr></thead>
                        <tbody>{history.movements.map((movement) => (
                          <tr key={movement.id} className="border-b border-slate-500/10 last:border-0">
                            <td className="py-2 pr-3 whitespace-nowrap">{movement.createdAt ? new Date(movement.createdAt).toLocaleString() : '—'}</td>
                            <td className="py-2 pr-3">{movement.action.replace('_', ' ')}</td>
                            <td className="py-2 pr-3 tabular-nums">{movement.quantity}</td>
                            <td className="py-2 pr-3 tabular-nums">{movement.before} → {movement.after}</td>
                            <td className="py-2 pr-3">{movement.note || movement.actorEmail || '—'}</td>
                          </tr>
                        ))}</tbody>
                      </table>
                      {history.movements.length === 0 && <p className="py-3 text-xs text-slate-400">No stock movements recorded yet.</p>}
                    </div>
                  ) : null}
                </div>
              )}
            </article>
          );
        })}
      </div>
    </section>
  );
}
