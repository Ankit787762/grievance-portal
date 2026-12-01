import { useState } from 'react';
import { Link } from 'react-router-dom';
import { api, token } from '../api';
import { useAuth } from '../App';
import { Btn, Field, inputCls, Err } from '../ui';
export default function Register() {
  const { setUser } = useAuth();
  const [f, setF] = useState({ name: '', company_name: '', email: '', password: '', confirm: '' });
  const [err, setErr] = useState(''); const [busy, setBusy] = useState(false);
  const set = (k) => (e) => setF({ ...f, [k]: e.target.value });
  const submit = async (e) => {
    e.preventDefault(); setErr('');
    if (f.password.length < 8) return setErr('Password must be at least 8 characters.');
    if (f.password !== f.confirm) return setErr('Passwords do not match.');
    setBusy(true);
    try {
      const { confirm, ...body } = f;
      const r = await api('/auth/register', { method: 'POST', body });
      token.set(r.token); setUser(r.user);
    } catch (x) { setErr(x.message); } finally { setBusy(false); }
  };
  return (
    <div className="min-h-screen grid place-items-center bg-[radial-gradient(ellipse_at_top,_#dbeafe,_#f5f7fb_55%)] px-4 py-10">
      <div className="grid w-full max-w-5xl overflow-hidden rounded-3xl border border-slate-200 bg-white shadow-xl shadow-slate-900/10 lg:grid-cols-[0.9fr_1fr]">
        <section className="hidden flex-col justify-between bg-gradient-to-br from-slate-950 via-blue-950 to-blue-800 p-10 text-white lg:flex">
          <div className="flex items-center gap-3"><span className="grid h-10 w-10 place-items-center rounded-xl bg-white/15 text-xs font-bold tracking-wide">GR</span><span className="font-semibold">Grievance Portal</span></div>
          <div className="max-w-md py-10">
            <p className="text-xs font-bold uppercase tracking-[0.18em] text-blue-200">Contractor registration</p>
            <h1 className="mt-4 text-4xl font-bold leading-tight tracking-tight">Make every project concern count.</h1>
            <p className="mt-4 leading-7 text-blue-100">Submit payment, inspection, drawing, and site-related grievances with supporting documents.</p>
          </div>
          <div className="rounded-2xl border border-white/15 bg-white/10 p-4 text-sm leading-6 text-blue-50">
            Your company’s grievances stay in your workspace. Follow status changes, officer replies, and deadlines in one place.
          </div>
        </section>
        <form onSubmit={submit} className="space-y-4 p-6 sm:p-10 lg:p-12">
          <div>
            <p className="text-xs font-bold uppercase tracking-[0.16em] text-blue-700">Get started</p>
            <h2 className="mt-2 text-2xl font-bold tracking-tight text-slate-900">Create contractor account</h2>
            <p className="mt-1 text-sm text-slate-500">Use your name and company details to register.</p>
          </div>
          <Err e={err} />
          <Field label="Your name"><input autoComplete="name" required className={inputCls} placeholder="Full name" value={f.name} onChange={set('name')} /></Field>
          <div>
            <Field label="Company name"><input autoComplete="organization" required className={inputCls} placeholder="Registered company name" value={f.company_name} onChange={set('company_name')} /></Field>
            <p className="mt-1.5 text-xs text-slate-500">If your company already has an account, ask an administrator to add you.</p>
          </div>
          <Field label="Email"><input autoComplete="email" required type="email" className={inputCls} placeholder="you@company.com" value={f.email} onChange={set('email')} /></Field>
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Password"><input autoComplete="new-password" required type="password" minLength={8} className={inputCls} placeholder="At least 8 characters" value={f.password} onChange={set('password')} /></Field>
            <Field label="Confirm password"><input autoComplete="new-password" required type="password" className={inputCls} placeholder="Repeat password" value={f.confirm} onChange={set('confirm')} /></Field>
          </div>
          <Btn className="w-full" disabled={busy}>{busy ? 'Creating account…' : 'Create account'}</Btn>
          <p className="text-center text-sm text-slate-600">Already registered? <Link to="/login" className="font-semibold text-blue-700 hover:underline">Sign in</Link></p>
          <p className="border-t border-slate-100 pt-4 text-center text-xs text-slate-500">Officer and admin accounts are created by the administrator.</p>
        </form>
      </div>
    </div>
  );
}
