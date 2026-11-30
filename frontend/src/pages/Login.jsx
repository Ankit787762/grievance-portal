import { useState } from 'react';
import { Link } from 'react-router-dom';
import { api, token } from '../api';
import { useAuth } from '../App';
import { Btn, Field, inputCls, Err } from '../ui';
export default function Login() {
  const { setUser } = useAuth();
  const [f, setF] = useState({ email: '', password: '', role: 'contractor' });
  const [err, setErr] = useState(''); const [busy, setBusy] = useState(false);
  const submit = async (e) => {
    e.preventDefault(); setBusy(true); setErr('');
    try { const r = await api('/auth/login', { method: 'POST', body: f }); token.set(r.token); setUser(r.user); }
    catch (x) { setErr(x.message); } finally { setBusy(false); }
  };
  return (
    <div className="min-h-screen grid place-items-center bg-[radial-gradient(ellipse_at_top,_#dbeafe,_#f5f7fb_55%)] px-4 py-10">
      <div className="grid w-full max-w-5xl overflow-hidden rounded-3xl border border-slate-200 bg-white shadow-xl shadow-slate-900/10 lg:grid-cols-[1fr_0.85fr]">
        <section className="hidden flex-col justify-between bg-gradient-to-br from-slate-950 via-blue-950 to-blue-800 p-10 text-white lg:flex">
          <div className="flex items-center gap-3"><span className="grid h-10 w-10 place-items-center rounded-xl bg-white/15 text-xs font-bold tracking-wide">GR</span><span className="font-semibold">Grievance Portal</span></div>
          <div className="max-w-md py-10">
            <p className="text-xs font-bold uppercase tracking-[0.18em] text-blue-200">Accountability, built in</p>
            <h1 className="mt-4 text-4xl font-bold leading-tight tracking-tight">Every grievance has a clear next step.</h1>
            <p className="mt-4 leading-7 text-blue-100">Track working-day deadlines, officer updates, and escalations from submission through closure.</p>
          </div>
          <div className="grid grid-cols-3 gap-3 border-t border-white/15 pt-5 text-xs text-blue-100">
            <div><span className="block text-lg font-bold text-white">2 days</span>Acknowledge</div>
            <div><span className="block text-lg font-bold text-white">7 days</span>Level 1 SLA</div>
            <div><span className="block text-lg font-bold text-white">3 levels</span>Escalation path</div>
          </div>
        </section>
        <form onSubmit={submit} className="space-y-5 p-6 sm:p-10 lg:p-12">
          <div>
            <p className="text-xs font-bold uppercase tracking-[0.16em] text-blue-700">Welcome back</p>
            <h2 className="mt-2 text-2xl font-bold tracking-tight text-slate-900">Sign in to your account</h2>
            <p className="mt-1 text-sm text-slate-500">Continue to your grievance workspace.</p>
          </div>
          <Err e={err} />
          <Field label="Sign in as"><select className={inputCls} value={f.role} onChange={(e) => setF({ ...f, role: e.target.value })}>
            <option value="contractor">Contractor</option>
            <option value="officer">Officer</option>
            <option value="admin">Administrator</option>
          </select></Field>
          <Field label="Email"><input className={inputCls} type="email" autoComplete="email" placeholder="you@company.com" required value={f.email} onChange={(e) => setF({ ...f, email: e.target.value })} /></Field>
          <Field label="Password"><input className={inputCls} type="password" autoComplete="current-password" placeholder="Enter your password" required value={f.password} onChange={(e) => setF({ ...f, password: e.target.value })} /></Field>
          <Btn className="w-full" disabled={busy}>{busy ? 'Signing in…' : 'Sign in'}</Btn>
          <p className="text-center text-sm text-slate-600">New contractor? <Link to="/register" className="font-semibold text-blue-700 hover:underline">Create an account</Link></p>
          <Link to="/" className="block text-center text-sm text-slate-500 hover:text-blue-700">← Back to home</Link>
        </form>
      </div>
    </div>
  );
}
