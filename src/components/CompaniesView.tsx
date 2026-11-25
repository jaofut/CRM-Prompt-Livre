import React, { useEffect, useState } from 'react';
import {
  Building2, Plus, Search, Truck, Users, UserCheck, MessageSquare, Phone, MapPin,
  ArrowRightLeft, History, Power, Edit2, ArrowLeft, ExternalLink, Clock
} from 'lucide-react';
import { api } from '../api';
import { Company, Contact, Driver, Vehicle, Quote, ServiceOrder, TimelineEvent, VehicleTransfer, VehicleType } from '../types';
import { formatCnpj, formatCurrency, formatDateTime, formatKm, buildWhatsAppUrl } from '../utils/format';
import { Modal } from './Modal';

interface CompanyDetail {
  company: Company;
  contacts: Contact[];
  drivers: Driver[];
  vehicles: Vehicle[];
  quotes: Quote[];
  serviceOrders: ServiceOrder[];
  timeline: TimelineEvent[];
}

interface VehicleHistoryData {
  vehicle: Vehicle;
  transfers: VehicleTransfer[];
  serviceOrders: ServiceOrder[];
  quotes: Quote[];
}

export function CompaniesView({
  selectedCompanyId,
  onSelectCompany,
}: {
  selectedCompanyId: number | null;
  onSelectCompany: (id: number | null) => void;
}) {
  const [companies, setCompanies] = useState<Company[]>([]);
  const [search, setSearch] = useState('');
  const [includeInactive, setIncludeInactive] = useState(false);
  const [loading, setLoading] = useState(true);

  const [detail, setDetail] = useState<CompanyDetail | null>(null);
  const [activeTab, setActiveTab] = useState<'fleet' | 'contacts' | 'drivers' | 'timeline' | 'docs'>('fleet');

  // Modals
  const [companyModal, setCompanyModal] = useState(false);
  const [editingCompany, setEditingCompany] = useState<Company | null>(null);
  const [cForm, setCForm] = useState({ legal_name: '', trade_name: '', cnpj: '', phone: '', email: '', address: '', notes: '' });

  const [contactModal, setContactModal] = useState(false);
  const [editingContact, setEditingContact] = useState<Contact | null>(null);
  const [ctForm, setCtForm] = useState({ name: '', role_title: 'Gestor de Frota', phone: '', email: '', is_primary: false });

  const [driverModal, setDriverModal] = useState(false);
  const [editingDriver, setEditingDriver] = useState<Driver | null>(null);
  const [dForm, setDForm] = useState({ name: '', cpf: '', cnh: '', phone: '' });

  const [vehicleModal, setVehicleModal] = useState(false);
  const [editingVehicle, setEditingVehicle] = useState<Vehicle | null>(null);
  const [vForm, setVForm] = useState({ plate: '', vehicle_type: 'Caminhão' as VehicleType, brand_model: '', year: '', current_km: '0', notes: '' });

  const [transferVehicle, setTransferVehicle] = useState<Vehicle | null>(null);
  const [transferToId, setTransferToId] = useState('');
  const [transferNotes, setTransferNotes] = useState('');

  const [vehicleHistory, setVehicleHistory] = useState<VehicleHistoryData | null>(null);

  const [tlForm, setTlForm] = useState({ event_type: 'LIGAÇÃO' as 'LIGAÇÃO' | 'WHATSAPP' | 'VISITA' | 'NOTA', title: '', description: '', vehicle_id: '' });
  const [error, setError] = useState('');

  async function loadCompanies() {
    setLoading(true);
    try {
      const rows = await api<Company[]>(
        `/api/companies?q=${encodeURIComponent(search)}&includeInactive=${includeInactive}`
      );
      setCompanies(rows);
    } finally {
      setLoading(false);
    }
  }

  async function loadDetail(id: number) {
    const data = await api<CompanyDetail>(`/api/companies/${id}`);
    setDetail(data);
  }

  useEffect(() => {
    loadCompanies();
  }, [search, includeInactive]);

  useEffect(() => {
    if (selectedCompanyId) {
      loadDetail(selectedCompanyId);
    } else {
      setDetail(null);
    }
  }, [selectedCompanyId]);

  // Company CRUD
  function openNewCompany() {
    setEditingCompany(null);
    setCForm({ legal_name: '', trade_name: '', cnpj: '', phone: '', email: '', address: '', notes: '' });
    setError('');
    setCompanyModal(true);
  }

  function openEditCompany(c: Company) {
    setEditingCompany(c);
    setCForm({
      legal_name: c.legal_name,
      trade_name: c.trade_name,
      cnpj: formatCnpj(c.cnpj),
      phone: c.phone || '',
      email: c.email || '',
      address: c.address || '',
      notes: c.notes || '',
    });
    setError('');
    setCompanyModal(true);
  }

  async function saveCompany(e: React.FormEvent) {
    e.preventDefault();
    setError('');
    try {
      if (editingCompany) {
        await api(`/api/companies/${editingCompany.id}`, { method: 'PUT', body: JSON.stringify(cForm) });
      } else {
        await api('/api/companies', { method: 'POST', body: JSON.stringify(cForm) });
      }
      setCompanyModal(false);
      loadCompanies();
      if (selectedCompanyId) loadDetail(selectedCompanyId);
    } catch (err: any) {
      setError(err.message);
    }
  }

  async function toggleCompanyActive(c: Company) {
    await api(`/api/companies/${c.id}/toggle-active`, { method: 'PATCH' });
    loadCompanies();
    if (selectedCompanyId === c.id) loadDetail(c.id);
  }

  // Contact CRUD
  async function saveContact(e: React.FormEvent) {
    e.preventDefault();
    if (!detail) return;
    setError('');
    try {
      if (editingContact) {
        await api(`/api/contacts/${editingContact.id}`, { method: 'PUT', body: JSON.stringify(ctForm) });
      } else {
        await api(`/api/companies/${detail.company.id}/contacts`, { method: 'POST', body: JSON.stringify(ctForm) });
      }
      setContactModal(false);
      loadDetail(detail.company.id);
    } catch (err: any) {
      setError(err.message);
    }
  }

  // Driver CRUD
  async function saveDriver(e: React.FormEvent) {
    e.preventDefault();
    if (!detail) return;
    setError('');
    try {
      if (editingDriver) {
        await api(`/api/drivers/${editingDriver.id}`, { method: 'PUT', body: JSON.stringify(dForm) });
      } else {
        await api(`/api/companies/${detail.company.id}/drivers`, { method: 'POST', body: JSON.stringify(dForm) });
      }
      setDriverModal(false);
      loadDetail(detail.company.id);
    } catch (err: any) {
      setError(err.message);
    }
  }

  // Vehicle CRUD
  async function saveVehicle(e: React.FormEvent) {
    e.preventDefault();
    if (!detail) return;
    setError('');
    try {
      const payload = { ...vForm, year: vForm.year ? Number(vForm.year) : null, current_km: Number(vForm.current_km) || 0 };
      if (editingVehicle) {
        await api(`/api/vehicles/${editingVehicle.id}`, { method: 'PUT', body: JSON.stringify(payload) });
      } else {
        await api(`/api/companies/${detail.company.id}/vehicles`, { method: 'POST', body: JSON.stringify(payload) });
      }
      setVehicleModal(false);
      loadDetail(detail.company.id);
      loadCompanies();
    } catch (err: any) {
      setError(err.message);
    }
  }

  async function submitTransfer(e: React.FormEvent) {
    e.preventDefault();
    if (!transferVehicle || !detail) return;
    setError('');
    try {
      await api(`/api/vehicles/${transferVehicle.id}/transfer`, {
        method: 'POST',
        body: JSON.stringify({ to_company_id: Number(transferToId), notes: transferNotes }),
      });
      setTransferVehicle(null);
      setTransferToId('');
      setTransferNotes('');
      loadDetail(detail.company.id);
      loadCompanies();
    } catch (err: any) {
      setError(err.message);
    }
  }

  async function openVehicleHistory(v: Vehicle) {
    const data = await api<VehicleHistoryData>(`/api/vehicles/${v.id}`);
    setVehicleHistory(data);
  }

  async function addTimeline(e: React.FormEvent) {
    e.preventDefault();
    if (!detail) return;
    await api(`/api/companies/${detail.company.id}/timeline`, {
      method: 'POST',
      body: JSON.stringify({ ...tlForm, vehicle_id: tlForm.vehicle_id ? Number(tlForm.vehicle_id) : null }),
    });
    setTlForm({ event_type: 'LIGAÇÃO', title: '', description: '', vehicle_id: '' });
    loadDetail(detail.company.id);
  }

  // DETAIL VIEW
  if (detail) {
    const { company, contacts, drivers, vehicles, quotes, serviceOrders, timeline } = detail;
    return (
      <div className="space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <button
              onClick={() => onSelectCompany(null)}
              className="rounded-lg border border-slate-200 bg-white p-2 text-slate-600 hover:bg-slate-100 cursor-pointer"
            >
              <ArrowLeft className="h-5 w-5" />
            </button>
            <div>
              <div className="flex items-center gap-2">
                <h2 className="text-2xl font-bold text-slate-900">{company.trade_name}</h2>
                {!company.active && (
                  <span className="rounded-full bg-slate-200 px-2.5 py-0.5 text-xs font-semibold text-slate-700">
                    Desativada
                  </span>
                )}
              </div>
              <p className="text-sm text-slate-500">
                {company.legal_name} • CNPJ: <strong>{formatCnpj(company.cnpj)}</strong>
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              onClick={() => openEditCompany(company)}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50 cursor-pointer"
            >
              <Edit2 className="h-4 w-4" /> Editar Dados
            </button>
            <button
              onClick={() => toggleCompanyActive(company)}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50 cursor-pointer"
            >
              <Power className="h-4 w-4" /> {company.active ? 'Desativar' : 'Reativar'}
            </button>
          </div>
        </div>

        {/* Info bar */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4 rounded-xl border border-slate-200 bg-white p-4 text-sm">
          <div>
            <span className="text-slate-400 text-xs uppercase block">Telefone / E-mail</span>
            <span className="font-medium text-slate-800">{company.phone || '—'} • {company.email || '—'}</span>
          </div>
          <div>
            <span className="text-slate-400 text-xs uppercase block">Endereço</span>
            <span className="font-medium text-slate-800">{company.address || '—'}</span>
          </div>
          <div>
            <span className="text-slate-400 text-xs uppercase block">Observações</span>
            <span className="text-slate-700">{company.notes || '—'}</span>
          </div>
        </div>

        {/* Tabs */}
        <div className="flex flex-wrap gap-2 border-b border-slate-200 pb-2">
          {[
            { id: 'fleet', label: `Frota (${vehicles.filter((v) => v.active).length})`, icon: Truck },
            { id: 'contacts', label: `Contatos (${contacts.filter((c) => c.active).length})`, icon: Users },
            { id: 'drivers', label: `Motoristas (${drivers.filter((d) => d.active).length})`, icon: UserCheck },
            { id: 'timeline', label: `Linha do Tempo (${timeline.length})`, icon: Clock },
            { id: 'docs', label: `Orçamentos & OS (${quotes.length + serviceOrders.length})`, icon: History },
          ].map((t) => {
            const Icon = t.icon;
            return (
              <button
                key={t.id}
                onClick={() => setActiveTab(t.id as any)}
                className={`inline-flex items-center gap-2 rounded-lg px-4 py-2 text-sm font-medium transition cursor-pointer ${
                  activeTab === t.id ? 'bg-slate-900 text-white' : 'text-slate-600 hover:bg-slate-100'
                }`}
              >
                <Icon className="h-4 w-4" /> {t.label}
              </button>
            );
          })}
        </div>

        {/* Tab: Fleet */}
        {activeTab === 'fleet' && (
          <div className="space-y-4">
            <div className="flex justify-end">
              <button
                onClick={() => {
                  setEditingVehicle(null);
                  setVForm({ plate: '', vehicle_type: 'Caminhão', brand_model: '', year: '', current_km: '0', notes: '' });
                  setError('');
                  setVehicleModal(true);
                }}
                className="inline-flex items-center gap-2 rounded-lg bg-amber-500 px-4 py-2 text-sm font-semibold text-slate-950 hover:bg-amber-400 cursor-pointer"
              >
                <Plus className="h-4 w-4" /> Adicionar Veículo
              </button>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {vehicles.map((v) => (
                <div
                  key={v.id}
                  className={`rounded-xl border p-4 bg-white shadow-xs ${!v.active ? 'opacity-60 border-slate-200' : 'border-slate-200'}`}
                >
                  <div className="flex items-start justify-between">
                    <div>
                      <div className="flex items-center gap-2">
                        <span className="rounded bg-slate-900 px-2.5 py-0.5 font-mono text-sm font-bold text-white">
                          {v.plate}
                        </span>
                        <span className="rounded-full bg-amber-100 px-2.5 py-0.5 text-xs font-semibold text-amber-800">
                          {v.vehicle_type}
                        </span>
                        {!v.active && <span className="text-xs text-slate-500">(Inativo)</span>}
                      </div>
                      <h4 className="mt-2 font-semibold text-slate-900">{v.brand_model}</h4>
                      <p className="text-xs text-slate-500">
                        Ano: {v.year || '—'} • KM Atual: <strong>{formatKm(v.current_km)}</strong>
                      </p>
                      {v.notes && <p className="mt-1 text-xs text-slate-600">{v.notes}</p>}
                    </div>
                  </div>
                  <div className="mt-4 flex flex-wrap gap-2 border-t border-slate-100 pt-3">
                    <button
                      onClick={() => openVehicleHistory(v)}
                      className="inline-flex items-center gap-1 rounded-md border border-slate-200 px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-50 cursor-pointer"
                    >
                      <History className="h-3.5 w-3.5" /> Histórico
                    </button>
                    <button
                      onClick={() => {
                        setTransferVehicle(v);
                        setTransferToId('');
                        setTransferNotes('');
                        setError('');
                      }}
                      className="inline-flex items-center gap-1 rounded-md border border-slate-200 px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-50 cursor-pointer"
                    >
                      <ArrowRightLeft className="h-3.5 w-3.5" /> Transferir Empresa
                    </button>
                    <button
                      onClick={() => {
                        setEditingVehicle(v);
                        setVForm({
                          plate: v.plate,
                          vehicle_type: v.vehicle_type,
                          brand_model: v.brand_model,
                          year: v.year ? String(v.year) : '',
                          current_km: String(v.current_km),
                          notes: v.notes || '',
                        });
                        setError('');
                        setVehicleModal(true);
                      }}
                      className="inline-flex items-center gap-1 rounded-md border border-slate-200 px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-50 cursor-pointer"
                    >
                      <Edit2 className="h-3.5 w-3.5" /> Editar
                    </button>
                    <button
                      onClick={async () => {
                        await api(`/api/vehicles/${v.id}/toggle-active`, { method: 'PATCH' });
                        loadDetail(company.id);
                      }}
                      className="inline-flex items-center gap-1 rounded-md border border-slate-200 px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-50 cursor-pointer"
                    >
                      <Power className="h-3.5 w-3.5" /> {v.active ? 'Desativar' : 'Reativar'}
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* Tab: Contacts */}
        {activeTab === 'contacts' && (
          <div className="space-y-4">
            <div className="flex justify-end">
              <button
                onClick={() => {
                  setEditingContact(null);
                  setCtForm({ name: '', role_title: 'Gestor de Frota', phone: '', email: '', is_primary: false });
                  setError('');
                  setContactModal(true);
                }}
                className="inline-flex items-center gap-2 rounded-lg bg-amber-500 px-4 py-2 text-sm font-semibold text-slate-950 hover:bg-amber-400 cursor-pointer"
              >
                <Plus className="h-4 w-4" /> Adicionar Contato
              </button>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {contacts.map((ct) => {
                const wa = buildWhatsAppUrl(ct.phone, `Olá ${ct.name}, aqui é da oficina! Sobre a frota da ${company.trade_name}:`);
                return (
                  <div key={ct.id} className={`rounded-xl border bg-white p-4 ${!ct.active ? 'opacity-60' : ''}`}>
                    <div className="flex items-start justify-between">
                      <div>
                        <div className="flex items-center gap-2">
                          <h4 className="font-semibold text-slate-900">{ct.name}</h4>
                          {ct.is_primary === 1 && (
                            <span className="rounded-full bg-emerald-100 px-2 py-0.5 text-[11px] font-semibold text-emerald-800">
                              Principal
                            </span>
                          )}
                        </div>
                        <p className="text-xs font-medium text-amber-700">{ct.role_title}</p>
                        <p className="mt-1 text-xs text-slate-600">{ct.phone || '—'} • {ct.email || '—'}</p>
                      </div>
                    </div>
                    <div className="mt-3 flex gap-2 border-t border-slate-100 pt-3">
                      {wa && (
                        <a
                          href={wa}
                          target="_blank"
                          rel="noreferrer"
                          className="inline-flex items-center gap-1 rounded-md bg-emerald-600 px-2.5 py-1 text-xs font-medium text-white hover:bg-emerald-700"
                        >
                          <ExternalLink className="h-3.5 w-3.5" /> WhatsApp Web
                        </a>
                      )}
                      <button
                        onClick={() => {
                          setEditingContact(ct);
                          setCtForm({
                            name: ct.name,
                            role_title: ct.role_title,
                            phone: ct.phone,
                            email: ct.email,
                            is_primary: ct.is_primary === 1,
                          });
                          setContactModal(true);
                        }}
                        className="rounded-md border border-slate-200 px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-50 cursor-pointer"
                      >
                        Editar
                      </button>
                      <button
                        onClick={async () => {
                          await api(`/api/contacts/${ct.id}/toggle-active`, { method: 'PATCH' });
                          loadDetail(company.id);
                        }}
                        className="rounded-md border border-slate-200 px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-50 cursor-pointer"
                      >
                        {ct.active ? 'Desativar' : 'Reativar'}
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {/* Tab: Drivers */}
        {activeTab === 'drivers' && (
          <div className="space-y-4">
            <div className="flex justify-end">
              <button
                onClick={() => {
                  setEditingDriver(null);
                  setDForm({ name: '', cpf: '', cnh: '', phone: '' });
                  setError('');
                  setDriverModal(true);
                }}
                className="inline-flex items-center gap-2 rounded-lg bg-amber-500 px-4 py-2 text-sm font-semibold text-slate-950 hover:bg-amber-400 cursor-pointer"
              >
                <Plus className="h-4 w-4" /> Adicionar Motorista
              </button>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {drivers.map((d) => {
                const wa = buildWhatsAppUrl(d.phone, `Olá ${d.name}, aqui é da oficina!`);
                return (
                  <div key={d.id} className={`rounded-xl border bg-white p-4 ${!d.active ? 'opacity-60' : ''}`}>
                    <h4 className="font-semibold text-slate-900">{d.name}</h4>
                    <p className="text-xs text-slate-600 mt-1">
                      CPF: {d.cpf || '—'} • CNH: {d.cnh || '—'} • Tel: {d.phone || '—'}
                    </p>
                    <div className="mt-3 flex gap-2 border-t border-slate-100 pt-3">
                      {wa && (
                        <a
                          href={wa}
                          target="_blank"
                          rel="noreferrer"
                          className="inline-flex items-center gap-1 rounded-md bg-emerald-600 px-2.5 py-1 text-xs font-medium text-white hover:bg-emerald-700"
                        >
                          <ExternalLink className="h-3.5 w-3.5" /> WhatsApp
                        </a>
                      )}
                      <button
                        onClick={() => {
                          setEditingDriver(d);
                          setDForm({ name: d.name, cpf: d.cpf, cnh: d.cnh, phone: d.phone });
                          setDriverModal(true);
                        }}
                        className="rounded-md border border-slate-200 px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-50 cursor-pointer"
                      >
                        Editar
                      </button>
                      <button
                        onClick={async () => {
                          await api(`/api/drivers/${d.id}/toggle-active`, { method: 'PATCH' });
                          loadDetail(company.id);
                        }}
                        className="rounded-md border border-slate-200 px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-50 cursor-pointer"
                      >
                        {d.active ? 'Desativar' : 'Reativar'}
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {/* Tab: Timeline */}
        {activeTab === 'timeline' && (
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
            <form onSubmit={addTimeline} className="rounded-xl border border-slate-200 bg-white p-5 space-y-3 h-fit">
              <h4 className="font-semibold text-slate-900">Registrar Interação</h4>
              <div>
                <label className="block text-xs font-medium text-slate-600 mb-1">Canal / Tipo</label>
                <select
                  value={tlForm.event_type}
                  onChange={(e) => setTlForm({ ...tlForm, event_type: e.target.value as any })}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                >
                  <option value="LIGAÇÃO">Ligação</option>
                  <option value="WHATSAPP">Conversa de WhatsApp</option>
                  <option value="VISITA">Visita Presencial</option>
                  <option value="NOTA">Anotação Interna</option>
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-600 mb-1">Veículo (opcional)</label>
                <select
                  value={tlForm.vehicle_id}
                  onChange={(e) => setTlForm({ ...tlForm, vehicle_id: e.target.value })}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                >
                  <option value="">Geral da empresa</option>
                  {vehicles.map((v) => (
                    <option key={v.id} value={v.id}>{v.plate} — {v.brand_model}</option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-600 mb-1">Resumo</label>
                <input
                  type="text"
                  required
                  placeholder="Ex: Alinhamento sobre revisão"
                  value={tlForm.title}
                  onChange={(e) => setTlForm({ ...tlForm, title: e.target.value })}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-600 mb-1">Detalhes</label>
                <textarea
                  rows={3}
                  value={tlForm.description}
                  onChange={(e) => setTlForm({ ...tlForm, description: e.target.value })}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                />
              </div>
              <button
                type="submit"
                className="w-full rounded-lg bg-slate-900 py-2 text-sm font-semibold text-white hover:bg-slate-800 cursor-pointer"
              >
                Registrar na Linha do Tempo
              </button>
            </form>

            <div className="lg:col-span-2 space-y-3">
              {timeline.map((ev) => (
                <div key={ev.id} className="rounded-xl border border-slate-200 bg-white p-4">
                  <div className="flex items-center justify-between gap-2">
                    <span className="inline-flex items-center gap-1.5 rounded-full bg-slate-100 px-2.5 py-0.5 text-xs font-semibold text-slate-700">
                      {ev.event_type === 'LIGAÇÃO' && <Phone className="h-3 w-3" />}
                      {ev.event_type === 'WHATSAPP' && <MessageSquare className="h-3 w-3 text-emerald-600" />}
                      {ev.event_type === 'VISITA' && <MapPin className="h-3 w-3 text-amber-600" />}
                      {ev.event_type}
                    </span>
                    <span className="text-xs text-slate-400">
                      {formatDateTime(ev.created_at)} {ev.user_name ? `• ${ev.user_name}` : ''}
                    </span>
                  </div>
                  <h5 className="mt-2 font-semibold text-slate-900 text-sm">
                    {ev.title} {ev.plate && <span className="ml-1 font-mono text-xs text-slate-500">[{ev.plate}]</span>}
                  </h5>
                  {ev.description && <p className="mt-1 text-sm text-slate-600">{ev.description}</p>}
                </div>
              ))}
            </div>
          </div>
        )}

        {/* Tab: Docs (Quotes & OS) */}
        {activeTab === 'docs' && (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            <div className="rounded-xl border border-slate-200 bg-white p-4">
              <h4 className="font-semibold text-slate-900 mb-3">Orçamentos ({quotes.length})</h4>
              <div className="space-y-2">
                {quotes.map((q) => (
                  <div key={q.id} className="flex items-center justify-between rounded-lg border border-slate-100 p-3 text-sm">
                    <div>
                      <div className="font-semibold text-slate-900">{q.code} — {q.plate}</div>
                      <div className="text-xs text-slate-500">{q.stage}</div>
                    </div>
                    <div className="font-semibold text-slate-800">{formatCurrency(q.total)}</div>
                  </div>
                ))}
              </div>
            </div>
            <div className="rounded-xl border border-slate-200 bg-white p-4">
              <h4 className="font-semibold text-slate-900 mb-3">Ordens de Serviço ({serviceOrders.length})</h4>
              <div className="space-y-2">
                {serviceOrders.map((so) => (
                  <div key={so.id} className="flex items-center justify-between rounded-lg border border-slate-100 p-3 text-sm">
                    <div>
                      <div className="font-semibold text-slate-900">{so.code} — {so.plate}</div>
                      <div className="text-xs text-slate-500">{so.stage} • Entrada: {formatKm(so.entry_km)}</div>
                    </div>
                    <div className="font-semibold text-slate-800">{formatCurrency(so.total)}</div>
                  </div>
                ))}
              </div>
            </div>
          </div>
        )}

        {/* Sub-modals for Detail */}
        {contactModal && (
          <Modal title={editingContact ? 'Editar Contato' : 'Novo Contato da Empresa'} onClose={() => setContactModal(false)} maxWidth="max-w-md">
            <form onSubmit={saveContact} className="space-y-3">
              {error && <div className="rounded bg-red-50 p-2 text-sm text-red-700">{error}</div>}
              <input required placeholder="Nome" value={ctForm.name} onChange={(e) => setCtForm({ ...ctForm, name: e.target.value })} className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm" />
              <input required placeholder="Cargo (ex: Gestor de Frota, Financeiro)" value={ctForm.role_title} onChange={(e) => setCtForm({ ...ctForm, role_title: e.target.value })} className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm" />
              <input placeholder="Telefone / WhatsApp" value={ctForm.phone} onChange={(e) => setCtForm({ ...ctForm, phone: e.target.value })} className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm" />
              <input type="email" placeholder="E-mail" value={ctForm.email} onChange={(e) => setCtForm({ ...ctForm, email: e.target.value })} className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm" />
              <label className="flex items-center gap-2 text-sm text-slate-700">
                <input type="checkbox" checked={ctForm.is_primary} onChange={(e) => setCtForm({ ...ctForm, is_primary: e.target.checked })} />
                Contato principal
              </label>
              <div className="flex justify-end gap-2 pt-2">
                <button type="button" onClick={() => setContactModal(false)} className="rounded-lg border px-4 py-2 text-sm">Cancelar</button>
                <button type="submit" className="rounded-lg bg-slate-900 px-4 py-2 text-sm font-semibold text-white cursor-pointer">Salvar</button>
              </div>
            </form>
          </Modal>
        )}

        {driverModal && (
          <Modal title={editingDriver ? 'Editar Motorista' : 'Novo Motorista'} onClose={() => setDriverModal(false)} maxWidth="max-w-md">
            <form onSubmit={saveDriver} className="space-y-3">
              {error && <div className="rounded bg-red-50 p-2 text-sm text-red-700">{error}</div>}
              <input required placeholder="Nome completo" value={dForm.name} onChange={(e) => setDForm({ ...dForm, name: e.target.value })} className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm" />
              <input placeholder="CPF" value={dForm.cpf} onChange={(e) => setDForm({ ...dForm, cpf: e.target.value })} className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm" />
              <input placeholder="CNH / Categoria" value={dForm.cnh} onChange={(e) => setDForm({ ...dForm, cnh: e.target.value })} className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm" />
              <input placeholder="Telefone / WhatsApp" value={dForm.phone} onChange={(e) => setDForm({ ...dForm, phone: e.target.value })} className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm" />
              <div className="flex justify-end gap-2 pt-2">
                <button type="button" onClick={() => setDriverModal(false)} className="rounded-lg border px-4 py-2 text-sm">Cancelar</button>
                <button type="submit" className="rounded-lg bg-slate-900 px-4 py-2 text-sm font-semibold text-white cursor-pointer">Salvar</button>
              </div>
            </form>
          </Modal>
        )}

        {vehicleModal && (
          <Modal title={editingVehicle ? 'Editar Veículo' : 'Novo Veículo na Frota'} onClose={() => setVehicleModal(false)} maxWidth="max-w-md">
            <form onSubmit={saveVehicle} className="space-y-3">
              {error && <div className="rounded bg-red-50 p-2 text-sm text-red-700">{error}</div>}
              <input required placeholder="Placa (ex: ABC1D23)" value={vForm.plate} onChange={(e) => setVForm({ ...vForm, plate: e.target.value.toUpperCase() })} className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm font-mono uppercase" />
              <select value={vForm.vehicle_type} onChange={(e) => setVForm({ ...vForm, vehicle_type: e.target.value as VehicleType })} className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm">
                <option value="Caminhão">Caminhão</option>
                <option value="Carreta">Carreta</option>
                <option value="Ônibus">Ônibus</option>
              </select>
              <input required placeholder="Marca / Modelo (ex: Volvo FH 540)" value={vForm.brand_model} onChange={(e) => setVForm({ ...vForm, brand_model: e.target.value })} className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm" />
              <div className="grid grid-cols-2 gap-3">
                <input type="number" placeholder="Ano" value={vForm.year} onChange={(e) => setVForm({ ...vForm, year: e.target.value })} className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm" />
                <input type="number" required placeholder="KM Atual" value={vForm.current_km} onChange={(e) => setVForm({ ...vForm, current_km: e.target.value })} className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm" />
              </div>
              <textarea rows={2} placeholder="Observações técnicas" value={vForm.notes} onChange={(e) => setVForm({ ...vForm, notes: e.target.value })} className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm" />
              <div className="flex justify-end gap-2 pt-2">
                <button type="button" onClick={() => setVehicleModal(false)} className="rounded-lg border px-4 py-2 text-sm">Cancelar</button>
                <button type="submit" className="rounded-lg bg-slate-900 px-4 py-2 text-sm font-semibold text-white cursor-pointer">Salvar</button>
              </div>
            </form>
          </Modal>
        )}

        {transferVehicle && (
          <Modal title={`Transferir Veículo ${transferVehicle.plate}`} onClose={() => setTransferVehicle(null)} maxWidth="max-w-md">
            <form onSubmit={submitTransfer} className="space-y-4">
              {error && <div className="rounded bg-red-50 p-2 text-sm text-red-700">{error}</div>}
              <p className="text-sm text-slate-600">
                O veículo <strong>{transferVehicle.plate} ({transferVehicle.brand_model})</strong> será transferido para outra transportadora <strong>preservando todo o histórico</strong> de orçamentos e ordens de serviço.
              </p>
              <div>
                <label className="block text-sm font-medium text-slate-700 mb-1">Transportadora de Destino</label>
                <select
                  required
                  value={transferToId}
                  onChange={(e) => setTransferToId(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                >
                  <option value="">Selecione...</option>
                  {companies
                    .filter((c) => c.active && c.id !== company.id)
                    .map((c) => (
                      <option key={c.id} value={c.id}>{c.trade_name} ({formatCnpj(c.cnpj)})</option>
                    ))}
                </select>
              </div>
              <div>
                <label className="block text-sm font-medium text-slate-700 mb-1">Motivo / Observação</label>
                <input
                  placeholder="Ex: Veículo vendido entre frotas"
                  value={transferNotes}
                  onChange={(e) => setTransferNotes(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                />
              </div>
              <div className="flex justify-end gap-2">
                <button type="button" onClick={() => setTransferVehicle(null)} className="rounded-lg border px-4 py-2 text-sm">Cancelar</button>
                <button type="submit" className="rounded-lg bg-slate-900 px-4 py-2 text-sm font-semibold text-white cursor-pointer">Confirmar Transferência</button>
              </div>
            </form>
          </Modal>
        )}

        {vehicleHistory && (
          <Modal title={`Histórico Completo — ${vehicleHistory.vehicle.plate}`} onClose={() => setVehicleHistory(null)}>
            <div className="space-y-5 text-sm">
              <div className="rounded-lg bg-slate-50 p-3 border border-slate-200">
                <strong>{vehicleHistory.vehicle.vehicle_type} {vehicleHistory.vehicle.brand_model}</strong> • Empresa atual: <strong>{vehicleHistory.vehicle.company_name}</strong> • KM: <strong>{formatKm(vehicleHistory.vehicle.current_km)}</strong>
              </div>
              <div>
                <h5 className="font-semibold text-slate-900 mb-2">Transferências de Empresa</h5>
                {vehicleHistory.transfers.length === 0 ? (
                  <p className="text-slate-400">Nenhuma transferência registrada.</p>
                ) : (
                  <div className="space-y-2">
                    {vehicleHistory.transfers.map((t) => (
                      <div key={t.id} className="rounded border border-slate-200 p-2.5">
                        <div><strong>{t.from_company_name}</strong> → <strong>{t.to_company_name}</strong></div>
                        <div className="text-xs text-slate-500">{formatDateTime(t.transferred_at)} {t.notes ? `• ${t.notes}` : ''}</div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
              <div>
                <h5 className="font-semibold text-slate-900 mb-2">Ordens de Serviço ({vehicleHistory.serviceOrders.length})</h5>
                {vehicleHistory.serviceOrders.length === 0 ? (
                  <p className="text-slate-400">Nenhuma OS registrada.</p>
                ) : (
                  <div className="space-y-2">
                    {vehicleHistory.serviceOrders.map((so) => (
                      <div key={so.id} className="flex justify-between rounded border border-slate-200 p-2.5">
                        <div>
                          <strong>{so.code}</strong> ({so.stage}) • {so.company_name}
                          <div className="text-xs text-slate-500">Entrada: {formatKm(so.entry_km)} • {formatDateTime(so.created_at)}</div>
                        </div>
                        <div className="font-semibold">{formatCurrency(so.total)}</div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          </Modal>
        )}
      </div>
    );
  }

  // COMPANIES LIST VIEW
  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="text-2xl font-bold text-slate-900">Transportadoras & Frotas</h2>
          <p className="text-sm text-slate-500">
            Cadastro de empresas com CNPJ único, contatos, motoristas e veículos pesados.
          </p>
        </div>
        <button
          onClick={openNewCompany}
          className="inline-flex items-center gap-2 rounded-lg bg-slate-900 px-4 py-2 text-sm font-semibold text-white hover:bg-slate-800 cursor-pointer"
        >
          <Plus className="h-4 w-4" /> Nova Transportadora
        </button>
      </div>

      <div className="flex flex-wrap items-center gap-4">
        <div className="relative flex-1 min-w-[260px]">
          <Search className="absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
          <input
            type="text"
            placeholder="Filtrar por nome, CNPJ ou placa..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="w-full rounded-lg border border-slate-300 bg-white pl-9 pr-3 py-2 text-sm"
          />
        </div>
        <label className="flex items-center gap-2 text-sm text-slate-600 cursor-pointer">
          <input
            type="checkbox"
            checked={includeInactive}
            onChange={(e) => setIncludeInactive(e.target.checked)}
          />
          Mostrar desativadas
        </label>
      </div>

      {loading ? (
        <div className="py-12 text-center text-slate-400">Carregando transportadoras...</div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {companies.map((c) => (
            <div
              key={c.id}
              onClick={() => onSelectCompany(c.id)}
              className={`rounded-xl border bg-white p-5 shadow-xs hover:border-amber-400 hover:shadow-md transition cursor-pointer ${
                !c.active ? 'opacity-60 border-slate-200' : 'border-slate-200'
              }`}
            >
              <div className="flex items-start justify-between">
                <div className="flex items-center gap-2.5">
                  <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-slate-100 text-slate-700">
                    <Building2 className="h-5 w-5" />
                  </div>
                  <div>
                    <h3 className="font-semibold text-slate-900">{c.trade_name}</h3>
                    <p className="text-xs font-mono text-slate-500">{formatCnpj(c.cnpj)}</p>
                  </div>
                </div>
                {!c.active && (
                  <span className="rounded-full bg-slate-200 px-2 py-0.5 text-[11px] font-medium text-slate-700">
                    Inativa
                  </span>
                )}
              </div>
              <p className="mt-3 text-xs text-slate-500 line-clamp-1">{c.legal_name}</p>
              <div className="mt-4 flex items-center gap-4 border-t border-slate-100 pt-3 text-xs text-slate-600">
                <span className="inline-flex items-center gap-1"><Truck className="h-3.5 w-3.5 text-amber-600" /> {c.vehicle_count || 0} veículos</span>
                <span className="inline-flex items-center gap-1"><Users className="h-3.5 w-3.5 text-sky-600" /> {c.contact_count || 0} contatos</span>
                <span className="inline-flex items-center gap-1"><UserCheck className="h-3.5 w-3.5 text-emerald-600" /> {c.driver_count || 0} motoristas</span>
              </div>
            </div>
          ))}
        </div>
      )}

      {companyModal && (
        <Modal title={editingCompany ? 'Editar Transportadora' : 'Nova Transportadora'} onClose={() => setCompanyModal(false)}>
          <form onSubmit={saveCompany} className="space-y-4">
            {error && <div className="rounded-lg bg-red-50 p-3 text-sm text-red-700">{error}</div>}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-sm font-medium text-slate-700 mb-1">Nome Fantasia *</label>
                <input required value={cForm.trade_name} onChange={(e) => setCForm({ ...cForm, trade_name: e.target.value })} className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm" />
              </div>
              <div>
                <label className="block text-sm font-medium text-slate-700 mb-1">CNPJ (único) *</label>
                <input required placeholder="00.000.000/0001-00" value={cForm.cnpj} onChange={(e) => setCForm({ ...cForm, cnpj: e.target.value })} className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm font-mono" />
              </div>
            </div>
            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1">Razão Social *</label>
              <input required value={cForm.legal_name} onChange={(e) => setCForm({ ...cForm, legal_name: e.target.value })} className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm" />
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-sm font-medium text-slate-700 mb-1">Telefone</label>
                <input value={cForm.phone} onChange={(e) => setCForm({ ...cForm, phone: e.target.value })} className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm" />
              </div>
              <div>
                <label className="block text-sm font-medium text-slate-700 mb-1">E-mail</label>
                <input type="email" value={cForm.email} onChange={(e) => setCForm({ ...cForm, email: e.target.value })} className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm" />
              </div>
            </div>
            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1">Endereço</label>
              <input value={cForm.address} onChange={(e) => setCForm({ ...cForm, address: e.target.value })} className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm" />
            </div>
            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1">Observações Comerciais</label>
              <textarea rows={2} value={cForm.notes} onChange={(e) => setCForm({ ...cForm, notes: e.target.value })} className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm" />
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button type="button" onClick={() => setCompanyModal(false)} className="rounded-lg border border-slate-300 px-4 py-2 text-sm">Cancelar</button>
              <button type="submit" className="rounded-lg bg-slate-900 px-4 py-2 text-sm font-semibold text-white cursor-pointer">Salvar Transportadora</button>
            </div>
          </form>
        </Modal>
      )}
    </div>
  );
}
