import { useState } from 'react';
import { useParams } from 'react-router-dom';
import { api, download } from '../api';
import { useAuth } from '../App';
import { Badge, Btn, Card, CATEGORIES, Empty, Err, fmt, inputCls, useLoad } from '../ui';

function Deadline({ g }) {
  const moved = g.original_deadline !== g.current_deadline;
  const terminal = ['Resolved', 'Closed', 'Breached'].includes(g.status);
  const breached = g.status === 'Breached';
  return (
    <div className="space-y-3">
      <div className="grid grid-cols-2 gap-2 text-sm">
        <div className="rounded-xl border border-slate-100 bg-slate-50 p-3">
          <p className="text-xs font-medium text-slate-500">Original SLA deadline</p>
          <p className={`mt-1 font-semibold ${moved ? 'text-slate-400 line-through' : 'text-slate-800'}`}>{fmt(g.original_deadline)}</p>
        </div>
        <div className={`rounded-xl border p-3 ${breached ? 'border-red-200 bg-red-50' : 'border-blue-100 bg-blue-50/70'}`}>
          <p className={`text-xs font-medium ${breached ? 'text-red-700' : 'text-blue-700'}`}>{terminal ? 'Final deadline' : 'Current deadline'}</p>
          <p className={`mt-1 font-bold ${breached ? 'text-red-800' : 'text-slate-900'}`}>{fmt(g.current_deadline)}</p>
        </div>
      </div>
      <p className="text-xs leading-5 text-slate-500">Deadlines use working days and are shown in IST.</p>
      {g.paused_at && <p className="rounded-xl border border-amber-200 bg-amber-50 px-3 py-2.5 text-sm text-amber-800">SLA clock paused since {fmt(g.paused_at)} while waiting for the contractor.</p>}
      {g.paused_working_days > 0 && <p className="text-xs text-slate-600">Deadline extended by {g.paused_working_days} working day(s) due to pauses.</p>}
    </div>);
}

function Workflow({ status }) {
  const steps = ['Submitted', 'Officer review', 'Resolved', 'Closed'];
  const step = status === 'Submitted'
    ? 0
    : ['Acknowledged', 'Under review', 'Awaiting contractor', 'Reopened'].includes(status)
      ? 1
      : status === 'Resolved' ? 2 : 3;
  const breached = status === 'Breached';
  return (
    <div className="mt-5 border-t border-slate-100 pt-4">
      <p className="mb-3 text-xs font-semibold uppercase tracking-wide text-slate-500">Resolution journey</p>
      <ol className="grid grid-cols-4 gap-2">
        {steps.map((label, index) => {
          const complete = index < step && !breached;
          const current = index === step && !breached;
          return (
            <li key={label} className="min-w-0">
              <div className={`h-1.5 rounded-full ${complete ? 'bg-emerald-500' : current ? 'bg-blue-700' : 'bg-slate-100'}`} />
              <p className={`mt-2 text-[11px] leading-4 ${current ? 'font-semibold text-blue-800' : complete ? 'font-medium text-emerald-700' : 'text-slate-400'}`}>{label}</p>
            </li>
          );
        })}
      </ol>
      {status === 'Awaiting contractor' && <p className="mt-3 rounded-lg bg-amber-50 px-3 py-2 text-xs font-medium text-amber-800">Your response is needed; the SLA clock is paused until you reply.</p>}
      {status === 'Reopened' && <p className="mt-3 rounded-lg bg-orange-50 px-3 py-2 text-xs font-medium text-orange-800">This grievance has been disputed and returned for officer review.</p>}
      {breached && <p className="mt-3 rounded-lg bg-red-50 px-3 py-2 text-xs font-semibold text-red-800">The grievance has breached the Level 3 SLA.</p>}
    </div>
  );
}

export default function Detail() {
  const { id } = useParams();
  const { user } = useAuth();
  const { data, loading, error, reload } = useLoad(() => api(`/grievances/${id}`), [id]);
  const [text, setText] = useState(''); const [rating, setRating] = useState(5);
  const [err, setErr] = useState(''); const [busy, setBusy] = useState(false); const [files, setFiles] = useState([]);
  if (loading) return <Empty>Loading…</Empty>;
  if (error) return <Err e={error} />;
  const g = data.grievance || data;
  const { messages = [], history = [], attachments = [], notes } = data;
  const staff = user.role !== 'contractor';
  const own = user.role === 'contractor';
  const act = async (path, body) => {
    setBusy(true); setErr('');
    try {
      await api(`/grievances/${id}/${path}`, { method: 'POST', body });
      if (files.length) {
        const fd = new FormData(); files.forEach((x) => fd.append('files', x)); fd.append('internal', path === 'notes' ? 'true' : 'false');
        await api(`/grievances/${id}/attachments`, { method: 'POST', form: fd });
      }
      setText(''); setFiles([]); reload();
    }
    catch (e) { setErr(e.message); } finally { setBusy(false); }
  };
  const needText = (fn) => () => text.trim() ? fn() : setErr('Please write a message first.');
  const active = ['Acknowledged', 'Under review', 'Reopened'].includes(g.status);

  return (
    <div className="grid lg:grid-cols-3 gap-4">
      <div className="lg:col-span-2 space-y-4">
        <Card>
          <div className="flex items-start justify-between gap-3">
            <div><p className="text-xs font-bold uppercase tracking-[0.14em] text-blue-700">{g.grievance_no}</p><h1 className="mt-1 text-xl font-bold tracking-tight text-slate-900">{g.subject}</h1></div>
            <div className="flex flex-col items-end gap-2"><Badge s={g.status} /><Btn variant="ghost" className="px-3 py-2 text-xs" onClick={() => download(`/grievances/${id}/acknowledgement`, `${g.grievance_no}-acknowledgement.pdf`)}>Download acknowledgement</Btn></div>
          </div>
          <p className="mt-3 text-sm whitespace-pre-wrap">{g.description}</p>
          {g.status === 'Breached' && <p className="mt-3 text-sm bg-red-50 text-red-700 border border-red-200 rounded-lg px-3 py-2">SLA breached at all levels on {fmt(g.breached_at)}.</p>}
          {g.duplicate_of && <p className="mt-3 text-sm bg-slate-50 border border-slate-200 rounded-lg px-3 py-2">Linked to an earlier grievance {g.duplicate_of_no || ''}.</p>}
          {g.satisfaction_rating && <p className="mt-3 text-sm text-slate-600">Contractor rating: {'★'.repeat(g.satisfaction_rating)}{'☆'.repeat(5 - g.satisfaction_rating)}{g.satisfaction_comment && ` — ${g.satisfaction_comment}`}</p>}
          <dl className="mt-4 grid grid-cols-2 sm:grid-cols-4 gap-3 text-sm">
            {[['Category', CATEGORIES[g.category]], ['Level', `L${g.current_level}`], ['Amount', g.amount_involved ? '₹' + Number(g.amount_involved).toLocaleString('en-IN') : '—'], ['Reference', g.related_ref || '—'],
              ['Submitted', fmt(g.submitted_at)], ['Assigned to', g.current_officer_name || '—'], ['Company', g.company_name || '—'], ['Reopened', g.reopen_count || 0]].map(([k, v]) => (
              <div key={k}><dt className="text-slate-500">{k}</dt><dd className="font-medium">{v}</dd></div>))}
          </dl>
          <Workflow status={g.status} />
          {attachments.filter((a) => !a.is_internal).length > 0 && (
            <div className="mt-4 text-sm flex flex-wrap gap-2">{attachments.filter((a) => !a.is_internal).map((a) => <a key={a.id} href={a.url} target="_blank" rel="noreferrer" className="border border-slate-300 rounded-lg px-2 py-1 text-blue-600 hover:bg-slate-50">📎 {a.file_name}</a>)}</div>)}
        </Card>

        <Card title="Conversation">
          {!messages.length ? <Empty>No messages yet.</Empty> : <div className="space-y-3">{messages.map((m) => (
            <div key={m.id} className={`rounded-lg p-3 text-sm ${m.sender_role === 'contractor' ? 'bg-blue-50' : 'bg-slate-100'}`}>
              <p className="text-xs text-slate-500 mb-1">{m.sender_name || m.sender_role} · {m.kind.replace('_', ' ')} · {fmt(m.created_at)}</p>
              <p className="whitespace-pre-wrap">{m.body}</p></div>))}</div>}
        </Card>

        {g.resolution_reply && <Card title="Resolution"><p className="text-sm whitespace-pre-wrap">{g.resolution_reply}</p><p className="text-xs text-slate-500 mt-2">Resolved {fmt(g.resolved_at)}{g.auto_close_at && ` · auto-closes ${fmt(g.auto_close_at)}`}</p></Card>}

        {staff && (
          <Card title="Internal notes (officers only)">
            <div className="space-y-2 mb-3">{(notes || []).length ? notes.map((n) => (
              <div key={n.id} className="bg-yellow-50 border border-yellow-200 rounded-lg p-3 text-sm"><p className="text-xs text-slate-500">{n.author_name} · {fmt(n.created_at)}</p>{n.body}</div>)) : <Empty>No internal notes.</Empty>}</div>
            {attachments.filter((a) => a.is_internal).length > 0 && <div className="flex flex-wrap gap-2 mb-3 text-sm">{attachments.filter((a) => a.is_internal).map((a) => <a key={a.id} href={a.url} target="_blank" rel="noreferrer" className="border border-yellow-300 bg-yellow-50 rounded-lg px-2 py-1 text-blue-600">🔒 {a.file_name}</a>)}</div>}
            <Btn variant="ghost" disabled={busy} onClick={needText(() => act('notes', { body: text }))}>Add as internal note</Btn>
          </Card>)}
      </div>

      <div className="space-y-4">
        <Card title="Deadline"><Deadline g={g} /></Card>
        <Card title="Actions">
          <Err e={err} />
          <div className="space-y-3 mt-2">
            {((staff && (g.status === 'Submitted' || active)) || (own && ['Awaiting contractor', 'Resolved'].includes(g.status))) && (
              <div className="space-y-2"><textarea rows={4} className={inputCls} placeholder={staff ? 'Write a reply, request or note…' : 'Write your response…'} value={text} onChange={(e) => setText(e.target.value)} /><input type="file" multiple className="text-xs" onChange={(e) => setFiles([...e.target.files])} />{staff && <p className="text-xs text-slate-500">Files sent with “Add as internal note” stay private to officers.</p>}</div>)}
            {staff && g.status === 'Submitted' && <Btn disabled={busy} onClick={() => act('acknowledge')}>Acknowledge</Btn>}
            {staff && active && (<div className="flex flex-wrap gap-2">
              <Btn variant="ghost" disabled={busy} onClick={needText(() => act('request-info', { message: text }))}>Ask contractor</Btn>
              <Btn disabled={busy} onClick={needText(() => act('resolve', { reply: text }))}>Resolve</Btn></div>)}
            {own && g.status === 'Awaiting contractor' && <Btn disabled={busy} onClick={needText(() => act('reply', { message: text }))}>Send reply</Btn>}
            {own && g.status === 'Resolved' && (<div className="space-y-2">
              <label className="text-sm text-slate-600 block">Satisfaction <select className="ml-2 border border-slate-300 rounded px-1" value={rating} onChange={(e) => setRating(+e.target.value)}>{[5, 4, 3, 2, 1].map((n) => <option key={n}>{n}</option>)}</select></label>
              <div className="flex gap-2"><Btn disabled={busy} onClick={() => act('accept', { rating, comment: text || null })}>Accept & close</Btn>
                <Btn variant="danger" disabled={busy} onClick={needText(() => act('reopen', { reason: text }))}>Dispute</Btn></div>
              <p className="text-xs text-slate-500">You can dispute within 10 days of resolution.</p></div>)}
            {!(staff ? g.status === 'Submitted' || active : ['Awaiting contractor', 'Resolved'].includes(g.status)) && <p className="text-sm text-slate-500">No actions available in status “{g.status}”.</p>}
          </div>
        </Card>
        <Card title="Timeline">
          <ol className="space-y-3 border-l border-slate-200 pl-4">{history.map((h) => (
            <li key={h.id} className="text-sm relative"><span className="absolute -left-[21px] top-1.5 h-2 w-2 rounded-full bg-blue-500" />
              <p className="font-medium capitalize">{h.action.replace('_', ' ')}{h.to_status && ` → ${h.to_status}`}{h.to_level && h.from_level !== h.to_level ? ` (L${h.from_level} → L${h.to_level})` : ''}</p>
              {h.from_officer_name && h.to_officer_name && h.from_officer_name !== h.to_officer_name && <p className="text-slate-600">{h.from_officer_name} (on leave) → {h.to_officer_name}</p>}
              {h.detail && <p className="text-slate-600">{h.detail}</p>}
              <p className="text-xs text-slate-500">{h.actor_name || 'System'} · {fmt(h.created_at)}</p></li>))}</ol>
        </Card>
      </div>
    </div>
  );
}
