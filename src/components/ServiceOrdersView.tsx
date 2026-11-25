import React, { useEffect, useState } from 'react';
import { FileDown, CheckCircle2, AlertTriangle, Truck } from 'lucide-react';
import { api } from '../api';
import { Driver, OsStage, ServiceOrder } from '../types';
import { formatCurrency, formatDateTime, formatKm, todayIso } from '../utils/format';
import { generateServiceOrderPdf } from '../utils/pdf';
import { Modal } from './Modal';

const OS_STAGES: { key: OsStage; badge: string }[] = [
  { key: 'Aguardando Peça', badge: 'bg-amber-100 text-amber-800' },
  { key: 'Em Execução', badge: 'bg-sky-100 text-sky-800' },
  { key: 'Em Teste', badge: 'bg-purple-100 text-purple-800' },
  { key: 'Pronta', badge: 'bg-emerald-100 text-emerald-800' },
  { key: 'Entregue', badge: 'bg-slate-200 text-slate-800' },
];

export function ServiceOrdersView() {
  const [orders, setOrders] = useState<ServiceOrder[]>([]);
  const [stageFilter, setStageFilter] = useState<string>('ALL');
  const [loading, setLoading] = useState(true);

  // Delivery Modal
  const [deliverOs, setDeliverOs] = useState<ServiceOrder | null>(null);
  const [drivers, setDrivers] = useState<Driver[]>([]);
  const [exitDriver, setExitDriver] = useState('');
  const [preventiveDays, setPreventiveDays] = useState('90');
  const [predictedKm, setPredictedKm] = useState('');
  const [preventiveNotes, setPreventiveNotes] = useState('');
  const [error, setError] = useState('');

  async function load() {
    setLoading(true);
    try {
      setOrders(await api<ServiceOrder[]>('/api/service-orders'));
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    load();
  }, []);

  async function handleStageChange(so: ServiceOrder, nextStage: OsStage) {
    if (nextStage === 'Entregue') {
      const detail = await api<{ drivers: Driver[] }>(`/api/companies/${so.company_id}`);
      setDrivers(detail.drivers.filter((d) => d.active));
      setDeliverOs(so);
      setExitDriver(so.entry_driver_name || detail.drivers[0]?.name || '');
      setPreventiveDays('90');
      setPredictedKm(so.entry_km ? String(so.entry_km + 15000) : '');
      setPreventiveNotes('');
      setError('');
      return;
    }

    await api(`/api/service-orders/${so.id}/stage`, {
      method: 'PATCH',
      body: JSON.stringify({ stage: nextStage }),
    });
    load();
  }

  async function submitDelivery(e: React.FormEvent) {
    e.preventDefault();
    if (!deliverOs) return;
    setError('');
    try {
      await api(`/api/service-orders/${deliverOs.id}/stage`, {
        method: 'PATCH',
        body: JSON.stringify({
          stage: 'Entregue',
          exit_driver_name: exitDriver,
          preventive_days: Number(preventiveDays) || 90,
          predicted_km: predictedKm ? Number(predictedKm) : null,
          preventive_notes: preventiveNotes,
        }),
      });
      const deliveredId = deliverOs.id;
      setDeliverOs(null);
      await load();
      const updated = await api<ServiceOrder>(`/api/service-orders/${deliveredId}`);
      generateServiceOrderPdf(updated);
    } catch (err: any) {
      setError(err.message);
    }
  }

  const filtered = stageFilter === 'ALL' ? orders : orders.filter((o) => o.stage === stageFilter);

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-2xl font-bold text-slate-900">Ordens de Serviço (OS)</h2>
        <p className="text-sm text-slate-500">
          Acompanhamento da oficina, checklist de entrada/saída, PDF da OS finalizada e agendamento automático de preventiva.
        </p>
      </div>

      <div className="flex flex-wrap gap-2">
        <button
          onClick={() => setStageFilter('ALL')}
          className={`rounded-lg px-3.5 py-1.5 text-xs font-semibold cursor-pointer ${
            stageFilter === 'ALL' ? 'bg-slate-900 text-white' : 'bg-white border border-slate-200 text-slate-700'
          }`}
        >
          Todas ({orders.length})
        </button>
        {OS_STAGES.map((s) => {
          const count = orders.filter((o) => o.stage === s.key).length;
          return (
            <button
              key={s.key}
              onClick={() => setStageFilter(s.key)}
              className={`rounded-lg px-3.5 py-1.5 text-xs font-semibold cursor-pointer ${
                stageFilter === s.key ? 'bg-slate-900 text-white' : 'bg-white border border-slate-200 text-slate-700'
              }`}
            >
              {s.key} ({count})
            </button>
          );
        })}
      </div>

      {loading ? (
        <div className="py-12 text-center text-slate-400">Carregando ordens de serviço...</div>
      ) : (
        <div className="space-y-4">
          {filtered.map((so) => {
            const st = OS_STAGES.find((s) => s.key === so.stage)!;
            return (
              <div key={so.id} className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs space-y-4">
                <div className="flex flex-wrap items-start justify-between gap-4">
                  <div>
                    <div className="flex flex-wrap items-center gap-2.5">
                      <span className="text-base font-bold text-slate-900">{so.code}</span>
                      <span className={`rounded-full px-2.5 py-0.5 text-xs font-semibold ${st.badge}`}>
                        {so.stage}
                      </span>
                      <span className="rounded bg-slate-900 px-2 py-0.5 font-mono text-xs font-bold text-white">
                        {so.plate}
                      </span>
                      {so.quote_code && (
                        <span className="text-xs text-slate-400">Origem: {so.quote_code}</span>
                      )}
                    </div>
                    <div className="mt-1 text-sm font-medium text-slate-800">
                      {so.company_name} • {so.vehicle_type} {so.brand_model}
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    <select
                      value={so.stage}
                      disabled={so.stage === 'Entregue'}
                      onChange={(e) => handleStageChange(so, e.target.value as OsStage)}
                      className="rounded-lg border border-slate-300 bg-slate-50 px-3 py-1.5 text-xs font-semibold text-slate-800 disabled:opacity-60"
                    >
                      {OS_STAGES.map((s) => (
                        <option key={s.key} value={s.key}>{s.key}</option>
                      ))}
                    </select>
                    <button
                      onClick={() => generateServiceOrderPdf(so)}
                      className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer"
                    >
                      <FileDown className="h-3.5 w-3.5" /> PDF da OS
                    </button>
                    {so.stage !== 'Entregue' && (
                      <button
                        onClick={() => handleStageChange(so, 'Entregue')}
                        className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-emerald-700 cursor-pointer"
                      >
                        <CheckCircle2 className="h-3.5 w-3.5" /> Registrar Entrega
                      </button>
                    )}
                  </div>
                </div>

                {/* Checklist & KM */}
                <div className="grid grid-cols-1 md:grid-cols-3 gap-3 rounded-lg bg-slate-50 p-3 text-xs border border-slate-100">
                  <div>
                    <span className="text-slate-400 block">KM Entrada / Motorista Entrega</span>
                    <strong className="text-slate-800">{formatKm(so.entry_km)}</strong> • {so.entry_driver_name}
                    {so.km_alert_acknowledged === 1 && (
                      <span className="ml-1 inline-flex items-center gap-0.5 text-amber-700 font-semibold">
                        <AlertTriangle className="h-3 w-3" /> KM menor confirmada
                      </span>
                    )}
                  </div>
                  <div>
                    <span className="text-slate-400 block">Avarias / Checklist Entrada</span>
                    <span className="text-slate-700">{so.entry_damage_notes || 'Sem avarias registradas'}</span>
                  </div>
                  <div>
                    <span className="text-slate-400 block">Retirada / Valor Total</span>
                    <span className="text-slate-700">
                      {so.exit_driver_name ? `${so.exit_driver_name} (${formatDateTime(so.delivered_at)})` : 'Aguardando retirada'}
                    </span>
                    <strong className="ml-2 text-slate-900">{formatCurrency(so.total)}</strong>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Delivery & Preventive Scheduling Modal */}
      {deliverOs && (
        <Modal title={`Entrega do Veículo — ${deliverOs.code}`} onClose={() => setDeliverOs(null)} maxWidth="max-w-md">
          <form onSubmit={submitDelivery} className="space-y-4">
            {error && <div className="rounded bg-red-50 p-3 text-sm text-red-700">{error}</div>}
            <div className="rounded-lg bg-slate-50 p-3 text-xs text-slate-700 border border-slate-200 flex items-center gap-2">
              <Truck className="h-4 w-4 text-slate-500" />
              <span>
                <strong>{deliverOs.plate}</strong> — {deliverOs.company_name}
              </span>
            </div>

            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1">Motorista que retirou o veículo *</label>
              <input
                list="exit-drivers-list"
                required
                value={exitDriver}
                onChange={(e) => setExitDriver(e.target.value)}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
              <datalist id="exit-drivers-list">
                {drivers.map((d) => (
                  <option key={d.id} value={d.name} />
                ))}
              </datalist>
            </div>

            <div className="border-t border-slate-200 pt-3 space-y-3">
              <h4 className="text-sm font-semibold text-slate-900">Agendamento Automático de Preventiva</h4>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-600 mb-1">Retorno em (dias)</label>
                  <input
                    type="number"
                    min="1"
                    required
                    value={preventiveDays}
                    onChange={(e) => setPreventiveDays(e.target.value)}
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-600 mb-1">KM Prevista</label>
                  <input
                    type="number"
                    placeholder="Ex: 260000"
                    value={predictedKm}
                    onChange={(e) => setPredictedKm(e.target.value)}
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                  />
                </div>
              </div>
              <input
                placeholder="Observação da preventiva (opcional)"
                value={preventiveNotes}
                onChange={(e) => setPreventiveNotes(e.target.value)}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <button type="button" onClick={() => setDeliverOs(null)} className="rounded-lg border px-4 py-2 text-sm">Cancelar</button>
              <button type="submit" className="rounded-lg bg-emerald-600 px-4 py-2 text-sm font-semibold text-white hover:bg-emerald-700 cursor-pointer">
                Finalizar, Gerar PDF & Agendar
              </button>
            </div>
          </form>
        </Modal>
      )}
    </div>
  );
}
