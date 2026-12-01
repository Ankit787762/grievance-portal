import { useEffect, useState } from 'react';
import { useLocation, useParams } from 'react-router-dom';
import { api, download, fileBlob } from '../api';
import { useAuth } from '../App';
import { Badge, Btn, Card, CATEGORIES, Empty, Err, fmt, inputCls, useLoad } from '../ui';

const PREVIEWABLE_TYPES = new Set(['application/pdf', 'image/jpeg', 'image/png']);

function AttachmentItem({ attachment, grievanceId, onPreview, previewLoading }) {
  const internal = attachment.is_internal;
  return (
    <div className={`inline-flex max-w-full items-center gap-2 rounded-lg border px-2 py-1 text-sm ${internal ? 'border-yellow-300 bg-yellow-50' : 'border-slate-300 bg-white'}`}>
      <span className="max-w-56 truncate" title={attachment.file_name}>{internal ? '🔒' : '📎'} {attachment.file_name}</span>
      {PREVIEWABLE_TYPES.has(attachment.mime_type) && (
        <button type="button" disabled={previewLoading} onClick={() => onPreview(attachment)} className="font-medium text-blue-700 hover:underline disabled:opacity-50">View</button>
      )}
      <button type="button" onClick={() => download(`/grievances/${grievanceId}/attachments/${attachment.id}/download`, attachment.file_name)} className="font-medium text-slate-600 hover:underline">Download</button>
    </div>
  );
}

function Deadline({ g }) {
  const moved = g.original_deadline !== g.current_deadline;
  const terminal = ['Resolved', 'Closed', 'Breached'].includes(g.status);
  const breached = g.status === 'Breached';
  return (
    <div className="space-y-3">
      {g.current_level === 1 && g.status === 'Submitted' && g.ack_due_at && (
        <div className="rounded-xl border border-amber-200 bg-amber-50 p-3">
          <p className="text-xs font-medium text-amber-800">Level 1 acknowledgement due</p>
          <p className="mt-1 font-semibold text-amber-950">{fmt(g.ack_due_at)}</p>
        </div>
      )}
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
  const location = useLocation();
  const { user } = useAuth();
  const { data, loading, error, reload } = useLoad(() => api(`/grievances/${id}`), [id]);
  const [text, setText] = useState(''); const [rating, setRating] = useState(5);
  const [err, setErr] = useState(''); const [busy, setBusy] = useState(false); const [files, setFiles] = useState([]);
  const [uploadContext, setUploadContext] = useState(null);
  const [preview, setPreview] = useState(null); const [previewLoading, setPreviewLoading] = useState(false);
  useEffect(() => {
    const url = preview?.url;
    return () => { if (url) URL.revokeObjectURL(url); };
  }, [preview?.url]);
  if (loading) return <Empty>Loading…</Empty>;
  if (error) return <Err e={error} />;
  const g = data.grievance || data;
  const { messages = [], history = [], attachments = [], notes } = data;
  const staff = user.role !== 'contractor';
  const officer = user.role === 'officer';
  const own = user.role === 'contractor' && g.company_id === user.company_id;
  const sendFiles = async (context) => {
    const fd = new FormData();
    files.forEach((file) => fd.append('files', file));
    fd.append('internal', context.internal ? 'true' : 'false');
    if (context.parentType) {
      fd.append('parent_type', context.parentType);
      fd.append('parent_id', context.parentId);
    }
    await api(`/grievances/${id}/attachments`, { method: 'POST', form: fd });
  };
  const openPreview = async (attachment) => {
    setPreviewLoading(true); setErr('');
    try {
      const blob = await fileBlob(`/grievances/${id}/attachments/${attachment.id}/preview`);
      setPreview({
        url: URL.createObjectURL(blob),
        mime_type: attachment.mime_type,
        file_name: attachment.file_name,
      });
    } catch (e) {
      setErr(e.message);
    } finally {
      setPreviewLoading(false);
    }
  };
  const uploadStandalone = async () => {
    setBusy(true); setErr('');
    try {
      await sendFiles({ internal: false });
      setFiles([]);
      reload();
    } catch (e) {
      setErr(e.message);
    } finally {
      setBusy(false);
    }
  };
  const retryUpload = async () => {
    setBusy(true); setErr('');
    try {
      await sendFiles(uploadContext);
      setFiles([]); setUploadContext(null);
      reload();
    } catch (e) {
      setErr(e.message);
    } finally {
      setBusy(false);
    }
  };
  const act = async (path, body) => {
    setBusy(true); setErr('');
    let actionSaved = false;
    let attachmentContext;
    try {
      const result = await api(`/grievances/${id}/${path}`, { method: 'POST', body });
      actionSaved = true;
      setText('');
      if (files.length) {
        const parentType = path === 'notes' ? 'note' : result.message_id ? 'message' : '';
        attachmentContext = {
          internal: path === 'notes',
          parentType,
          parentId: path === 'notes' ? result.id : result.message_id,
        };
        await sendFiles(attachmentContext);
      }
      setFiles([]);
      setUploadContext(null);
      reload();
    }
    catch (e) {
      setErr(actionSaved ? `Action saved, but the attachment upload failed: ${e.message}` : e.message);
      if (actionSaved && files.length) setUploadContext(attachmentContext);
      if (actionSaved || e.status === 409) reload();
    } finally { setBusy(false); }
  };
  const needText = (fn) => () => text.trim() ? fn() : setErr('Please write a message first.');
  const startReview = async () => {
    setBusy(true); setErr('');
    try {
      await api(`/grievances/${id}/start-review`, { method: 'POST' });
      reload();
    } catch (e) {
      setErr(e.message);
    } finally {
      setBusy(false);
    }
  };
  const active = ['Acknowledged', 'Under review', 'Reopened'].includes(g.status);
  const canResolve = active || g.status === 'Breached';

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
            <div className="mt-4 flex flex-wrap gap-2">{attachments.filter((a) => !a.is_internal).map((a) => <AttachmentItem key={a.id} attachment={a} grievanceId={id} onPreview={openPreview} previewLoading={previewLoading} />)}</div>)}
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
            {attachments.filter((a) => a.is_internal).length > 0 && <div className="flex flex-wrap gap-2 mb-3">{attachments.filter((a) => a.is_internal).map((a) => <AttachmentItem key={a.id} attachment={a} grievanceId={id} onPreview={openPreview} previewLoading={previewLoading} />)}</div>}
            {officer && <Btn variant="ghost" disabled={busy} onClick={needText(() => act('notes', { body: text }))}>Add as internal note</Btn>}
          </Card>)}
      </div>

      <div className="space-y-4">
        <Card title="Deadline"><Deadline g={g} /></Card>
        <Card title="Actions">
          <Err e={err} />
          <Err e={location.state?.notice} />
          <div className="space-y-3 mt-2">
            {((officer && (g.status === 'Submitted' || canResolve)) || (own && ['Awaiting contractor', 'Resolved'].includes(g.status))) && (
              <div className="space-y-2"><textarea rows={4} className={inputCls} placeholder={officer ? 'Write a reply, request or note…' : 'Write your response…'} value={text} onChange={(e) => setText(e.target.value)} /><input type="file" multiple className="text-xs" onChange={(e) => setFiles([...e.target.files])} />{officer && <p className="text-xs text-slate-500">Files sent with “Add as internal note” stay private to officers.</p>}</div>)}
            {officer && g.status === 'Submitted' && <Btn disabled={busy} onClick={() => act('acknowledge')}>Acknowledge</Btn>}
            {officer && g.status === 'Acknowledged' && <Btn disabled={busy} onClick={startReview}>Start review</Btn>}
            {officer && active && (<div className="flex flex-wrap gap-2">
              <Btn variant="ghost" disabled={busy} onClick={needText(() => act('request-info', { message: text }))}>Ask contractor</Btn>
              <Btn disabled={busy} onClick={needText(() => act('resolve', { reply: text }))}>Resolve</Btn></div>)}
            {officer && g.status === 'Breached' && <Btn disabled={busy} onClick={needText(() => act('resolve', { reply: text }))}>Resolve breached grievance</Btn>}
            {own && g.status === 'Awaiting contractor' && <Btn disabled={busy} onClick={needText(() => act('reply', { message: text }))}>Send reply</Btn>}
            {own && g.status === 'Submitted' && <div className="space-y-2">
              <p className="text-sm font-medium text-slate-700">Add supporting documents</p>
              <input type="file" multiple className="text-xs" onChange={(e) => setFiles([...e.target.files])} />
              <Btn variant="ghost" disabled={busy || !files.length} onClick={uploadStandalone}>Upload attachments</Btn>
            </div>}
            {files.length > 0 && uploadContext && <Btn variant="ghost" disabled={busy} onClick={retryUpload}>Retry attachment upload</Btn>}
            {own && g.status === 'Resolved' && (<div className="space-y-2">
              <label className="text-sm text-slate-600 block">Satisfaction <select className="ml-2 border border-slate-300 rounded px-1" value={rating} onChange={(e) => setRating(+e.target.value)}>{[5, 4, 3, 2, 1].map((n) => <option key={n}>{n}</option>)}</select></label>
              <div className="flex gap-2"><Btn disabled={busy} onClick={() => act('accept', { rating, comment: text || null })}>Accept & close</Btn>
                <Btn variant="danger" disabled={busy} onClick={needText(() => act('reopen', { reason: text }))}>Dispute</Btn></div>
              <p className="text-xs text-slate-500">You can dispute within 10 days of resolution.</p></div>)}
            {!(officer ? g.status === 'Submitted' || canResolve : own && ['Awaiting contractor', 'Resolved'].includes(g.status)) && <p className="text-sm text-slate-500">No actions available in status “{g.status}”.</p>}
          </div>
        </Card>
        <Card title="Timeline">
          <ol className="space-y-3 border-l border-slate-200 pl-4">{history.map((h) => (
            <li key={h.id} className="text-sm relative"><span className="absolute -left-[21px] top-1.5 h-2 w-2 rounded-full bg-blue-500" />
              <p className="font-medium capitalize">{h.action.replace('_', ' ')}{h.to_status && ` → ${h.to_status}`}{h.to_level && h.from_level !== h.to_level ? ` (L${h.from_level} → L${h.to_level})` : ''}</p>
              {h.action === 'leave_redirected' && h.from_officer_name && h.to_officer_name && <p className="text-slate-600">{h.from_officer_name} (on leave) → {h.to_officer_name}</p>}
              {h.detail && <p className="text-slate-600">{h.detail}</p>}
              <p className="text-xs text-slate-500">{h.actor_name || 'System'} · {fmt(h.created_at)}</p></li>))}</ol>
        </Card>
      </div>
      {preview && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/75 p-3 sm:p-6" onClick={() => setPreview(null)}>
          <section role="dialog" aria-modal="true" aria-label={`Preview ${preview.file_name}`} className="flex h-[90vh] w-full max-w-6xl flex-col overflow-hidden rounded-xl bg-white shadow-2xl" onClick={(event) => event.stopPropagation()}>
            <header className="flex items-center justify-between gap-3 border-b border-slate-200 px-4 py-3">
              <h2 className="truncate font-semibold text-slate-800">{preview.file_name}</h2>
              <button type="button" onClick={() => setPreview(null)} className="rounded-lg border border-slate-300 px-3 py-1.5 text-sm font-medium hover:bg-slate-50">Close</button>
            </header>
            <div className="min-h-0 flex-1 bg-slate-100 p-2">
              {preview.mime_type === 'application/pdf'
                ? <iframe title={`Preview ${preview.file_name}`} src={preview.url} className="h-full w-full rounded bg-white" />
                : <div className="flex h-full items-center justify-center"><img src={preview.url} alt={preview.file_name} className="max-h-full max-w-full object-contain" /></div>}
            </div>
          </section>
        </div>
      )}
    </div>
  );
}
