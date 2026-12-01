import { useState } from 'react';
import { Link } from 'react-router-dom';
import { api, download } from '../api';
import { useAuth } from '../App';
import { Badge, Btn, Card, CATEGORIES, Empty, Err, fmt, useLoad } from '../ui';
const STATUSES = ['', 'Submitted', 'Acknowledged', 'Under review', 'Awaiting contractor', 'Resolved', 'Closed', 'Reopened', 'Breached'];
export default function List() {
  const { user } = useAuth();
  const staff = user.role !== 'contractor';
  const [status, setStatus] = useState(''); const [q, setQ] = useState('');
  const { data, loading, error } = useLoad(() => api('/grievances' + (status ? `?status=${encodeURIComponent(status)}` : '')), [status]);
  const rows = (data?.items || data || []).filter((g) => !q || (g.subject + g.grievance_no).toLowerCase().includes(q.toLowerCase()));
  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="text-xs font-bold uppercase tracking-[0.16em] text-blue-700">{user.role === 'contractor' ? 'Contractor workspace' : 'Case management'}</p>
          <h1 className="mt-1 text-2xl font-bold tracking-tight text-slate-900">{user.role === 'contractor' ? 'My grievances' : 'Grievance register'}</h1>
          <p className="mt-1 text-sm text-slate-600">Follow each case, its current owner, status, and working-day deadline.</p>
        </div>
        {user.role === 'contractor' && <Link to="/new"><Btn>＋ Raise grievance</Btn></Link>}
      </div>
      <Err e={error} />

      <Card>
        <div className="flex flex-col gap-3 sm:flex-row">
          <label className="relative min-w-0 flex-1">
            <span className="sr-only">Search grievances</span>
            <input aria-label="Search grievances" placeholder="Search by grievance number or subject…" className="w-full rounded-xl border border-slate-200 bg-slate-50 px-4 py-2.5 text-sm placeholder:text-slate-400 focus:border-blue-500 focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-500/20" value={q} onChange={(e) => setQ(e.target.value)} />
          </label>
          <div className="flex flex-wrap gap-2">
            <select aria-label="Filter by status" className="min-h-11 rounded-xl border border-slate-200 bg-white px-3 text-sm text-slate-700 focus:outline-none focus:ring-2 focus:ring-blue-500/30" value={status} onChange={(e) => setStatus(e.target.value)}>
              {STATUSES.map((s) => <option key={s} value={s}>{s || 'All statuses'}</option>)}
            </select>
            <Btn variant="ghost" onClick={() => download('/grievances/export', 'grievance-register.xlsx')}>Export register</Btn>
          </div>
        </div>
        <p className="mt-3 text-xs text-slate-500">Missed deadlines are escalated automatically to the next officer level.</p>
      </Card>

      <Card>
        {loading ? <Empty>Loading…</Empty> : !rows.length ? <Empty>No grievances found.</Empty> : (
          <div className="overflow-x-auto"><table className="w-full text-sm">
            <thead><tr className="border-b border-slate-200 text-left text-[11px] font-semibold uppercase tracking-wide text-slate-500">
              {['Grievance', ...(staff ? ['Company'] : []), 'Category', 'Status', 'Level', ...(staff ? ['Assigned officer'] : []), 'Current deadline'].map((h) => <th key={h} className="py-3 pr-4">{h}</th>)}
            </tr></thead>
            <tbody>{rows.map((g) => {
              const late = g.current_deadline && new Date(g.current_deadline) < new Date() && !['Resolved', 'Closed'].includes(g.status);
              return (
                <tr key={g.id} className="border-b border-slate-100 last:border-0 transition-colors hover:bg-slate-50/80">
                  <td className="py-4 pr-4">
                    <Link className="font-semibold text-blue-800 hover:text-blue-600 hover:underline" to={`/grievances/${g.id}`}>{g.grievance_no}</Link>
                    <p className="mt-1 max-w-xs truncate text-slate-700">{g.subject}</p>
                  </td>
                  {staff && <td className="pr-4 text-slate-600">{g.company_name || '—'}</td>}
                  <td className="pr-4 text-slate-600">{CATEGORIES[g.category]}</td>
                  <td className="pr-4"><Badge s={g.status} /></td>
                  <td className="pr-4"><span className="rounded-lg bg-slate-100 px-2 py-1 text-xs font-semibold text-slate-700">L{g.current_level}</span></td>
                  {staff && <td className="pr-4 text-slate-600">{g.current_officer_name || 'Unassigned'}</td>}
                  <td className={`pr-4 ${late ? 'text-red-700' : 'text-slate-600'}`}>
                    <span className="whitespace-nowrap">{fmt(g.current_deadline)}</span>
                    {late && <span className="ml-2 inline-flex rounded-full bg-red-50 px-2 py-0.5 text-[11px] font-semibold text-red-700">Overdue</span>}
                  </td>
                </tr>);
            })}</tbody>
          </table></div>)}
      </Card>
    </div>
  );
}
