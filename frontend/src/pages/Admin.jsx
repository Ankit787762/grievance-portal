import { useState } from 'react';
import { api } from '../api';
import { Btn, Card, CATEGORIES, Empty, Err, Field, fmt, fmtDate, inputCls, useLoad } from '../ui';

function TestClock() {
  const { data, reload, error } = useLoad(() => api('/test-clock'));
  const [err, setErr] = useState('');
  const [custom, setCustom] = useState('');
  const call = async (body) => { setErr(''); try { await api('/test-clock', { method: 'POST', body }); reload(); } catch (e) { setErr(e.message); } };
  return (
    <Card title="Test clock (dev mode)">
      <Err e={err || error} />
      <p className="text-sm text-slate-600 mb-3">Server time: <b>{fmt(data?.now)}</b> {data?.offset_ms ? `(offset ${Math.round(data.offset_ms / 3600000)}h)` : ''}</p>
      <div className="flex flex-wrap gap-2 mb-4">
        {[['+1 day', 1], ['+3 days', 3], ['+1 week', 7]].map(([l, d]) => <Btn key={l} variant="ghost" onClick={() => call({ advance_ms: d * 86400000 })}>{l}</Btn>)}
        <Btn variant="ghost" onClick={() => call({ offset_ms: 0 })}>Reset to real time</Btn>
      </div>
      <div className="flex gap-2 items-end">
        <Field label="Set exact time (IST)"><input type="datetime-local" className={inputCls} value={custom} onChange={(e) => setCustom(e.target.value)} /></Field>
        <Btn disabled={!custom} onClick={() => call({ set_to: new Date(custom + '+05:30').toISOString() })}>Set</Btn>
      </div>
    </Card>);
}

function Holidays() {
  const { data, reload } = useLoad(() => api('/holidays'));
  const [f, setF] = useState({ holiday_date: '', name: '' }); const [err, setErr] = useState('');
  const add = async (e) => { e.preventDefault(); setErr(''); try { await api('/holidays', { method: 'POST', body: f }); setF({ holiday_date: '', name: '' }); reload(); } catch (x) { setErr(x.message); } };
  const del = async (id) => { await api(`/holidays/${id}`, { method: 'DELETE' }).catch((x) => setErr(x.message)); reload(); };
  return (
    <Card title="Holidays">
      <Err e={err} />
      <form onSubmit={add} className="flex flex-wrap gap-2 items-end mb-4">
        <Field label="Date"><input required type="date" className={inputCls} value={f.holiday_date} onChange={(e) => setF({ ...f, holiday_date: e.target.value })} /></Field>
        <Field label="Name"><input required className={inputCls} value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} /></Field>
        <Btn>Add</Btn>
      </form>
      {!(data || []).length ? <Empty>No holidays.</Empty> : <ul className="divide-y divide-slate-100 text-sm">{data.map((h) => (
        <li key={h.id} className="py-2 flex justify-between"><span>{fmtDate(h.holiday_date)} — {h.name}</span><button onClick={() => del(h.id)} className="text-red-600 hover:underline">Remove</button></li>))}</ul>}
    </Card>);
}

function Routing() {
  const { data: pk } = useLoad(() => api('/packages'));
  const { data: officers } = useLoad(() => api('/users?role=officer'));
  const [pkg, setPkg] = useState(''); const [cat, setCat] = useState('payment_delay'); const [err, setErr] = useState('');
  const { data: rules, reload } = useLoad(() => (pkg ? api(`/routing?package_id=${pkg}&category=${cat}`) : Promise.resolve([])), [pkg, cat]);
  const cur = (lvl) => (rules || []).find((r) => r.level === lvl)?.officer_id || '';
  const save = async (level, officer_id) => { setErr(''); try { await api('/routing', { method: 'PUT', body: { package_id: pkg, category: cat, level, officer_id } }); reload(); } catch (e) { setErr(e.message); } };
  return (
    <Card title="Routing table">
      <p className="text-sm text-slate-600 mb-3">Changes apply to new grievances only. Existing grievances keep their officers.</p>
      <Err e={err} />
      <div className="grid sm:grid-cols-2 gap-3 mb-4">
        <Field label="Package"><select className={inputCls} value={pkg} onChange={(e) => setPkg(e.target.value)}><option value="">Select…</option>{(pk || []).map((p) => <option key={p.id} value={p.id}>{p.code} — {p.name}</option>)}</select></Field>
        <Field label="Category"><select className={inputCls} value={cat} onChange={(e) => setCat(e.target.value)}>{Object.entries(CATEGORIES).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select></Field>
      </div>
      {pkg && <div className="grid sm:grid-cols-3 gap-3">{[1, 2, 3].map((l) => (
        <Field key={l} label={`Level ${l} officer`}><select className={inputCls} value={cur(l)} onChange={(e) => save(l, e.target.value)}>
          <option value="">Unassigned</option>{(officers || []).filter((o) => o.level === l).map((o) => <option key={o.id} value={o.id}>{o.name}</option>)}</select></Field>))}</div>}
    </Card>);
}

function Audit() {
  const { data, loading } = useLoad(() => api('/audit?limit=100'));
  const rows = data?.items || data || [];
  return (
    <Card title="Audit trail (latest 100)">{loading ? <Empty>Loading…</Empty> : !rows.length ? <Empty>No entries.</Empty> : (
      <div className="overflow-x-auto"><table className="w-full text-sm"><thead><tr className="text-left text-slate-500 border-b border-slate-200">{['When', 'Who', 'Entity', 'Field', 'Old', 'New'].map((h) => <th key={h} className="py-2 pr-3">{h}</th>)}</tr></thead>
        <tbody>{rows.map((a) => <tr key={a.id} className="border-b border-slate-100 align-top"><td className="py-2 pr-3 whitespace-nowrap">{fmt(a.created_at)}</td><td className="pr-3">{a.actor_name || 'System'}</td><td className="pr-3">{a.entity_type}</td><td className="pr-3">{a.field || a.action}</td><td className="pr-3 text-slate-500">{JSON.stringify(a.old_value) ?? '—'}</td><td className="pr-3">{JSON.stringify(a.new_value) ?? '—'}</td></tr>)}</tbody></table></div>)}</Card>);
}

function Users() {
  const { data, reload } = useLoad(() => api('/users'));
  const { data: companies } = useLoad(() => api('/companies'));
  const empty = { name: '', email: '', password: '', role: 'officer', level: 1, company_id: '' };
  const [f, setF] = useState(empty); const [err, setErr] = useState('');
  const set = (k) => (e) => setF({ ...f, [k]: e.target.value });
  const add = async (e) => {
    e.preventDefault(); setErr('');
    try { await api('/users', { method: 'POST', body: { ...f, level: f.role === 'officer' ? +f.level : null, company_id: f.role === 'contractor' ? f.company_id : null } }); setF(empty); reload(); }
    catch (x) { setErr(x.message); }
  };
  const toggle = async (u) => { try { await api(`/users/${u.id}`, { method: 'PATCH', body: { is_active: !u.is_active } }); reload(); } catch (x) { setErr(x.message); } };
  return (
    <Card title="Users">
      <Err e={err} />
      <form onSubmit={add} className="grid sm:grid-cols-3 gap-3 mb-5">
        <Field label="Name"><input required className={inputCls} value={f.name} onChange={set('name')} /></Field>
        <Field label="Email"><input required type="email" className={inputCls} value={f.email} onChange={set('email')} /></Field>
        <Field label="Password"><input required type="password" minLength={8} className={inputCls} value={f.password} onChange={set('password')} /></Field>
        <Field label="Role"><select className={inputCls} value={f.role} onChange={set('role')}><option value="officer">Officer</option><option value="contractor">Contractor</option><option value="admin">Admin</option></select></Field>
        {f.role === 'officer' && <Field label="Level"><select className={inputCls} value={f.level} onChange={set('level')}>{[1, 2, 3].map((l) => <option key={l}>{l}</option>)}</select></Field>}
        {f.role === 'contractor' && <Field label="Company"><select required className={inputCls} value={f.company_id} onChange={set('company_id')}><option value="">Select…</option>{(companies || []).map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}</select></Field>}
        <div className="flex items-end"><Btn>Add user</Btn></div>
      </form>
      <table className="w-full text-sm"><thead><tr className="text-left text-slate-500 border-b border-slate-200"><th className="py-2">Name</th><th>Email</th><th>Role</th><th>Status</th><th /></tr></thead>
        <tbody>{(data || []).map((u) => <tr key={u.id} className="border-b border-slate-100"><td className="py-2">{u.name}</td><td>{u.email}</td><td className="capitalize">{u.role}{u.level ? ` L${u.level}` : ''}{u.company_name ? ` · ${u.company_name}` : ''}</td><td>{u.is_active ? 'Active' : 'Disabled'}</td><td><button onClick={() => toggle(u)} className="text-blue-600 hover:underline">{u.is_active ? 'Disable' : 'Enable'}</button></td></tr>)}</tbody></table>
    </Card>);
}

function Packages() {
  const { data, reload } = useLoad(() => api('/packages'));
  const [f, setF] = useState({ code: '', name: '' }); const [err, setErr] = useState('');
  const add = async (e) => { e.preventDefault(); setErr(''); try { await api('/packages', { method: 'POST', body: f }); setF({ code: '', name: '' }); reload(); } catch (x) { setErr(x.message); } };
  return (
    <Card title="Packages">
      <Err e={err} />
      <form onSubmit={add} className="flex flex-wrap gap-2 items-end mb-4">
        <Field label="Code"><input required className={inputCls} value={f.code} onChange={(e) => setF({ ...f, code: e.target.value })} /></Field>
        <Field label="Name"><input required className={inputCls} value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} /></Field>
        <Btn>Add</Btn>
      </form>
      {!(data || []).length ? <Empty>No packages.</Empty> : <ul className="divide-y divide-slate-100 text-sm">{data.map((p) => <li key={p.id} className="py-2"><b>{p.code}</b> — {p.name}</li>)}</ul>}
    </Card>);
}

function Leaves() {
  const { data, reload } = useLoad(() => api('/leaves'));
  const { data: officers } = useLoad(() => api('/users?role=officer'));
  const [f, setF] = useState({ user_id: '', alternate_id: '', start_date: '', end_date: '' }); const [err, setErr] = useState('');
  const set = (k) => (e) => setF({ ...f, [k]: e.target.value });
  const add = async (e) => { e.preventDefault(); setErr(''); try { await api('/leaves', { method: 'POST', body: f }); reload(); } catch (x) { setErr(x.message); } };
  const del = async (id) => { await api(`/leaves/${id}`, { method: 'DELETE' }).catch((x) => setErr(x.message)); reload(); };
  const sel = (k, l) => <Field label={l}><select required className={inputCls} value={f[k]} onChange={set(k)}><option value="">Select…</option>{(officers || []).map((o) => <option key={o.id} value={o.id}>{o.name} (L{o.level})</option>)}</select></Field>;
  return (
    <Card title="Officer leave & alternates">
      <p className="text-sm text-slate-600 mb-3">Grievances arriving or escalating while an officer is on leave go to the alternate. History shows both names.</p>
      <Err e={err} />
      <form onSubmit={add} className="grid sm:grid-cols-2 gap-3 mb-5">
        {sel('user_id', 'Officer on leave')}{sel('alternate_id', 'Alternate officer')}
        <Field label="From"><input required type="date" className={inputCls} value={f.start_date} onChange={set('start_date')} /></Field>
        <Field label="To"><input required type="date" className={inputCls} value={f.end_date} onChange={set('end_date')} /></Field>
        <div><Btn>Record leave</Btn></div>
      </form>
      {!(data || []).length ? <Empty>No leave records.</Empty> : <ul className="divide-y divide-slate-100 text-sm">{data.map((l) => (
        <li key={l.id} className="py-2 flex justify-between"><span>{l.user_name} → <b>{l.alternate_name}</b> · {fmtDate(l.start_date)} to {fmtDate(l.end_date)}</span><button onClick={() => del(l.id)} className="text-red-600 hover:underline">Remove</button></li>))}</ul>}
    </Card>);
}

export default function Admin() {
  const [tab, setTab] = useState('users');
  const showTestClock = import.meta.env.DEV || import.meta.env.VITE_ENABLE_TEST_CLOCK === 'true';
  const tabs = {
    ...(showTestClock ? { clock: ['Test clock', TestClock] } : {}),
    holidays: ['Holidays', Holidays],
    routing: ['Routing', Routing],
    users: ['Users', Users],
    packages: ['Packages', Packages],
    leaves: ['Leave', Leaves],
    audit: ['Audit', Audit],
  };
  const View = tabs[tab][1];
  return (
    <div className="space-y-4">
      <div>
        <p className="text-xs font-bold uppercase tracking-[0.16em] text-blue-700">Portal configuration</p>
        <h1 className="mt-1 text-2xl font-bold tracking-tight text-slate-900">Admin workspace</h1>
        <p className="mt-1 text-sm text-slate-600">Manage users, project packages, routing, holidays, and system settings.</p>
      </div>
      <div className="rounded-2xl border border-blue-100 bg-blue-50/70 px-4 py-3 text-sm text-blue-950">
        <span className="font-semibold">Before grievances can be submitted:</span>
        <span className="ml-1">create active officers, confirm your packages, and assign at least a Level 1 officer for every package/category in Routing.</span>
      </div>
      <div className="flex gap-1 overflow-x-auto border-b border-slate-200">{Object.entries(tabs).map(([k, [l]]) => (
        <button key={k} onClick={() => setTab(k)} className={`whitespace-nowrap px-3 py-2.5 text-sm -mb-px border-b-2 transition-colors ${tab === k ? 'border-blue-700 text-blue-800 font-semibold' : 'border-transparent text-slate-600 hover:text-slate-900'}`}>{l}</button>))}</div>
      <div className="max-w-3xl"><View /></div>
    </div>
  );
}
