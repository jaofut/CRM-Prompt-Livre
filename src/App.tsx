import React, { useEffect, useState } from 'react';
import {
  Truck, Building2, FileSpreadsheet, Wrench, CalendarClock, BarChart3, Users, LogOut, Search, ShieldCheck, UserCheck
} from 'lucide-react';
import { api, getToken, setToken } from './api';
import { User } from './types';
import { LoginScreen } from './components/LoginScreen';
import { CompaniesView } from './components/CompaniesView';
import { QuotesView } from './components/QuotesView';
import { ServiceOrdersView } from './components/ServiceOrdersView';
import { AgendaView } from './components/AgendaView';
import { DashboardView } from './components/DashboardView';
import { UsersView } from './components/UsersView';
import { formatCnpj, formatKm } from './utils/format';

type NavTab = 'dashboard' | 'agenda' | 'companies' | 'quotes' | 'os' | 'users';

export function App() {
  const [user, setUser] = useState<User | null>(null);
  const [checkingAuth, setCheckingAuth] = useState(true);
  const [tab, setTab] = useState<NavTab>('agenda');
  const [selectedCompanyId, setSelectedCompanyId] = useState<number | null>(null);

  // Global quick search
  const [quickSearch, setQuickSearch] = useState('');
  const [searchResults, setSearchResults] = useState<{ companies: any[]; vehicles: any[] } | null>(null);

  useEffect(() => {
    const token = getToken();
    if (!token) {
      setCheckingAuth(false);
      return;
    }
    api<{ user: User }>('/api/auth/me')
      .then((res) => {
        setUser(res.user);
        setTab(res.user.role === 'ADMIN' ? 'dashboard' : 'agenda');
      })
      .catch(() => {
        setToken(null);
      })
      .finally(() => setCheckingAuth(false));
  }, []);

  useEffect(() => {
    if (!quickSearch.trim()) {
      setSearchResults(null);
      return;
    }
    const timer = setTimeout(() => {
      api<{ companies: any[]; vehicles: any[] }>(`/api/search?q=${encodeURIComponent(quickSearch.trim())}`)
        .then(setSearchResults)
        .catch(() => {});
    }, 200);
    return () => clearTimeout(timer);
  }, [quickSearch]);

  function handleLogin(u: User) {
    setUser(u);
    setTab(u.role === 'ADMIN' ? 'dashboard' : 'agenda');
  }

  function handleLogout() {
    setToken(null);
    setUser(null);
  }

  if (checkingAuth) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-slate-900 text-white text-sm">
        Carregando TruckCRM...
      </div>
    );
  }

  if (!user) {
    return <LoginScreen onLogin={handleLogin} />;
  }

  const navItems: { id: NavTab; label: string; icon: any; adminOnly?: boolean }[] = [
    { id: 'dashboard', label: 'Painel Gerencial', icon: BarChart3, adminOnly: true },
    { id: 'agenda', label: 'Agenda Diária', icon: CalendarClock },
    { id: 'companies', label: 'Transportadoras & Frota', icon: Building2 },
    { id: 'quotes', label: 'Funil de Orçamentos', icon: FileSpreadsheet },
    { id: 'os', label: 'Ordens de Serviço', icon: Wrench },
    { id: 'users', label: 'Usuários', icon: Users, adminOnly: true },
  ];

  return (
    <div className="min-h-screen flex bg-slate-50 text-slate-900">
      {/* Sidebar */}
      <aside className="w-64 shrink-0 bg-slate-900 text-slate-100 flex flex-col justify-between hidden md:flex">
        <div>
          <div className="flex items-center gap-3 px-5 py-5 border-b border-slate-800">
            <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-amber-500 text-slate-950">
              <Truck className="h-6 w-6" />
            </div>
            <div>
              <div className="font-bold text-lg leading-none">TruckCRM</div>
              <div className="text-[11px] text-slate-400 mt-1">Oficina Pesada & Frotas</div>
            </div>
          </div>

          <nav className="p-3 space-y-1">
            {navItems
              .filter((item) => !item.adminOnly || user.role === 'ADMIN')
              .map((item) => {
                const Icon = item.icon;
                const active = tab === item.id;
                return (
                  <button
                    key={item.id}
                    onClick={() => {
                      setTab(item.id);
                      if (item.id !== 'companies') setSelectedCompanyId(null);
                    }}
                    className={`w-full flex items-center gap-3 rounded-lg px-3.5 py-2.5 text-sm font-medium transition cursor-pointer ${
                      active
                        ? 'bg-amber-500 text-slate-950 font-semibold'
                        : 'text-slate-300 hover:bg-slate-800 hover:text-white'
                    }`}
                  >
                    <Icon className="h-4 w-4" />
                    {item.label}
                  </button>
                );
              })}
          </nav>
        </div>

        <div className="border-t border-slate-800 p-4 space-y-3">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-full bg-slate-800 text-amber-400">
              {user.role === 'ADMIN' ? <ShieldCheck className="h-5 w-5" /> : <UserCheck className="h-5 w-5" />}
            </div>
            <div className="min-w-0">
              <div className="text-sm font-medium text-white truncate">{user.name}</div>
              <div className="text-[11px] text-slate-400">
                {user.role === 'ADMIN' ? 'Administrador / Gerente' : 'Atendente / Consultor'}
              </div>
            </div>
          </div>
          <button
            onClick={handleLogout}
            className="w-full flex items-center justify-center gap-2 rounded-lg border border-slate-700 py-1.5 text-xs font-medium text-slate-300 hover:bg-slate-800 cursor-pointer"
          >
            <LogOut className="h-3.5 w-3.5" /> Sair
          </button>
        </div>
      </aside>

      {/* Main Content */}
      <div className="flex-1 flex flex-col min-w-0">
        {/* Top bar with Global Quick Search */}
        <header className="sticky top-0 z-30 border-b border-slate-200 bg-white px-6 py-3 flex flex-wrap items-center justify-between gap-4">
          <div className="relative w-full max-w-md">
            <Search className="absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
            <input
              type="text"
              placeholder="Busca rápida por nome, CNPJ ou placa..."
              value={quickSearch}
              onChange={(e) => setQuickSearch(e.target.value)}
              className="w-full rounded-lg border border-slate-300 bg-slate-50 pl-9 pr-3 py-1.5 text-sm focus:bg-white focus:border-amber-500 focus:outline-none"
            />
            {searchResults && (searchResults.companies.length > 0 || searchResults.vehicles.length > 0) && (
              <div className="absolute left-0 right-0 mt-1 rounded-xl border border-slate-200 bg-white shadow-xl z-40 max-h-80 overflow-y-auto p-2 space-y-2">
                {searchResults.companies.length > 0 && (
                  <div>
                    <div className="px-2 py-1 text-[11px] font-semibold uppercase text-slate-400">Transportadoras</div>
                    {searchResults.companies.map((c) => (
                      <button
                        key={c.id}
                        onClick={() => {
                          setSelectedCompanyId(c.id);
                          setTab('companies');
                          setQuickSearch('');
                          setSearchResults(null);
                        }}
                        className="w-full text-left rounded-lg px-3 py-2 text-sm hover:bg-slate-100 flex justify-between items-center cursor-pointer"
                      >
                        <span className="font-medium text-slate-900">{c.trade_name}</span>
                        <span className="font-mono text-xs text-slate-500">{formatCnpj(c.cnpj)}</span>
                      </button>
                    ))}
                  </div>
                )}
                {searchResults.vehicles.length > 0 && (
                  <div>
                    <div className="px-2 py-1 text-[11px] font-semibold uppercase text-slate-400">Veículos</div>
                    {searchResults.vehicles.map((v) => (
                      <button
                        key={v.id}
                        onClick={() => {
                          setSelectedCompanyId(v.company_id);
                          setTab('companies');
                          setQuickSearch('');
                          setSearchResults(null);
                        }}
                        className="w-full text-left rounded-lg px-3 py-2 text-sm hover:bg-slate-100 flex justify-between items-center cursor-pointer"
                      >
                        <div>
                          <span className="rounded bg-slate-900 px-1.5 py-0.5 font-mono text-xs font-bold text-white mr-2">
                            {v.plate}
                          </span>
                          <span className="text-slate-800">{v.brand_model}</span>
                        </div>
                        <span className="text-xs text-slate-500">{v.company_name} • {formatKm(v.current_km)}</span>
                      </button>
                    ))}
                  </div>
                )}
              </div>
            )}
          </div>

          {/* Mobile quick nav */}
          <div className="flex md:hidden gap-1 overflow-x-auto">
            {navItems
              .filter((item) => !item.adminOnly || user.role === 'ADMIN')
              .map((item) => (
                <button
                  key={item.id}
                  onClick={() => setTab(item.id)}
                  className={`rounded-md px-2.5 py-1 text-xs font-medium ${
                    tab === item.id ? 'bg-slate-900 text-white' : 'bg-slate-100 text-slate-700'
                  }`}
                >
                  {item.label}
                </button>
              ))}
          </div>
        </header>

        <main className="flex-1 p-6 max-w-7xl w-full mx-auto">
          {tab === 'dashboard' && user.role === 'ADMIN' && <DashboardView />}
          {tab === 'agenda' && <AgendaView />}
          {tab === 'companies' && (
            <CompaniesView
              selectedCompanyId={selectedCompanyId}
              onSelectCompany={setSelectedCompanyId}
            />
          )}
          {tab === 'quotes' && <QuotesView onConvertedToOs={() => setTab('os')} />}
          {tab === 'os' && <ServiceOrdersView />}
          {tab === 'users' && user.role === 'ADMIN' && <UsersView currentUser={user} />}
        </main>
      </div>
    </div>
  );
}

export default App;
