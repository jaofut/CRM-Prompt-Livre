import React, { useEffect, useState } from 'react';
import { TrendingUp, FileText, Wrench, AlertTriangle, Building2, Truck, CalendarClock } from 'lucide-react';
import { api } from '../api';
import { DashboardData, OsStage } from '../types';
import { formatCurrency } from '../utils/format';

const OS_STAGES: OsStage[] = ['Aguardando Peça', 'Em Execução', 'Em Teste', 'Pronta', 'Entregue'];

export function DashboardView() {
  const [data, setData] = useState<DashboardData | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    api<DashboardData>('/api/dashboard')
      .then(setData)
      .finally(() => setLoading(false));
  }, []);

  if (loading) return <div className="py-12 text-center text-slate-400">Carregando painel gerencial...</div>;
  if (!data) return null;

  const { quotesSummary, osByStage, refusalReasons, pendingToday, activeCompanies, activeVehicles } = data;
  const maxOsCount = Math.max(1, ...osByStage.map((s) => s.count));

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-2xl font-bold text-slate-900">Painel do Gerente</h2>
        <p className="text-sm text-slate-500">
          Resultados comerciais, taxa de conversão, andamento das Ordens de Serviço e motivos de recusa.
        </p>
      </div>

      {/* KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs">
          <div className="flex items-center justify-between text-slate-500 text-xs font-medium uppercase">
            <span>Total Orçado</span>
            <FileText className="h-4 w-4 text-slate-400" />
          </div>
          <div className="mt-2 text-2xl font-bold text-slate-900">
            {formatCurrency(quotesSummary.total_quoted_value)}
          </div>
          <div className="mt-1 text-xs text-slate-500">
            {quotesSummary.total_quotes} orçamentos emitidos
          </div>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs">
          <div className="flex items-center justify-between text-emerald-700 text-xs font-medium uppercase">
            <span>Total Aprovado</span>
            <TrendingUp className="h-4 w-4 text-emerald-600" />
          </div>
          <div className="mt-2 text-2xl font-bold text-emerald-700">
            {formatCurrency(quotesSummary.approved_value)}
          </div>
          <div className="mt-1 text-xs text-slate-500">
            {quotesSummary.approved_count} aprovados ({formatCurrency(quotesSummary.refused_value)} recusados)
          </div>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs">
          <div className="flex items-center justify-between text-amber-700 text-xs font-medium uppercase">
            <span>Taxa de Conversão</span>
            <TrendingUp className="h-4 w-4 text-amber-600" />
          </div>
          <div className="mt-2 text-2xl font-bold text-slate-900">{quotesSummary.conversion_rate}%</div>
          <div className="mt-1 text-xs text-slate-500">
            Sobre decididos: {quotesSummary.decided_conversion_rate}%
          </div>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs">
          <div className="flex items-center justify-between text-sky-700 text-xs font-medium uppercase">
            <span>Frota & Agenda</span>
            <CalendarClock className="h-4 w-4 text-sky-600" />
          </div>
          <div className="mt-2 text-2xl font-bold text-slate-900">{pendingToday} pendências</div>
          <div className="mt-1 text-xs text-slate-500 flex items-center gap-3">
            <span className="inline-flex items-center gap-1"><Building2 className="h-3.5 w-3.5" /> {activeCompanies} empresas</span>
            <span className="inline-flex items-center gap-1"><Truck className="h-3.5 w-3.5" /> {activeVehicles} veículos</span>
          </div>
        </div>
      </div>

      {/* Charts / Breakdowns */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* OS by stage */}
        <div className="rounded-xl border border-slate-200 bg-white p-6 shadow-xs">
          <div className="flex items-center gap-2 mb-5">
            <Wrench className="h-5 w-5 text-slate-700" />
            <h3 className="font-semibold text-slate-900">Ordens de Serviço por Etapa</h3>
          </div>
          <div className="space-y-4">
            {OS_STAGES.map((stage) => {
              const found = osByStage.find((s) => s.stage === stage);
              const count = found?.count || 0;
              const value = found?.value || 0;
              const pct = Math.round((count / maxOsCount) * 100);
              return (
                <div key={stage}>
                  <div className="flex justify-between text-sm mb-1">
                    <span className="font-medium text-slate-700">{stage}</span>
                    <span className="text-slate-600">
                      <strong>{count}</strong> OS ({formatCurrency(value)})
                    </span>
                  </div>
                  <div className="h-2.5 w-full rounded-full bg-slate-100 overflow-hidden">
                    <div
                      className="h-full rounded-full bg-slate-800 transition-all"
                      style={{ width: `${count > 0 ? Math.max(8, pct) : 0}%` }}
                    />
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        {/* Refusal Reasons */}
        <div className="rounded-xl border border-slate-200 bg-white p-6 shadow-xs">
          <div className="flex items-center gap-2 mb-5">
            <AlertTriangle className="h-5 w-5 text-red-600" />
            <h3 className="font-semibold text-slate-900">Principais Motivos de Recusa</h3>
          </div>
          {refusalReasons.length === 0 ? (
            <p className="text-sm text-slate-400 py-8 text-center">Nenhum orçamento recusado registrado ainda.</p>
          ) : (
            <div className="space-y-3">
              {refusalReasons.map((r) => (
                <div
                  key={r.reason}
                  className="flex items-center justify-between rounded-lg border border-slate-100 bg-slate-50 px-4 py-3"
                >
                  <div>
                    <div className="text-sm font-medium text-slate-900">{r.reason}</div>
                    <div className="text-xs text-slate-500">Valor não fechado: {formatCurrency(r.lost_value)}</div>
                  </div>
                  <span className="rounded-full bg-red-100 px-3 py-1 text-xs font-bold text-red-700">
                    {r.count} {r.count === 1 ? 'recusa' : 'recusas'}
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
