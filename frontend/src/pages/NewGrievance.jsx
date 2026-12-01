import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { api } from '../api';
import { Badge, Btn, Card, CATEGORIES, Err, Field, fmtDate, inputCls, useLoad } from '../ui';
export default function NewGrievance() {
  const nav = useNavigate();
  const { data: packages, loading: packagesLoading, error: packagesError } = useLoad(() => api('/packages'));
  const [f, setF] = useState({ package_id: '', category: 'payment_delay', subject: '', description: '', amount_involved: '', related_ref: '' });
  const [files, setFiles] = useState([]);
  const [dups, setDups] = useState([]); const [dupsError, setDupsError] = useState(''); const [linkTo, setLinkTo] = useState(null);
  const [err, setErr] = useState(''); const [busy, setBusy] = useState(false);
  const set = (k) => (e) => setF({ ...f, [k]: e.target.value });

  useEffect(() => {
    if (!f.package_id || f.subject.trim().length < 4) { setDups([]); setDupsError(''); return; }
    const t = setTimeout(() => {
      const q = new URLSearchParams({ package_id: f.package_id, category: f.category, subject: f.subject });
      api('/grievances/duplicates?' + q)
        .then((r) => { setDups(r.items || r || []); setDupsError(''); })
        .catch((e) => { setDups([]); setDupsError(`Could not check for similar grievances: ${e.message}`); });
    }, 500);
    return () => clearTimeout(t);
  }, [f.package_id, f.category, f.subject]);

  const submit = async (e) => {
    e.preventDefault(); setBusy(true); setErr('');
    let created;
    try {
      const body = { ...f, amount_involved: f.amount_involved ? Number(f.amount_involved) : null, related_ref: f.related_ref || null, duplicate_of: linkTo };
      created = await api('/grievances', { method: 'POST', body });
      if (files.length) {
        const fd = new FormData(); files.forEach((x) => fd.append('files', x));
        await api(`/grievances/${created.id}/attachments`, { method: 'POST', form: fd });
      }
      nav(`/grievances/${created.id}`);
    } catch (x) {
      if (created) {
        nav(`/grievances/${created.id}`, { state: { notice: `Grievance submitted, but attachments failed to upload: ${x.message}` } });
      } else {
        setErr(x.message);
        setBusy(false);
      }
    }
  };
  return (
    <div className="max-w-4xl mx-auto space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="text-xs font-bold uppercase tracking-[0.16em] text-blue-700">Contractor workspace</p>
          <h1 className="mt-1 text-2xl font-bold tracking-tight text-slate-900">Raise a grievance</h1>
          <p className="mt-1 text-sm text-slate-600">Share the issue and supporting details. You can track every update here.</p>
        </div>
        <Link to="/" className="text-sm font-semibold text-slate-600 hover:text-blue-700">← Back to grievances</Link>
      </div>

      <div className="overflow-hidden rounded-2xl border border-blue-100 bg-gradient-to-br from-blue-50 via-white to-sky-50 shadow-sm">
        <div className="px-5 py-4 sm:px-6">
          <p className="text-sm font-semibold text-slate-900">What happens after submission?</p>
          <div className="mt-4 grid gap-4 sm:grid-cols-3">
            <div className="flex gap-3">
              <span className="grid h-8 w-8 shrink-0 place-items-center rounded-xl bg-blue-700 text-sm font-bold text-white">1</span>
              <div><p className="text-sm font-semibold text-slate-800">Acknowledgement</p><p className="mt-0.5 text-xs leading-5 text-slate-600">Level 1 responds within 2 working days.</p></div>
            </div>
            <div className="flex gap-3">
              <span className="grid h-8 w-8 shrink-0 place-items-center rounded-xl bg-blue-700 text-sm font-bold text-white">2</span>
              <div><p className="text-sm font-semibold text-slate-800">Review & resolution</p><p className="mt-0.5 text-xs leading-5 text-slate-600">Level 1 has 7 working days to resolve.</p></div>
            </div>
            <div className="flex gap-3">
              <span className="grid h-8 w-8 shrink-0 place-items-center rounded-xl bg-blue-700 text-sm font-bold text-white">3</span>
              <div><p className="text-sm font-semibold text-slate-800">Automatic escalation</p><p className="mt-0.5 text-xs leading-5 text-slate-600">Missed deadlines move the grievance to the next level.</p></div>
            </div>
          </div>
        </div>
        <div className="border-t border-blue-100 bg-white/70 px-5 py-2.5 text-xs text-slate-600 sm:px-6">
          Working days exclude Sundays, 2nd and 4th Saturdays, and registered holidays.
        </div>
      </div>

      <form onSubmit={submit} className="space-y-4">
        <Err e={err} />
        <Err e={packagesError} />
        <Card>
          <div className="space-y-6">
            <div>
              <h2 className="text-base font-semibold text-slate-900">Grievance details</h2>
              <p className="mt-1 text-sm text-slate-500">Choose the project package and the issue category.</p>
              <div className="mt-4 grid gap-4 sm:grid-cols-2">
                <Field label="Package"><select required className={inputCls} value={f.package_id} onChange={set('package_id')}>
                  <option value="">{packagesLoading ? 'Loading packages…' : (packages || []).length ? 'Select a package' : 'No packages available'}</option>
                  {(packages || []).map((p) => <option key={p.id} value={p.id}>{p.code} — {p.name}</option>)}</select></Field>
                <Field label="Category"><select className={inputCls} value={f.category} onChange={set('category')}>
                  {Object.entries(CATEGORIES).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select></Field>
              </div>
            </div>

            <div className="border-t border-slate-100 pt-5">
              <h3 className="text-sm font-semibold text-slate-900">Describe the issue</h3>
              <div className="mt-4 space-y-4">
                <Field label="Subject"><input required className={inputCls} placeholder="Briefly summarize the grievance" value={f.subject} onChange={set('subject')} /></Field>
                <Err e={dupsError} />
                {dups.length > 0 && (
                  <div className="space-y-3 rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm">
                    <p className="font-semibold text-amber-900">Similar grievances raised in the last 30 days</p>
                    {dups.map((d) => (
                      <div key={d.id} className="flex flex-wrap items-center justify-between gap-3 rounded-lg bg-white/80 p-3">
                        <span className="text-slate-700"><Link target="_blank" className="font-semibold text-blue-700 hover:underline" to={`/grievances/${d.id}`}>{d.grievance_no}</Link> · {d.subject} · {fmtDate(d.submitted_at)} <Badge s={d.status} /></span>
                        <Btn type="button" variant={linkTo === d.id ? 'primary' : 'ghost'} onClick={() => setLinkTo(linkTo === d.id ? null : d.id)}>{linkTo === d.id ? 'Linked' : 'Link to this'}</Btn>
                      </div>))}
                  </div>)}
                <Field label="Description"><textarea required rows={5} className={`${inputCls} min-h-32 resize-y`} placeholder="Include key dates, what happened, and the action you are requesting." value={f.description} onChange={set('description')} /></Field>
              </div>
            </div>

            <div className="border-t border-slate-100 pt-5">
              <h3 className="text-sm font-semibold text-slate-900">Supporting information <span className="font-normal text-slate-500">(optional)</span></h3>
              <div className="mt-4 grid gap-4 sm:grid-cols-2">
                <Field label="Amount involved (₹)"><input type="number" min="0" className={inputCls} placeholder="e.g. 125000" value={f.amount_involved} onChange={set('amount_involved')} /></Field>
                <Field label="Related bill / RFI number"><input className={inputCls} placeholder="Add a reference number" value={f.related_ref} onChange={set('related_ref')} /></Field>
                <div className="sm:col-span-2"><Field label="Attachments"><input type="file" multiple onChange={(e) => setFiles([...e.target.files])} className="block w-full text-sm text-slate-600 file:mr-3 file:rounded-lg file:border-0 file:bg-blue-50 file:px-3 file:py-2 file:text-sm file:font-semibold file:text-blue-700 hover:file:bg-blue-100" /></Field></div>
              </div>
            </div>
          </div>
        </Card>
        <div className="flex flex-col-reverse gap-3 sm:flex-row sm:items-center sm:justify-between">
          <p className="text-xs leading-5 text-slate-500">Submissions after 18:00 IST start counting from the next working day.</p>
          <div className="flex justify-end gap-2">
            <Btn type="button" variant="ghost" onClick={() => nav(-1)}>Cancel</Btn>
            <Btn disabled={busy}>{busy ? 'Submitting…' : linkTo ? 'Submit & link' : 'Submit grievance'}</Btn>
          </div>
        </div>
      </form>
    </div>
  );
}
