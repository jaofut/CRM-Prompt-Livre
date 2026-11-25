import React, { useEffect, useState } from 'react';
import { CalendarClock, CheckCircle2, Clock, ExternalLink, Plus, Wrench } from 'lucide-react';
import { api } from '../api';
import { Company, FollowUp, Vehicle } from '../types';
import { buildWhatsAppUrl, formatDate, formatKm, todayIso } from '../utils/format';
import { Modal } from './Modal';

export function AgendaView() {
  const [items, setItems] = useState<FollowUp[]>([]);
  const [filter, setFilter] = useState<'today' | 'pending' | 'completed'>('today');
  const [loading, setLoading] = useState(true);

  const [newModal, setNewModal] = useState(false);
  const [companies, setCompanies] = useState<Company[]>([]);
  const [vehicles, setVehicles] = useState<Vehicle[]>([]);
  const [form, setForm] = useState({
    company_id: '',
    vehicle_id: '',
    kind: 'FOLLOW_UP' as 'FOLLOW_UP' | 'PREVENTIVA',
    title: '',
    description: '',
    due_date: todayIso(),
    predicted_km: '',
  });

  const [rescheduleItem, setRescheduleItem] = useState<FollowUp | null>(null);
  const [newDate, setNewDate] = useState('');
  const [rescheduleNotes, setRescheduleNotes] = useState('');

  async function load() {
    setLoading(true);
    try {
      setItems(await api<FollowUp[]>(`/api/follow-ups?filter=${filter}`));
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    load();
  }, [filter]);

  async function openNew() {
    const [comps, vehs] = await Promise.all([api<Company[]>('/api/companies'), api<Vehicle[]>('/api/vehicles')]);
    setCompanies(comps);
    setVehicles(vehs);
    setForm({
      company_id: comps[0] ? String(comps[0].id) : '',
      vehicle_id: '',
      kind: 'FOLLOW_UP',
      title: '',
      description: '',
      due_date: todayIso(),
      predicted_km: '',
    });
    setNewModal(true);
  }

  async function createFollowUp(e: React.FormEvent) {
    e.preventDefault();
    await api('/api/follow-ups', {
      method: 'POST',
      body: JSON.stringify({
        ...form,
        company_id: Number(form.company_id),
        vehicle_id: form.vehicle_id ? Number(form.vehicle_id) : null,
        predicted_km: form.predicted_km ? Number(form.predicted_km) : null,
      }),
    });
    setNewModal(false);
    load();
  }

  async function markComplete(item: FollowUp) {
    const notes = window.prompt('Observação do contato realizado (opcional):', 'Contato realizado com sucesso.');
    if (notes === null) return;
    await api(`/api/follow-ups/${item.id}/complete`, {
      method: 'PATCH',
      body: JSON.stringify({ completion_notes: notes }),
    });
    load();
  }

  async function submitReschedule(e: React.FormEvent) {
    e.preventDefault();
    if (!rescheduleItem) return;
    await api(`/api/follow-ups/${rescheduleItem.id}/reschedule`, {
      method: 'PATCH',
      body: JSON.stringify({ due_date: newDate, notes: rescheduleNotes }),
    });
    setRescheduleItem(null);
    load();
  }

  const today = todayIso();

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="text-2xl font-bold text-slate-900">Agenda Diária: Follow-ups & Preventivas</h2>
          <p className="text-sm text-slate-500">
            Lista diária de retornos comerciais e lembretes de manutenção preventiva para contato ativo.
          </p>
        </div>
        <button
          onClick={openNew}
          className="inline-flex items-center gap-2 rounded-lg bg-slate-900 px-4 py-2 text-sm font-semibold text-white hover:bg-slate-800 cursor-pointer"
        >
          <Plus className="h-4 w-4" /> Agendar Follow-up
        </button>
      </div>

      <div className="flex gap-2">
        {[
          { id: 'today', label: 'Para Hoje / Atrasados' },
          { id: 'pending', label: 'Todos Pendentes' },
          { id: 'completed', label: 'Concluídos' },
        ].map((tab) => (
          <button
            key={tab.id}
            onClick={() => setFilter(tab.id as any)}
            className={`rounded-lg px-4 py-2 text-sm font-medium cursor-pointer ${
              filter === tab.id ? 'bg-slate-900 text-white' : 'bg-white border border-slate-200 text-slate-700 hover:bg-slate-50'
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {loading ? (
        <div className="py-12 text-center text-slate-400">Carregando agenda...</div>
      ) : items.length === 0 ? (
        <div className="rounded-xl border border-dashed border-slate-300 bg-white p-12 text-center text-slate-500">
          Nenhum item nesta visualização.
        </div>
      ) : (
        <div className="space-y-3">
          {items.map((item) => {
            const isOverdue = item.status === 'PENDENTE' && item.due_date < today;
            const phone = item.primary_contact_phone || item.company_phone || '';
            const wa = buildWhatsAppUrl(
              phone,
              `Olá ${item.primary_contact_name || ''}, aqui é da oficina! Contato sobre: ${item.title}${item.plate ? ` (Placa ${item.plate})` : ''}.`
            );
            return (
              <div
                key={item.id}
                className={`flex flex-wrap items-center justify-between gap-4 rounded-xl border bg-white p-4 shadow-xs ${
                  isOverdue ? 'border-red-300 bg-red-50/30' : 'border-slate-200'
                }`}
              >
                <div className="space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span
                      className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-xs font-semibold ${
                        item.kind === 'PREVENTIVA'
                          ? 'bg-amber-100 text-amber-800'
                          : 'bg-sky-100 text-sky-800'
                      }`}
                    >
                      {item.kind === 'PREVENTIVA' ? <Wrench className="h-3 w-3" /> : <CalendarClock className="h-3 w-3" />}
                      {item.kind === 'PREVENTIVA' ? 'Preventiva' : 'Follow-up'}
                    </span>
                    <span className={`text-xs font-semibold ${isOverdue ? 'text-red-600' : 'text-slate-500'}`}>
                      Data: {formatDate(item.due_date)} {isOverdue && '(Atrasado)'}
                    </span>
                    {item.predicted_km && (
                      <span className="text-xs text-slate-500">• KM Previsto: {formatKm(item.predicted_km)}</span>
                    )}
                  </div>
                  <h4 className="font-semibold text-slate-900">{item.title}</h4>
                  <p className="text-sm text-slate-600">
                    <strong>{item.company_name}</strong>
                    {item.plate && ` • Veículo ${item.plate} (${item.brand_model})`}
                  </p>
                  {item.description && <p className="text-xs text-slate-500">{item.description}</p>}
                  {item.completion_notes && (
                    <p className="text-xs text-emerald-700 font-medium">Conclusão: {item.completion_notes}</p>
                  )}
                </div>

                {item.status === 'PENDENTE' && (
                  <div className="flex flex-wrap items-center gap-2">
                    {wa && (
                      <a
                        href={wa}
                        target="_blank"
                        rel="noreferrer"
                        className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-emerald-700"
                      >
                        <ExternalLink className="h-3.5 w-3.5" /> WhatsApp Web
                      </a>
                    )}
                    <button
                      onClick={() => {
                        setRescheduleItem(item);
                        setNewDate(item.due_date);
                        setRescheduleNotes('');
                      }}
                      className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 cursor-pointer"
                    >
                      <Clock className="h-3.5 w-3.5" /> Reagendar
                    </button>
                    <button
                      onClick={() => markComplete(item)}
                      className="inline-flex items-center gap-1.5 rounded-lg bg-slate-900 px-3 py-1.5 text-xs font-semibold text-white hover:bg-slate-800 cursor-pointer"
                    >
                      <CheckCircle2 className="h-3.5 w-3.5" /> Concluir
                    </button>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}

      {newModal && (
        <Modal title="Agendar Follow-up / Preventiva" onClose={() => setNewModal(false)} maxWidth="max-w-md">
          <form onSubmit={createFollowUp} className="space-y-3">
            <div>
              <label className="block text-xs font-medium text-slate-600 mb-1">Tipo</label>
              <select
                value={form.kind}
                onChange={(e) => setForm({ ...form, kind: e.target.value as any })}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              >
                <option value="FOLLOW_UP">Follow-up Comercial</option>
                <option value="PREVENTIVA">Manutenção Preventiva</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-600 mb-1">Transportadora</label>
              <select
                required
                value={form.company_id}
                onChange={(e) => setForm({ ...form, company_id: e.target.value, vehicle_id: '' })}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              >
                {companies.map((c) => (
                  <option key={c.id} value={c.id}>{c.trade_name}</option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-600 mb-1">Veículo (opcional)</label>
              <select
                value={form.vehicle_id}
                onChange={(e) => setForm({ ...form, vehicle_id: e.target.value })}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              >
                <option value="">Geral</option>
                {vehicles
                  .filter((v) => String(v.company_id) === form.company_id)
                  .map((v) => (
                    <option key={v.id} value={v.id}>{v.plate} — {v.brand_model}</option>
                  ))}
              </select>
            </div>
            <input
              required
              placeholder="Título do lembrete"
              value={form.title}
              onChange={(e) => setForm({ ...form, title: e.target.value })}
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
            />
            <textarea
              rows={2}
              placeholder="Observações"
              value={form.description}
              onChange={(e) => setForm({ ...form, description: e.target.value })}
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
            />
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-medium text-slate-600 mb-1">Data</label>
                <input
                  type="date"
                  required
                  value={form.due_date}
                  onChange={(e) => setForm({ ...form, due_date: e.target.value })}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-600 mb-1">KM Previsto (opcional)</label>
                <input
                  type="number"
                  value={form.predicted_km}
                  onChange={(e) => setForm({ ...form, predicted_km: e.target.value })}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                />
              </div>
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button type="button" onClick={() => setNewModal(false)} className="rounded-lg border px-4 py-2 text-sm">Cancelar</button>
              <button type="submit" className="rounded-lg bg-slate-900 px-4 py-2 text-sm font-semibold text-white cursor-pointer">Agendar</button>
            </div>
          </form>
        </Modal>
      )}

      {rescheduleItem && (
        <Modal title="Reagendar Contato" onClose={() => setRescheduleItem(null)} maxWidth="max-w-sm">
          <form onSubmit={submitReschedule} className="space-y-3">
            <p className="text-sm text-slate-600">{rescheduleItem.title}</p>
            <div>
              <label className="block text-xs font-medium text-slate-600 mb-1">Nova Data</label>
              <input
                type="date"
                required
                value={newDate}
                onChange={(e) => setNewDate(e.target.value)}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
            <input
              placeholder="Motivo do reagendamento (opcional)"
              value={rescheduleNotes}
              onChange={(e) => setRescheduleNotes(e.target.value)}
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
            />
            <div className="flex justify-end gap-2 pt-2">
              <button type="button" onClick={() => setRescheduleItem(null)} className="rounded-lg border px-4 py-2 text-sm">Cancelar</button>
              <button type="submit" className="rounded-lg bg-slate-900 px-4 py-2 text-sm font-semibold text-white cursor-pointer">Salvar</button>
            </div>
          </form>
        </Modal>
      )}
    </div>
  );
}
