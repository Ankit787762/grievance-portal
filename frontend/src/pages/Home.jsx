import { Link } from 'react-router-dom';
const features = [
  ['⏱️', 'Working-day SLA', 'Every grievance gets a fixed deadline that skips Sundays, 2nd/4th Saturdays and holidays.'],
  ['🔼', 'Automatic escalation', 'Missed deadline? It moves up to the next officer on its own, even if nobody opens the app.'],
  ['🔒', 'Private officer notes', 'Internal notes and attachments stay with officers and are never shown to contractors.'],
  ['📊', 'Live dashboard', 'Track open grievances, ageing, breach rate per officer and average resolution time.'],
  ['🔔', 'Instant notifications', 'Every status change and escalation is recorded and shown in your inbox.'],
  ['🧾', 'Full audit trail', 'Who changed what, the old value, the new value and when. Nothing gets lost.'],
];
const steps = [
  ['1', 'Raise', 'Contractor submits a grievance with package, category and documents.'],
  ['2', 'Acknowledge', 'The Level 1 package engineer acknowledges within 2 working days.'],
  ['3', 'Resolve', 'Officer replies in writing. Clock pauses while waiting for the contractor.'],
  ['4', 'Close', 'Contractor accepts, or disputes within 10 days to reopen.'],
];
export default function Home() {
  return (
    <div className="min-h-screen bg-white">
      <header className="border-b border-slate-200">
        <div className="max-w-6xl mx-auto px-4 h-16 flex items-center justify-between">
          <span className="font-semibold text-lg">Grievance Portal</span>
          <div className="flex gap-2"><Link to="/register" className="px-4 py-2 rounded-lg border border-slate-300 text-sm font-medium hover:bg-slate-50">Register</Link><Link to="/login" className="px-4 py-2 rounded-lg bg-blue-600 text-white text-sm font-medium hover:bg-blue-700">Login</Link></div>
        </div>
      </header>

      <section className="bg-gradient-to-b from-blue-50 to-white">
        <div className="max-w-4xl mx-auto px-4 py-20 text-center">
          <p className="inline-block text-xs font-medium text-blue-700 bg-blue-100 rounded-full px-3 py-1 mb-5">Contractor Grievance Redressal System</p>
          <h1 className="text-4xl sm:text-5xl font-bold tracking-tight">Every grievance tracked to closure, on time.</h1>
          <p className="mt-5 text-lg text-slate-600 max-w-2xl mx-auto">Raise complaints about unpaid bills, pending RFIs, land handover or drawing approvals. Officers get fixed deadlines, and delays escalate automatically.</p>
          <div className="mt-8 flex justify-center gap-3">
            <Link to="/login" className="px-6 py-3 rounded-lg bg-blue-600 text-white font-medium hover:bg-blue-700">Login to continue</Link>
            <Link to="/register" className="px-6 py-3 rounded-lg border border-slate-300 font-medium hover:bg-slate-50">Register as contractor</Link>
            <a href="#how" className="px-6 py-3 rounded-lg border border-slate-300 font-medium hover:bg-slate-50">How it works</a>
          </div>
        </div>
      </section>

      <section className="max-w-6xl mx-auto px-4 py-16">
        <h2 className="text-2xl font-semibold text-center mb-10">Built for accountability</h2>
        <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-5">
          {features.map(([i, t, d]) => (
            <div key={t} className="border border-slate-200 rounded-xl p-5">
              <div className="text-2xl mb-2">{i}</div><h3 className="font-semibold">{t}</h3><p className="text-sm text-slate-600 mt-1">{d}</p>
            </div>))}
        </div>
      </section>

      <section id="how" className="bg-slate-50 border-y border-slate-200">
        <div className="max-w-6xl mx-auto px-4 py-16">
          <h2 className="text-2xl font-semibold text-center mb-10">How it works</h2>
          <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-5">
            {steps.map(([n, t, d]) => (
              <div key={n} className="bg-white border border-slate-200 rounded-xl p-5">
                <span className="h-8 w-8 grid place-items-center rounded-full bg-blue-600 text-white text-sm font-semibold">{n}</span>
                <h3 className="font-semibold mt-3">{t}</h3><p className="text-sm text-slate-600 mt-1">{d}</p>
              </div>))}
          </div>
        </div>
      </section>

      <section className="max-w-3xl mx-auto px-4 py-16">
        <h2 className="text-2xl font-semibold text-center mb-8">Response times at each level</h2>
        <div className="grid grid-cols-3 gap-4 text-center">
          {[['Level 1', 'Package Engineer', 'Acknowledge in 2 working days, resolve in 7'], ['Level 2', 'Project Director', '5 working days'], ['Level 3', 'Chief Engineer', '5 working days']].map(([l, r, s]) => (
            <div key={l} className="border border-slate-200 rounded-xl p-4"><p className="font-semibold">{l}</p><p className="text-xs text-slate-500">{r}</p><p className="text-sm mt-2">{s}</p></div>))}
        </div>
        <div className="text-center mt-10"><Link to="/login" className="px-6 py-3 rounded-lg bg-blue-600 text-white font-medium hover:bg-blue-700">Login</Link></div>
      </section>

      <footer className="border-t border-slate-200 py-6 text-center text-sm text-slate-500">© {new Date().getFullYear()} Grievance Portal. All times are in IST.</footer>
    </div>
  );
}
