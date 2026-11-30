import { createContext, useContext, useEffect, useState } from 'react';
import { Routes, Route, Navigate, NavLink, useNavigate } from 'react-router-dom';
import { api, token } from './api';
import Login from './pages/Login';
import Home from './pages/Home';
import Register from './pages/Register';
import List from './pages/List';
import NewGrievance from './pages/NewGrievance';
import Detail from './pages/Detail';
import Dashboard from './pages/Dashboard';
import Notifications from './pages/Notifications';
import Admin from './pages/Admin';

const Auth = createContext(null);
export const useAuth = () => useContext(Auth);

export default function App() {
  const [user, setUser] = useState(null);
  const [ready, setReady] = useState(false);
  const nav = useNavigate();
  const [unread, setUnread] = useState(0);
  useEffect(() => {
    if (!user) return;
    const f = () => api('/notifications').then((r) => setUnread((r.items || r || []).filter((n) => !n.is_read).length)).catch(() => {});
    f(); const t = setInterval(f, 30000); return () => clearInterval(t);
  }, [user]);
  useEffect(() => {
    if (!token.get()) return setReady(true);
    api('/auth/me').then(setUser).catch(() => token.set(null)).finally(() => setReady(true));
  }, []);
  const logout = () => { token.set(null); setUser(null); nav('/login'); };
  if (!ready) return <p className="p-8 text-slate-500">Loading…</p>;
  if (!user) return <Auth.Provider value={{ setUser }}><Routes><Route path="/" element={<Home />} /><Route path="/login" element={<Login />} /><Route path="/register" element={<Register />} /><Route path="*" element={<Navigate to="/" />} /></Routes></Auth.Provider>;
  const staff = user.role !== 'contractor';
  const roleLabel = user.role === 'officer'
    ? `Level ${user.level} officer`
    : user.role === 'admin' ? 'Administrator' : 'Contractor';
  const link = ({ isActive }) => `px-3 py-2 rounded-xl text-sm transition-colors ${isActive ? 'bg-blue-50 text-blue-800 font-semibold' : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'}`;
  return (
    <Auth.Provider value={{ user, setUser, logout }}>
      <header className="sticky top-0 z-20 border-b border-slate-200/80 bg-white/90 backdrop-blur-xl">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 min-h-16 flex flex-wrap items-center gap-3 py-2">
          <div className="flex items-center gap-3 mr-2">
            <span className="grid h-10 w-10 place-items-center rounded-xl bg-blue-800 text-xs font-bold tracking-wide text-white shadow-sm">GR</span>
            <div className="leading-tight">
              <span className="block font-bold tracking-tight text-slate-900">Grievance Portal</span>
              <span className="hidden sm:block text-[11px] text-slate-500">Contractor redressal system</span>
            </div>
          </div>
          <nav aria-label="Main navigation" className="flex items-center gap-1 overflow-x-auto">
            <NavLink to="/" end className={link}>{user.role === 'contractor' ? 'My grievances' : 'Grievance queue'}</NavLink>
            {user.role === 'contractor' && <NavLink to="/new" className={link}>＋ Raise</NavLink>}
            {staff && <NavLink to="/dashboard" className={link}>Dashboard</NavLink>}
            <NavLink to="/notifications" className={link}>Notifications{unread > 0 && <span className="ml-1.5 rounded-full bg-red-600 px-1.5 py-0.5 text-[10px] font-bold text-white">{unread}</span>}</NavLink>
            {user.role === 'admin' && <NavLink to="/admin" className={link}>Admin</NavLink>}
          </nav>
          <div className="ml-auto flex items-center gap-3 text-sm">
            <div className="hidden sm:block text-right leading-tight">
              <span className="block font-medium text-slate-800">{user.name}</span>
              <span className="text-xs text-slate-500">{roleLabel}</span>
            </div>
            <button onClick={logout} className="rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm font-medium text-slate-600 transition hover:border-slate-300 hover:bg-slate-50 hover:text-slate-900">Sign out</button>
          </div>
        </div>
      </header>
      <main className="max-w-7xl mx-auto px-4 sm:px-6 py-6 lg:py-8">
        <Routes>
          <Route path="/" element={<List />} />
          <Route path="/new" element={user.role === 'contractor' ? <NewGrievance /> : <Navigate to="/" />} />
          <Route path="/grievances/:id" element={<Detail />} />
          <Route path="/dashboard" element={staff ? <Dashboard /> : <Navigate to="/" />} />
          <Route path="/notifications" element={<Notifications />} />
          <Route path="/admin" element={user.role === 'admin' ? <Admin /> : <Navigate to="/" />} />
          <Route path="*" element={<Navigate to="/" />} />
        </Routes>
      </main>
    </Auth.Provider>
  );
}
