import { useState } from 'react';
import { api } from '../api';
import { Btn, Card, Empty, Err, fmt, useLoad } from '../ui';
import { Link } from 'react-router-dom';
export default function Notifications() {
  const { data, loading, error, reload } = useLoad(() => api('/notifications'));
  const [actionError, setActionError] = useState('');
  const rows = data?.items || data || [];
  const read = async (id) => {
    setActionError('');
    try {
      await api(`/notifications/${id}/read`, { method: 'POST' });
      reload();
    } catch (e) {
      setActionError(e.message);
    }
  };
  return (
    <div className="mx-auto max-w-4xl space-y-6">
      <div>
        <p className="text-xs font-bold uppercase tracking-[0.16em] text-blue-700">Case updates</p>
        <h1 className="mt-1 text-2xl font-bold tracking-tight text-slate-900">Notifications</h1>
        <p className="mt-1 text-sm text-slate-600">Status changes and escalations for grievances assigned to you or your company.</p>
      </div>
      <Err e={error} />
      <Err e={actionError} />
      <Card>{loading ? <Empty>Loading…</Empty> : !rows.length ? <Empty>You're all caught up.</Empty> : (
        <ul className="divide-y divide-slate-100">{rows.map((n) => (
          <li key={n.id} className={`flex gap-4 py-4 ${n.is_read ? 'opacity-60' : ''}`}>
            <span className={`mt-1 h-2.5 w-2.5 shrink-0 rounded-full ${n.is_read ? 'bg-slate-300' : 'bg-blue-600'}`} />
            <div className="min-w-0 flex-1 text-sm">
              <div className="flex flex-wrap items-center gap-2"><p className="font-semibold text-slate-900">{n.subject}</p><span className="rounded-full bg-slate-100 px-2 py-0.5 text-[11px] font-medium text-slate-600">{n.channel === 'email' ? 'Email outbox' : 'In-app'}</span></div>
              <p className="mt-1 text-slate-600">{n.body}</p>
              <p className="mt-2 text-xs text-slate-500">{fmt(n.created_at)}{n.grievance_id && <> · <Link className="font-medium text-blue-700 hover:underline" to={`/grievances/${n.grievance_id}`}>View grievance →</Link></>}</p>
            </div>
            {!n.is_read && <Btn variant="ghost" className="self-start px-3 py-2 text-xs" onClick={() => read(n.id)}>Mark read</Btn>}
          </li>))}</ul>)}</Card>
    </div>
  );
}
