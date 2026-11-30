import { api } from '../api';
import { Card, CATEGORIES, Empty, Err, useLoad } from '../ui';
const Bars = ({ rows }) => {
  const max = Math.max(1, ...rows.map((r) => r.count));
  return <div className="space-y-2">{rows.map((r) => (
    <div key={r.label} className="text-sm"><div className="flex justify-between"><span>{r.label}</span><span className="font-medium">{r.count}</span></div>
      <div className="h-2 bg-slate-100 rounded"><div className="h-2 bg-blue-500 rounded" style={{ width: `${(r.count / max) * 100}%` }} /></div></div>))}</div>;
};
export default function Dashboard() {
  const { data: d, loading, error } = useLoad(() => api('/dashboard'));
  if (loading) return <Empty>Loading…</Empty>;
  if (error) return <Err e={error} />;
  const byLevel = (d.open_by_level || []).map((r) => ({ label: `Level ${r.level}`, count: +r.count }));
  const byCat = (d.open_by_category || []).map((r) => ({ label: CATEGORIES[r.category] || r.category, count: +r.count }));
  const ageing = (d.ageing || []).map((r) => ({ label: r.bucket + ' working days', count: +r.count }));
  return (
    <div className="space-y-6">
      <div>
        <p className="text-xs font-bold uppercase tracking-[0.16em] text-blue-700">Operations overview</p>
        <h1 className="mt-1 text-2xl font-bold tracking-tight text-slate-900">Dashboard</h1>
        <p className="mt-1 text-sm text-slate-600">Monitor workload, service deadlines, and resolution performance.</p>
      </div>
      <div className="grid sm:grid-cols-3 gap-4">
        <Card><p className="text-xs font-semibold uppercase tracking-wide text-slate-500">Open grievances</p><p className="mt-2 text-3xl font-bold tracking-tight text-slate-900">{byLevel.reduce((a, b) => a + b.count, 0)}</p><p className="mt-1 text-xs text-slate-500">Currently in progress</p></Card>
        <Card><p className="text-xs font-semibold uppercase tracking-wide text-slate-500">Average resolution</p><p className="mt-2 text-3xl font-bold tracking-tight text-slate-900">{d.avg_resolution_days != null ? (+d.avg_resolution_days).toFixed(1) : '—'} <span className="text-sm font-medium text-slate-500">working days</span></p><p className="mt-1 text-xs text-slate-500">Across resolved grievances</p></Card>
        <Card><p className="text-xs font-semibold uppercase tracking-wide text-slate-500">Breached</p><p className="mt-2 text-3xl font-bold tracking-tight text-red-700">{d.breached_count ?? '—'}</p><p className="mt-1 text-xs text-slate-500">Cases past their final SLA</p></Card>
      </div>
      <div className="grid md:grid-cols-3 gap-4">
        <Card title="Open by level">{byLevel.length ? <Bars rows={byLevel} /> : <Empty>No data</Empty>}</Card>
        <Card title="Open by category">{byCat.length ? <Bars rows={byCat} /> : <Empty>No data</Empty>}</Card>
        <Card title="Ageing">{ageing.length ? <Bars rows={ageing} /> : <Empty>No data</Empty>}</Card>
      </div>
      <Card title="Breach rate per officer">
        {!(d.breach_rate || []).length ? <Empty>No data</Empty> : (
          <table className="w-full text-sm"><thead><tr className="text-left text-slate-500 border-b border-slate-200"><th className="py-2">Officer</th><th>Level</th><th>Total</th><th>Breached</th><th>Rate</th></tr></thead>
            <tbody>{d.breach_rate.map((r) => <tr key={r.officer_id || r.officer} className="border-b border-slate-100"><td className="py-2">{r.officer}</td><td>L{r.level}</td><td>{r.total}</td><td>{r.breached}</td><td>{(r.rate * (r.rate <= 1 ? 100 : 1)).toFixed(0)}%</td></tr>)}</tbody></table>)}
      </Card>
    </div>
  );
}
