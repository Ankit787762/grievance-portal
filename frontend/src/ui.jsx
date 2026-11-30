import { useEffect, useState, useCallback } from 'react';
export const CATEGORIES = {
  payment_delay: 'Payment delay', rfi_inspection_delay: 'RFI / inspection delay',
  drawing_approval_delay: 'Drawing approval delay', land_site_hindrance: 'Land / site hindrance',
  utility_shifting: 'Utility shifting', extension_of_time: 'Extension of time', other: 'Other',
};
const TONES = {
  Submitted: 'bg-slate-100 text-slate-700 ring-slate-200',
  Acknowledged: 'bg-sky-50 text-sky-700 ring-sky-200',
  'Under review': 'bg-indigo-50 text-indigo-700 ring-indigo-200',
  'Awaiting contractor': 'bg-amber-50 text-amber-800 ring-amber-200',
  Resolved: 'bg-emerald-50 text-emerald-700 ring-emerald-200',
  Closed: 'bg-slate-100 text-slate-600 ring-slate-200',
  Reopened: 'bg-orange-50 text-orange-700 ring-orange-200',
  Breached: 'bg-red-50 text-red-700 ring-red-200',
};
export const Badge = ({ s }) => <span className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-semibold ring-1 ring-inset ${TONES[s] || TONES.Submitted}`}><span className="h-1.5 w-1.5 rounded-full bg-current opacity-70" />{s}</span>;
export const fmt = (d) => d ? new Date(d).toLocaleString('en-IN', { timeZone: 'Asia/Kolkata', day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' }) + ' IST' : '—';
export const fmtDate = (d) => d ? new Date(d).toLocaleDateString('en-IN', { timeZone: 'Asia/Kolkata', day: '2-digit', month: 'short', year: 'numeric' }) : '—';
export const Card = ({ title, children, action }) => (
  <section className="bg-white border border-slate-200/80 rounded-2xl p-5 shadow-sm shadow-slate-200/40">
    {(title || action) && <div className="flex items-center justify-between gap-3 mb-4"><h2 className="font-semibold text-slate-900">{title}</h2>{action}</div>}
    {children}
  </section>
);
export const Btn = ({ variant = 'primary', className = '', ...p }) => (
  <button {...p} className={`inline-flex items-center justify-center px-4 py-2.5 rounded-xl text-sm font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 focus-visible:ring-offset-2 disabled:opacity-50 disabled:cursor-not-allowed ${variant === 'primary' ? 'bg-blue-700 text-white shadow-sm shadow-blue-900/10 hover:bg-blue-800' : variant === 'danger' ? 'bg-red-600 text-white hover:bg-red-700' : 'border border-slate-200 bg-white text-slate-700 hover:bg-slate-50 hover:border-slate-300'} ${className}`} />
);
export const Field = ({ label, children }) => <label className="block text-sm"><span className="block font-medium text-slate-700">{label}</span><div className="mt-1.5">{children}</div></label>;
export const inputCls = 'w-full min-h-11 border border-slate-200 bg-white rounded-xl px-3.5 py-2.5 text-sm text-slate-800 shadow-sm shadow-slate-200/30 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-500/30 focus:border-blue-500';
export const Err = ({ e }) => e ? <p role="alert" className="text-sm text-red-700 bg-red-50 border border-red-200 rounded-xl px-4 py-3">{e}</p> : null;
export const Empty = ({ children }) => <p className="text-sm text-slate-500 py-8 text-center">{children}</p>;
export function useLoad(fn, deps = []) {
  const [state, set] = useState({ data: null, loading: true, error: '' });
  const load = useCallback(() => {
    set((s) => ({ ...s, loading: true }));
    fn().then((data) => set({ data, loading: false, error: '' })).catch((e) => set({ data: null, loading: false, error: e.message }));
  }, deps); // eslint-disable-line
  useEffect(load, [load]);
  return { ...state, reload: load };
}
