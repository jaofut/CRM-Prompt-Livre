import React, { useEffect, useState } from 'react';
import {
  Plus, FileDown, ExternalLink, Wrench, AlertTriangle, Trash2, Edit2, ArrowRight
} from 'lucide-react';
import { api, ApiError } from '../api';
import { Company, Contact, Driver, LineItem, Quote, QuoteStage, Vehicle } from '../types';
import { buildWhatsAppUrl, formatCurrency, formatKm } from '../utils/format';
import { generateQuotePdf } from '../utils/pdf';
import { Modal } from './Modal';

const STAGES: { key: QuoteStage; color: string; bg: string }[] = [
  { key: 'Rascunho', color: 'text-slate-700', bg: 'bg-slate-100 border-slate-200' },
  { key: 'Enviado', color: 'text-sky-800', bg: 'bg-sky-50 border-sky-200' },
  { key: 'Em Negociação', color: 'text-amber-800', bg: 'bg-amber-50 border-amber-200' },
  { key: 'Aprovado', color: 'text-emerald-800', bg: 'bg-emerald-50 border-emerald-200' },
  { key: 'Recusado', color: 'text-red-800', bg: 'bg-red-50 border-red-200' },
];

const REFUSAL_REASONS = [
  'Preço acima do orçamento',
  'Prazo de execução longo',
  'Fechou com concorrência',
  'Sem verba no momento',
  'Veículo vendido / desmobilizado',
  'Outro motivo',
];

export function QuotesView({ onConvertedToOs }: { onConvertedToOs: () => void }) {
  const [quotes, setQuotes] = useState<Quote[]>([]);
  const [loading, setLoading] = useState(true);

  // Create / Edit modal
  const [modalOpen, setModalOpen] = useState(false);
  const [editingQuote, setEditingQuote] = useState<Quote | null>(null);
  const [companies, setCompanies] = useState<Company[]>([]);
  const [vehicles, setVehicles] = useState<Vehicle[]>([]);
  const [contacts, setContacts] = useState<Contact[]>([]);

  const [companyId, setCompanyId] = useState('');
  const [vehicleId, setVehicleId] = useState('');
  const [contactId, setContactId] = useState('');
  const [discountType, setDiscountType] = useState<'FIXED' | 'PERCENT'>('FIXED');
  const [discountValue, setDiscountValue] = useState('0');
  const [validUntil, setValidUntil] = useState('');
  const [notes, setNotes] = useState('');
  const [items, setItems] = useState<LineItem[]>([
    { item_type: 'SERVIÇO', description: '', quantity: 1, unit_price: 0 },
  ]);
  const [error, setError] = useState('');

  // Refusal modal
  const [refusalQuote, setRefusalQuote] = useState<Quote | null>(null);
  const [refusalReason, setRefusalReason] = useState(REFUSAL_REASONS[0]);
  const [refusalNotes, setRefusalNotes] = useState('');

  // Convert to OS modal
  const [convertQuote, setConvertQuote] = useState<Quote | null>(null);
  const [companyDrivers, setCompanyDrivers] = useState<Driver[]>([]);
  const [entryKm, setEntryKm] = useState('');
  const [entryDriver, setEntryDriver] = useState('');
  const [entryDamage, setEntryDamage] = useState('');
  const [kmWarning, setKmWarning] = useState<{ lastKm: number } | null>(null);
  const [kmAck, setKmAck] = useState(false);

  async function load() {
    setLoading(true);
    try {
      setQuotes(await api<Quote[]>('/api/quotes'));
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    load();
  }, []);

  async function loadCompanySubdata(cId: string) {
    if (!cId) return;
    const detail = await api<{ contacts: Contact[]; vehicles: Vehicle[] }>(`/api/companies/${cId}`);
    setContacts(detail.contacts.filter((c) => c.active));
    setVehicles(detail.vehicles.filter((v) => v.active));
  }

  async function openNew() {
    const comps = await api<Company[]>('/api/companies');
    setCompanies(comps);
    setEditingQuote(null);
    const firstId = comps[0] ? String(comps[0].id) : '';
    setCompanyId(firstId);
    if (firstId) await loadCompanySubdata(firstId);
    setVehicleId('');
    setContactId('');
    setDiscountType('FIXED');
    setDiscountValue('0');
    setValidUntil('');
    setNotes('');
    setItems([{ item_type: 'SERVIÇO', description: '', quantity: 1, unit_price: 0 }]);
    setError('');
    setModalOpen(true);
  }

  async function openEdit(q: Quote) {
    const comps = await api<Company[]>('/api/companies');
    setCompanies(comps);
    setEditingQuote(q);
    const cId = String(q.company_id);
    setCompanyId(cId);
    await loadCompanySubdata(cId);
    setVehicleId(String(q.vehicle_id));
    setContactId(q.contact_id ? String(q.contact_id) : '');
    setDiscountType(q.discount_type);
    setDiscountValue(String(q.discount_value));
    setValidUntil(q.valid_until || '');
    setNotes(q.notes || '');
    setItems(
      q.items.length > 0
        ? q.items.map((i) => ({ ...i }))
        : [{ item_type: 'SERVIÇO', description: '', quantity: 1, unit_price: 0 }]
    );
    setError('');
    setModalOpen(true);
  }

  async function saveQuote(e: React.FormEvent) {
    e.preventDefault();
    setError('');
    try {
      const payload = {
        company_id: Number(companyId),
        vehicle_id: Number(vehicleId),
        contact_id: contactId ? Number(contactId) : null,
        discount_type: discountType,
        discount_value: Number(discountValue) || 0,
        valid_until: validUntil,
        notes,
        items: items.filter((i) => i.description.trim()),
      };
      if (editingQuote) {
        await api(`/api/quotes/${editingQuote.id}`, { method: 'PUT', body: JSON.stringify(payload) });
      } else {
        await api('/api/quotes', { method: 'POST', body: JSON.stringify(payload) });
      }
      setModalOpen(false);
      load();
    } catch (err: any) {
      setError(err.message);
    }
  }

  async function moveStage(q: Quote, nextStage: QuoteStage) {
    if (nextStage === 'Recusado') {
      setRefusalQuote(q);
      setRefusalReason(REFUSAL_REASONS[0]);
      setRefusalNotes('');
      return;
    }
    await api(`/api/quotes/${q.id}/stage`, {
      method: 'PATCH',
      body: JSON.stringify({ stage: nextStage }),
    });
    load();
  }

  async function submitRefusal(e: React.FormEvent) {
    e.preventDefault();
    if (!refusalQuote) return;
    await api(`/api/quotes/${refusalQuote.id}/stage`, {
      method: 'PATCH',
      body: JSON.stringify({
        stage: 'Recusado',
        refusal_reason: refusalReason,
        refusal_notes: refusalNotes,
      }),
    });
    setRefusalQuote(null);
    load();
  }

  async function openConvertModal(q: Quote) {
    const detail = await api<{ drivers: Driver[] }>(`/api/companies/${q.company_id}`);
    setCompanyDrivers(detail.drivers.filter((d) => d.active));
    setConvertQuote(q);
    setEntryKm(String(q.current_km || ''));
    setEntryDriver(detail.drivers[0]?.name || '');
    setEntryDamage('');
    setKmWarning(null);
    setKmAck(false);
    setError('');
  }

  async function submitConvert(e: React.FormEvent) {
    e.preventDefault();
    if (!convertQuote) return;
    setError('');
    try {
      await api(`/api/quotes/${convertQuote.id}/convert-to-os`, {
        method: 'POST',
        body: JSON.stringify({
          entry_km: Number(entryKm),
          km_alert_acknowledged: kmAck,
          entry_driver_name: entryDriver,
          entry_damage_notes: entryDamage,
        }),
      });
      setConvertQuote(null);
      load();
      onConvertedToOs();
    } catch (err: any) {
      if (err instanceof ApiError && err.data?.code === 'KM_LOWER_THAN_LAST') {
        setKmWarning({ lastKm: err.data.last_km });
      } else {
        setError(err.message);
      }
    }
  }

  const subtotal = items.reduce((acc, it) => acc + (Number(it.quantity) || 0) * (Number(it.unit_price) || 0), 0);
  const discNum = Number(discountValue) || 0;
  const totalPreview = Math.max(
    0,
    discountType === 'PERCENT' ? subtotal * (1 - Math.min(100, discNum) / 100) : subtotal - Math.min(subtotal, discNum)
  );

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="text-2xl font-bold text-slate-900">Funil de Orçamentos</h2>
          <p className="text-sm text-slate-500">
            Monte orçamentos com peças, serviços e desconto, gere PDF, envie via WhatsApp Web e converta em OS com 1 clique.
          </p>
        </div>
        <button
          onClick={openNew}
          className="inline-flex items-center gap-2 rounded-lg bg-slate-900 px-4 py-2 text-sm font-semibold text-white hover:bg-slate-800 cursor-pointer"
        >
          <Plus className="h-4 w-4" /> Novo Orçamento
        </button>
      </div>

      {loading ? (
        <div className="py-12 text-center text-slate-400">Carregando funil...</div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-3 xl:grid-cols-5 gap-4 items-start">
          {STAGES.map((st) => {
            const colQuotes = quotes.filter((q) => q.stage === st.key);
            const colTotal = colQuotes.reduce((s, q) => s + q.total, 0);
            return (
              <div key={st.key} className={`rounded-xl border p-3 ${st.bg} min-h-[420px] flex flex-col gap-3`}>
                <div className="flex items-center justify-between border-b border-slate-200/70 pb-2">
                  <div>
                    <h3 className={`text-sm font-bold ${st.color}`}>{st.key}</h3>
                    <span className="text-xs text-slate-500">{formatCurrency(colTotal)}</span>
                  </div>
                  <span className="rounded-full bg-white px-2 py-0.5 text-xs font-bold text-slate-700 shadow-2xs">
                    {colQuotes.length}
                  </span>
                </div>

                <div className="space-y-3">
                  {colQuotes.map((q) => {
                    const phone = q.contact_phone || q.company_phone || '';
                    const wa = buildWhatsAppUrl(
                      phone,
                      `Olá ${q.contact_name || ''}! Segue o orçamento ${q.code} para o veículo ${q.plate} (${q.brand_model}) no valor de ${formatCurrency(q.total)}.`
                    );

                    return (
                      <div key={q.id} className="rounded-lg border border-slate-200 bg-white p-3.5 shadow-xs space-y-2.5">
                        <div className="flex items-center justify-between">
                          <span className="text-xs font-bold text-slate-500">{q.code}</span>
                          <span className="rounded bg-slate-900 px-1.5 py-0.5 font-mono text-[11px] font-bold text-white">
                            {q.plate}
                          </span>
                        </div>
                        <div>
                          <div className="font-semibold text-sm text-slate-900 leading-tight">{q.company_name}</div>
                          <div className="text-xs text-slate-500">{q.brand_model}</div>
                        </div>
                        <div className="text-base font-bold text-slate-900">{formatCurrency(q.total)}</div>

                        {q.stage === 'Recusado' && q.refusal_reason && (
                          <div className="rounded bg-red-50 border border-red-100 p-2 text-[11px] text-red-700">
                            <strong>Motivo:</strong> {q.refusal_reason}
                          </div>
                        )}

                        {/* Stage selector */}
                        <div>
                          <select
                            value={q.stage}
                            onChange={(e) => moveStage(q, e.target.value as QuoteStage)}
                            className="w-full rounded border border-slate-200 bg-slate-50 px-2 py-1 text-xs font-medium text-slate-700"
                          >
                            {STAGES.map((s) => (
                              <option key={s.key} value={s.key}>Etapa: {s.key}</option>
                            ))}
                          </select>
                        </div>

                        {/* Actions */}
                        <div className="flex flex-wrap gap-1.5 pt-1 border-t border-slate-100">
                          <button
                            onClick={() => generateQuotePdf(q)}
                            title="Gerar PDF"
                            className="inline-flex items-center gap-1 rounded border border-slate-200 px-2 py-1 text-[11px] font-medium text-slate-700 hover:bg-slate-50 cursor-pointer"
                          >
                            <FileDown className="h-3 w-3" /> PDF
                          </button>
                          {wa && (
                            <a
                              href={wa}
                              target="_blank"
                              rel="noreferrer"
                              className="inline-flex items-center gap-1 rounded bg-emerald-600 px-2 py-1 text-[11px] font-medium text-white hover:bg-emerald-700"
                            >
                              <ExternalLink className="h-3 w-3" /> WhatsApp
                            </a>
                          )}
                          {!q.converted_os_id && (
                            <button
                              onClick={() => openEdit(q)}
                              className="inline-flex items-center gap-1 rounded border border-slate-200 px-2 py-1 text-[11px] font-medium text-slate-700 hover:bg-slate-50 cursor-pointer"
                            >
                              <Edit2 className="h-3 w-3" /> Editar
                            </button>
                          )}
                        </div>

                        {q.stage === 'Aprovado' && !q.converted_os_id && (
                          <button
                            onClick={() => openConvertModal(q)}
                            className="w-full inline-flex items-center justify-center gap-1.5 rounded-lg bg-amber-500 py-1.5 text-xs font-bold text-slate-950 hover:bg-amber-400 cursor-pointer"
                          >
                            <Wrench className="h-3.5 w-3.5" /> Converter em OS <ArrowRight className="h-3.5 w-3.5" />
                          </button>
                        )}
                        {q.converted_os_id && (
                          <div className="rounded bg-emerald-50 border border-emerald-200 py-1 px-2 text-center text-[11px] font-semibold text-emerald-800">
                            Convertido em OS #{q.converted_os_id}
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Create / Edit Quote Modal */}
      {modalOpen && (
        <Modal title={editingQuote ? `Editar ${editingQuote.code}` : 'Novo Orçamento'} onClose={() => setModalOpen(false)} maxWidth="max-w-3xl">
          <form onSubmit={saveQuote} className="space-y-4">
            {error && <div className="rounded-lg bg-red-50 p-3 text-sm text-red-700">{error}</div>}
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div>
                <label className="block text-xs font-medium text-slate-600 mb-1">Transportadora *</label>
                <select
                  required
                  value={companyId}
                  onChange={(e) => {
                    setCompanyId(e.target.value);
                    setVehicleId('');
                    setContactId('');
                    loadCompanySubdata(e.target.value);
                  }}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                >
                  <option value="">Selecione...</option>
                  {companies.map((c) => (
                    <option key={c.id} value={c.id}>{c.trade_name}</option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-600 mb-1">Veículo *</label>
                <select
                  required
                  value={vehicleId}
                  onChange={(e) => setVehicleId(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                >
                  <option value="">Selecione...</option>
                  {vehicles.map((v) => (
                    <option key={v.id} value={v.id}>{v.plate} — {v.brand_model}</option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-600 mb-1">Contato / Gestor</label>
                <select
                  value={contactId}
                  onChange={(e) => setContactId(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                >
                  <option value="">Opcional</option>
                  {contacts.map((ct) => (
                    <option key={ct.id} value={ct.id}>{ct.name} ({ct.role_title})</option>
                  ))}
                </select>
              </div>
            </div>

            {/* Items */}
            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <label className="text-sm font-semibold text-slate-800">Peças e Serviços</label>
                <button
                  type="button"
                  onClick={() => setItems([...items, { item_type: 'PEÇA', description: '', quantity: 1, unit_price: 0 }])}
                  className="inline-flex items-center gap-1 rounded-md bg-slate-100 px-2.5 py-1 text-xs font-semibold text-slate-700 hover:bg-slate-200 cursor-pointer"
                >
                  <Plus className="h-3.5 w-3.5" /> Adicionar Item
                </button>
              </div>

              {items.map((it, idx) => (
                <div key={idx} className="grid grid-cols-12 gap-2 items-center">
                  <select
                    value={it.item_type}
                    onChange={(e) => {
                      const copy = [...items];
                      copy[idx].item_type = e.target.value as 'PEÇA' | 'SERVIÇO';
                      setItems(copy);
                    }}
                    className="col-span-2 rounded-lg border border-slate-300 px-2 py-1.5 text-xs"
                  >
                    <option value="PEÇA">Peça</option>
                    <option value="SERVIÇO">Serviço</option>
                  </select>
                  <input
                    required
                    placeholder="Descrição da peça ou serviço"
                    value={it.description}
                    onChange={(e) => {
                      const copy = [...items];
                      copy[idx].description = e.target.value;
                      setItems(copy);
                    }}
                    className="col-span-5 rounded-lg border border-slate-300 px-2.5 py-1.5 text-sm"
                  />
                  <input
                    type="number"
                    min="0.1"
                    step="0.1"
                    required
                    placeholder="Qtd"
                    value={it.quantity}
                    onChange={(e) => {
                      const copy = [...items];
                      copy[idx].quantity = Number(e.target.value);
                      setItems(copy);
                    }}
                    className="col-span-2 rounded-lg border border-slate-300 px-2 py-1.5 text-sm text-right"
                  />
                  <input
                    type="number"
                    min="0"
                    step="0.01"
                    required
                    placeholder="Valor Unit."
                    value={it.unit_price}
                    onChange={(e) => {
                      const copy = [...items];
                      copy[idx].unit_price = Number(e.target.value);
                      setItems(copy);
                    }}
                    className="col-span-2 rounded-lg border border-slate-300 px-2 py-1.5 text-sm text-right"
                  />
                  <button
                    type="button"
                    onClick={() => items.length > 1 && setItems(items.filter((_, i) => i !== idx))}
                    className="col-span-1 flex justify-center text-slate-400 hover:text-red-600 cursor-pointer"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                </div>
              ))}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 border-t border-slate-200 pt-4">
              <div>
                <label className="block text-xs font-medium text-slate-600 mb-1">Tipo de Desconto</label>
                <select
                  value={discountType}
                  onChange={(e) => setDiscountType(e.target.value as any)}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                >
                  <option value="FIXED">Valor Fixo (R$)</option>
                  <option value="PERCENT">Percentual (%)</option>
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-600 mb-1">Desconto</label>
                <input
                  type="number"
                  min="0"
                  step="0.01"
                  value={discountValue}
                  onChange={(e) => setDiscountValue(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-600 mb-1">Validade</label>
                <input
                  type="date"
                  value={validUntil}
                  onChange={(e) => setValidUntil(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-600 mb-1">Observações</label>
              <textarea rows={2} value={notes} onChange={(e) => setNotes(e.target.value)} className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm" />
            </div>

            <div className="flex items-center justify-between rounded-lg bg-slate-50 px-4 py-3 border border-slate-200">
              <div className="text-sm text-slate-600">
                Subtotal: <strong>{formatCurrency(subtotal)}</strong>
              </div>
              <div className="text-lg font-bold text-slate-900">
                Total: {formatCurrency(totalPreview)}
              </div>
            </div>

            <div className="flex justify-end gap-2">
              <button type="button" onClick={() => setModalOpen(false)} className="rounded-lg border px-4 py-2 text-sm">Cancelar</button>
              <button type="submit" className="rounded-lg bg-slate-900 px-5 py-2 text-sm font-semibold text-white cursor-pointer">Salvar Orçamento</button>
            </div>
          </form>
        </Modal>
      )}

      {/* Mandatory Refusal Reason Modal */}
      {refusalQuote && (
        <Modal title={`Recusar Orçamento ${refusalQuote.code}`} onClose={() => setRefusalQuote(null)} maxWidth="max-w-md">
          <form onSubmit={submitRefusal} className="space-y-4">
            <p className="text-sm text-slate-600">
              Para registrar a recusa, informe obrigatoriamente o motivo para análise gerencial.
            </p>
            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1">Motivo da Recusa *</label>
              <select
                required
                value={refusalReason}
                onChange={(e) => setRefusalReason(e.target.value)}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              >
                {REFUSAL_REASONS.map((r) => (
                  <option key={r} value={r}>{r}</option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1">Detalhes adicionais</label>
              <textarea
                rows={2}
                value={refusalNotes}
                onChange={(e) => setRefusalNotes(e.target.value)}
                placeholder="Ex: Cliente pediu desconto maior..."
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
            <div className="flex justify-end gap-2">
              <button type="button" onClick={() => setRefusalQuote(null)} className="rounded-lg border px-4 py-2 text-sm">Cancelar</button>
              <button type="submit" className="rounded-lg bg-red-600 px-4 py-2 text-sm font-semibold text-white hover:bg-red-700 cursor-pointer">Confirmar Recusa</button>
            </div>
          </form>
        </Modal>
      )}

      {/* Convert to OS Modal (with Entry Checklist) */}
      {convertQuote && (
        <Modal title={`Converter ${convertQuote.code} em Ordem de Serviço`} onClose={() => setConvertQuote(null)} maxWidth="max-w-md">
          <form onSubmit={submitConvert} className="space-y-4">
            {error && <div className="rounded-lg bg-red-50 p-3 text-sm text-red-700">{error}</div>}
            <div className="rounded-lg bg-slate-50 p-3 text-xs text-slate-600 border border-slate-200">
              Veículo: <strong>{convertQuote.plate} ({convertQuote.brand_model})</strong><br />
              Última KM registrada: <strong>{formatKm(convertQuote.current_km)}</strong>
            </div>

            {kmWarning && (
              <div className="rounded-lg border border-amber-300 bg-amber-50 p-3 text-sm text-amber-900 space-y-2">
                <div className="flex items-center gap-2 font-semibold">
                  <AlertTriangle className="h-4 w-4 text-amber-600" />
                  Alerta de Quilometragem Menor!
                </div>
                <p className="text-xs">
                  A KM digitada ({formatKm(Number(entryKm))}) é menor que a última registrada ({formatKm(kmWarning.lastKm)}).
                </p>
                <label className="flex items-center gap-2 text-xs font-semibold cursor-pointer">
                  <input type="checkbox" checked={kmAck} onChange={(e) => setKmAck(e.target.checked)} />
                  Confirmo a quilometragem informada (ex: troca de painel/tacógrafo)
                </label>
              </div>
            )}

            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1">Quilometragem de Entrada *</label>
              <input
                type="number"
                required
                value={entryKm}
                onChange={(e) => {
                  setEntryKm(e.target.value);
                  if (convertQuote.current_km && Number(e.target.value) < convertQuote.current_km) {
                    setKmWarning({ lastKm: convertQuote.current_km });
                  } else {
                    setKmWarning(null);
                    setKmAck(false);
                  }
                }}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
            </div>

            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1">Motorista que entregou o veículo *</label>
              <input
                list="drivers-list"
                required
                value={entryDriver}
                onChange={(e) => setEntryDriver(e.target.value)}
                placeholder="Selecione ou digite o nome"
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
              <datalist id="drivers-list">
                {companyDrivers.map((d) => (
                  <option key={d.id} value={d.name} />
                ))}
              </datalist>
            </div>

            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1">Checklist / Observações de Avarias</label>
              <textarea
                rows={2}
                value={entryDamage}
                onChange={(e) => setEntryDamage(e.target.value)}
                placeholder="Ex: Riscos no para-choque, lanterna trincada, tacógrafo lacrado..."
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <button type="button" onClick={() => setConvertQuote(null)} className="rounded-lg border px-4 py-2 text-sm">Cancelar</button>
              <button type="submit" className="rounded-lg bg-amber-500 px-4 py-2 text-sm font-bold text-slate-950 hover:bg-amber-400 cursor-pointer">
                Abrir Ordem de Serviço
              </button>
            </div>
          </form>
        </Modal>
      )}
    </div>
  );
}
