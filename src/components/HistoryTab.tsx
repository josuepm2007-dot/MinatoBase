import React, { useCallback, useEffect, useState } from 'react';
import {
  Activity,
  AlertTriangle,
  ArrowRightLeft,
  CheckCircle2,
  Clock,
  History,
  MessageSquare,
  Network,
  RefreshCw,
  RotateCcw,
  Search,
  ShieldCheck,
  XCircle,
} from 'lucide-react';
import type {
  BackupEntry,
  Conversation,
  ExecutionHistoryEntry,
  ExecutionHistorySummary,
  GlobalSession,
} from '../types';
import { apiFetch, readJsonResponse } from '../utils/http';
import { MarkdownView } from './MarkdownView';
import { RollbackTab } from './RollbackTab';

interface HistoryTabProps {
  globalSessions: GlobalSession[];
  conversations: Conversation[];
  backups: BackupEntry[];
  onRefreshBackups: () => Promise<void>;
  onRefreshWorkspace: () => Promise<void>;
  onOpenConversation: (conversationId: string) => void;
  onOpenGlobalChat: () => void;
  onConfirm: (
    title: string,
    message: string,
    variant?: 'info' | 'warning' | 'danger'
  ) => Promise<boolean>;
  onAlert: (title: string, message: string) => Promise<void>;
}

const EMPTY_SUMMARY: ExecutionHistorySummary = {
  total: 0,
  good: 0,
  bad: 0,
  success: 0,
  recovered: 0,
  failed: 0,
  cancelled: 0,
  totalRetries: 0,
  totalProviderSwitches: 0,
  avgDurationMs: 0,
  distinct: { agents: [], providers: [], models: [] },
};

export function HistoryTab({
  globalSessions,
  conversations,
  backups,
  onRefreshBackups,
  onRefreshWorkspace,
  onOpenConversation,
  onOpenGlobalChat,
  onConfirm,
  onAlert,
}: HistoryTabProps) {
  const [subTab, setSubTab] = useState<'global' | 'executions' | 'chats' | 'rollback'>('executions');
  const [executions, setExecutions] = useState<ExecutionHistoryEntry[]>([]);
  const [execSummary, setExecSummary] = useState<ExecutionHistorySummary>(EMPTY_SUMMARY);
  const [execLoading, setExecLoading] = useState(false);
  const [execError, setExecError] = useState('');
  const [outcomeFilter, setOutcomeFilter] = useState<'all' | 'good' | 'bad'>('all');
  const [statusFilter, setStatusFilter] = useState('');
  const [sourceFilter, setSourceFilter] = useState('');
  const [agentFilter, setAgentFilter] = useState('');
  const [providerFilter, setProviderFilter] = useState('');
  const [searchFilter, setSearchFilter] = useState('');

  const loadExecutions = useCallback(async () => {
    setExecLoading(true);
    setExecError('');
    try {
      const qs = new URLSearchParams();
      if (outcomeFilter !== 'all') qs.set('outcome', outcomeFilter);
      if (statusFilter) qs.set('status', statusFilter);
      if (sourceFilter) qs.set('source', sourceFilter);
      if (agentFilter) qs.set('agentName', agentFilter);
      if (providerFilter) qs.set('providerName', providerFilter);
      if (searchFilter.trim()) qs.set('search', searchFilter.trim());
      qs.set('limit', '200');
      const res = await apiFetch(`/api/intelligence/executions?${qs.toString()}`);
      const data = await readJsonResponse<{
        entries?: ExecutionHistoryEntry[];
        summary?: ExecutionHistorySummary;
      }>(res, 'No se pudo cargar el historial de ejecuciones.');
      setExecutions(data.entries || []);
      setExecSummary(data.summary || EMPTY_SUMMARY);
    } catch (err: unknown) {
      setExecError(err instanceof Error ? err.message : String(err));
    } finally {
      setExecLoading(false);
    }
  }, [
    agentFilter,
    outcomeFilter,
    providerFilter,
    searchFilter,
    sourceFilter,
    statusFilter,
  ]);

  useEffect(() => {
    if (subTab === 'executions') {
      void loadExecutions();
    }
  }, [loadExecutions, subTab]);

  const allRuns = globalSessions
    .flatMap((s) =>
      s.runs.map((r) => ({
        ...r,
        sessionTitle: s.title,
      }))
    )
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt));

  return (
    <div className="surface-canvas flex h-full min-h-0 flex-col">
      <div className="surface-panel flex flex-wrap items-center justify-between gap-3 border-b px-6 py-2.5">
        <div className="flex items-center gap-2.5">
          <History size={16} className="text-sky-400" />
          <h2 className="text-[14px] font-semibold text-slate-100">
            Historial y Copias de Seguridad
          </h2>
        </div>

        <div className="flex flex-wrap items-center gap-1 rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-input)] p-0.5">
          <button
            type="button"
            onClick={() => setSubTab('executions')}
            className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1 text-[12px] font-medium ${
              subTab === 'executions'
                ? 'bg-indigo-500/20 text-slate-100'
                : 'text-slate-400 hover:text-slate-200'
            }`}
          >
            <Activity size={12} />
            Ejecuciones ({execSummary.total})
          </button>
          <button
            type="button"
            onClick={() => setSubTab('global')}
            className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1 text-[12px] font-medium ${
              subTab === 'global'
                ? 'bg-indigo-500/20 text-slate-100'
                : 'text-slate-400 hover:text-slate-200'
            }`}
          >
            <Network size={12} />
            Chat Global ({allRuns.length})
          </button>
          <button
            type="button"
            onClick={() => setSubTab('chats')}
            className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1 text-[12px] font-medium ${
              subTab === 'chats'
                ? 'bg-indigo-500/20 text-slate-100'
                : 'text-slate-400 hover:text-slate-200'
            }`}
          >
            <MessageSquare size={12} />
            Conversaciones ({conversations.length})
          </button>
          <button
            type="button"
            onClick={() => setSubTab('rollback')}
            className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1 text-[12px] font-medium ${
              subTab === 'rollback'
                ? 'bg-indigo-500/20 text-slate-100'
                : 'text-slate-400 hover:text-slate-200'
            }`}
          >
            <RotateCcw size={12} />
            Restauración ({backups.length})
          </button>
        </div>
      </div>

      {subTab === 'executions' ? (
        <div className="min-h-0 flex-1 overflow-y-auto px-6 py-5">
          <div className="mx-auto max-w-6xl space-y-4">
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
              <div className="surface-panel rounded-xl border p-3">
                <div className="text-[11px] text-slate-400">Total registradas</div>
                <div className="mt-1 font-mono text-lg font-bold text-slate-100 tabular-nums">
                  {execSummary.total}
                </div>
              </div>
              <div className="surface-panel rounded-xl border border-emerald-500/25 p-3">
                <div className="text-[11px] text-emerald-300">Positivas (Bueno)</div>
                <div className="mt-1 font-mono text-lg font-bold text-emerald-400 tabular-nums">
                  {execSummary.good}
                </div>
              </div>
              <div className="surface-panel rounded-xl border border-sky-500/25 p-3">
                <div className="text-[11px] text-sky-300">Recuperadas</div>
                <div className="mt-1 font-mono text-lg font-bold text-sky-400 tabular-nums">
                  {execSummary.recovered}
                </div>
              </div>
              <div className="surface-panel rounded-xl border border-rose-500/25 p-3">
                <div className="text-[11px] text-rose-300">Negativas (Malo)</div>
                <div className="mt-1 font-mono text-lg font-bold text-rose-400 tabular-nums">
                  {execSummary.bad}
                </div>
              </div>
              <div className="surface-panel rounded-xl border p-3">
                <div className="text-[11px] text-slate-400">Cambios proveedor / Reintentos</div>
                <div className="mt-1 font-mono text-lg font-bold text-amber-300 tabular-nums">
                  {execSummary.totalProviderSwitches} / {execSummary.totalRetries}
                </div>
              </div>
              <div className="surface-panel rounded-xl border p-3">
                <div className="text-[11px] text-slate-400">Duración promedio</div>
                <div className="mt-1 font-mono text-lg font-bold text-slate-100 tabular-nums">
                  {execSummary.avgDurationMs} ms
                </div>
              </div>
            </div>

            <div className="surface-panel flex flex-wrap items-center gap-2 rounded-xl border p-3">
              <div className="flex items-center gap-1 rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-input)] p-0.5 text-[11.5px]">
                {(
                  [
                    { id: 'all', label: 'Todas' },
                    { id: 'good', label: 'Bueno' },
                    { id: 'bad', label: 'Malo' },
                  ] as const
                ).map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => setOutcomeFilter(item.id)}
                    className={`rounded-md px-2.5 py-1 font-medium ${
                      outcomeFilter === item.id
                        ? item.id === 'bad'
                          ? 'bg-rose-500/25 text-rose-200'
                          : item.id === 'good'
                            ? 'bg-emerald-500/25 text-emerald-200'
                            : 'bg-indigo-500/25 text-slate-100'
                        : 'text-slate-400 hover:text-slate-200'
                    }`}
                  >
                    {item.label}
                  </button>
                ))}
              </div>

              <select
                value={statusFilter}
                onChange={(e) => setStatusFilter(e.target.value)}
                aria-label="Filtrar por estado"
                className="field-input py-1 text-[12px]"
              >
                <option value="">Todos los estados</option>
                <option value="success">Éxito directo</option>
                <option value="recovered">Recuperado</option>
                <option value="failed">Fallido</option>
                <option value="cancelled">Cancelado</option>
              </select>

              <select
                value={sourceFilter}
                onChange={(e) => setSourceFilter(e.target.value)}
                aria-label="Filtrar por origen"
                className="field-input py-1 text-[12px]"
              >
                <option value="">Todos los orígenes</option>
                <option value="global_chat">Chat Global</option>
                <option value="chat">Chat IA</option>
                <option value="repair">Autorreparación</option>
                <option value="live_studio">Live Studio</option>
                <option value="agent">Agente</option>
              </select>

              <select
                value={agentFilter}
                onChange={(e) => setAgentFilter(e.target.value)}
                aria-label="Filtrar por agente"
                className="field-input py-1 text-[12px]"
              >
                <option value="">Todos los agentes</option>
                {execSummary.distinct.agents.map((ag) => (
                  <option key={ag} value={ag}>
                    {ag}
                  </option>
                ))}
              </select>

              <select
                value={providerFilter}
                onChange={(e) => setProviderFilter(e.target.value)}
                aria-label="Filtrar por proveedor"
                className="field-input py-1 text-[12px]"
              >
                <option value="">Todos los proveedores</option>
                {execSummary.distinct.providers.map((pv) => (
                  <option key={pv} value={pv}>
                    {pv}
                  </option>
                ))}
              </select>

              <div className="relative flex-1 min-w-[180px]">
                <Search
                  size={13}
                  className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 text-slate-500"
                />
                <input
                  type="text"
                  value={searchFilter}
                  onChange={(e) => setSearchFilter(e.target.value)}
                  placeholder="Buscar por agente, modelo, archivo o error..."
                  className="field-input w-full py-1 pl-8 text-[12px]"
                />
              </div>

              <button
                type="button"
                onClick={() => void loadExecutions()}
                disabled={execLoading}
                className="btn-base py-1 text-[12px]"
              >
                <RefreshCw size={12} className={execLoading ? 'animate-spin' : ''} />
                Actualizar
              </button>
            </div>

            {execError && (
              <div className="rounded-xl border border-rose-500/35 bg-rose-500/10 p-3 text-[12.5px] text-rose-200">
                {execError}
              </div>
            )}

            {executions.length === 0 ? (
              <div className="rounded-xl border border-dashed border-slate-800 p-10 text-center text-[13px] text-slate-500">
                {execLoading
                  ? 'Cargando historial de ejecuciones...'
                  : 'No hay ejecuciones registradas con los filtros seleccionados.'}
              </div>
            ) : (
              <div className="space-y-2.5">
                {executions.map((entry) => {
                  const isGood = entry.outcome === 'good';
                  return (
                    <article
                      key={entry.id}
                      className={`surface-panel space-y-2 rounded-xl border p-4 ${
                        entry.status === 'failed'
                          ? 'border-rose-500/30'
                          : entry.status === 'recovered'
                            ? 'border-sky-500/30'
                            : entry.status === 'cancelled'
                              ? 'border-amber-500/25'
                              : 'border-emerald-500/20'
                      }`}
                    >
                      <div className="flex flex-wrap items-start justify-between gap-2">
                        <div className="flex flex-wrap items-center gap-2 text-[12px]">
                          {entry.status === 'success' ? (
                            <span className="inline-flex items-center gap-1 rounded border border-emerald-500/35 bg-emerald-500/15 px-2 py-0.5 text-[11px] font-semibold text-emerald-300">
                              <CheckCircle2 size={11} />
                              BUENO · Éxito
                            </span>
                          ) : entry.status === 'recovered' ? (
                            <span className="inline-flex items-center gap-1 rounded border border-sky-500/35 bg-sky-500/15 px-2 py-0.5 text-[11px] font-semibold text-sky-300">
                              <ShieldCheck size={11} />
                              BUENO · Recuperado
                            </span>
                          ) : entry.status === 'cancelled' ? (
                            <span className="inline-flex items-center gap-1 rounded border border-amber-500/35 bg-amber-500/15 px-2 py-0.5 text-[11px] font-semibold text-amber-300">
                              <AlertTriangle size={11} />
                              MALO · Cancelado
                            </span>
                          ) : (
                            <span className="inline-flex items-center gap-1 rounded border border-rose-500/35 bg-rose-500/15 px-2 py-0.5 text-[11px] font-semibold text-rose-300">
                              <XCircle size={11} />
                              MALO · Fallido
                            </span>
                          )}

                          <span className="font-semibold text-slate-100">
                            {entry.agentName}
                          </span>
                          <span className="text-slate-500">·</span>
                          <span className="font-mono text-[11.5px] text-sky-300">
                            {entry.providerName}/{entry.modelId}
                          </span>
                          <span className="rounded border border-slate-700 bg-slate-900 px-1.5 py-0.5 font-mono text-[10.5px] text-slate-300">
                            {entry.source} · {entry.operation}
                          </span>
                          {entry.componentOrFile && (
                            <span className="truncate font-mono text-[11px] text-slate-400">
                              {entry.componentOrFile}
                            </span>
                          )}
                        </div>

                        <div className="flex flex-wrap items-center gap-2 font-mono text-[11px] text-slate-400 tabular-nums">
                          <span className="inline-flex items-center gap-1">
                            <Clock size={11} />
                            {entry.durationMs} ms
                          </span>
                          {entry.retries > 0 && (
                            <span className="rounded border border-amber-500/30 bg-amber-500/10 px-1.5 py-0.5 text-amber-200">
                              {entry.retries} reintento(s)
                            </span>
                          )}
                          {entry.keyRotations > 0 && (
                            <span className="rounded border border-purple-500/30 bg-purple-500/10 px-1.5 py-0.5 text-purple-200">
                              {entry.keyRotations} rotación(es) key
                            </span>
                          )}
                          <span>{new Date(entry.timestamp).toLocaleString()}</span>
                        </div>
                      </div>

                      {entry.providerSwitches && entry.providerSwitches.length > 0 && (
                        <div className="flex flex-wrap items-center gap-1.5 text-[11.5px]">
                          {entry.providerSwitches.map((sw, idx) => (
                            <span
                              key={`${entry.id}-sw-${idx}`}
                              className="inline-flex items-center gap-1 rounded border border-indigo-500/30 bg-indigo-500/10 px-2 py-0.5 font-mono text-indigo-200"
                              title={sw.reason}
                            >
                              <ArrowRightLeft size={11} />
                              {sw.fromProvider}/{sw.fromModel} → {sw.toProvider}/{sw.toModel}
                            </span>
                          ))}
                        </div>
                      )}

                      {entry.originalError && (
                        <div className="rounded-lg border border-amber-500/25 bg-amber-500/10 px-3 py-2 text-[12px] text-amber-100">
                          <span className="font-semibold text-amber-300">
                            Error original preservado
                            {entry.originalErrorCategory
                              ? ` (${entry.originalErrorCategory})`
                              : ''}
                            :
                          </span>{' '}
                          <span className="font-mono break-words">{entry.originalError}</span>
                        </div>
                      )}

                      {entry.recoverySummary && (
                        <div
                          className={`rounded-lg border px-3 py-2 text-[12px] ${
                            isGood
                              ? 'border-sky-500/25 bg-sky-500/10 text-sky-100'
                              : 'border-slate-700 bg-slate-900/60 text-slate-300'
                          }`}
                        >
                          <span className="font-semibold">Recuperación / diagnóstico:</span>{' '}
                          {entry.recoverySummary}
                        </div>
                      )}

                      {entry.finalError && entry.finalError !== entry.originalError && (
                        <div className="rounded-lg border border-rose-500/25 bg-rose-500/10 px-3 py-2 text-[12px] text-rose-100">
                          <span className="font-semibold text-rose-300">Error final:</span>{' '}
                          <span className="font-mono break-words">{entry.finalError}</span>
                        </div>
                      )}
                    </article>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      ) : subTab === 'rollback' ? (
        <div className="min-h-0 flex-1 overflow-hidden">
          <RollbackTab
            backups={backups}
            onRefresh={onRefreshBackups}
            onRefreshWorkspace={onRefreshWorkspace}
            onConfirm={onConfirm}
            onAlert={onAlert}
          />
        </div>
      ) : subTab === 'chats' ? (
        <div className="min-h-0 flex-1 overflow-y-auto px-6 py-5">
          <div className="mx-auto max-w-4xl space-y-2.5">
            {conversations.map((conv) => (
              <div
                key={conv.id}
                className="surface-panel flex items-center justify-between gap-4 rounded-xl border p-4"
              >
                <div className="min-w-0">
                  <h3 className="truncate text-[13.5px] font-semibold text-slate-100">
                    {conv.title}
                  </h3>
                  <div className="tabular-nums mt-0.5 text-[12px] text-slate-400">
                    {conv.message_count} mensaje(s) · Actualizada:{' '}
                    {new Date(conv.updated_at).toLocaleString()}
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => onOpenConversation(conv.id)}
                  className="btn-base btn-primary shrink-0 py-1.5 text-[12px]"
                >
                  Abrir conversación
                </button>
              </div>
            ))}
          </div>
        </div>
      ) : (
        <div className="min-h-0 flex-1 overflow-y-auto px-6 py-5">
          {allRuns.length === 0 ? (
            <div className="mx-auto max-w-xl rounded-xl border border-dashed border-slate-800 p-10 text-center text-[13px] text-slate-500">
              Aún no hay ejecuciones guardadas en Chat Global.
            </div>
          ) : (
            <div className="mx-auto max-w-5xl space-y-4">
              {allRuns.map((run) => (
                <article
                  key={run.id}
                  className="surface-panel space-y-3 rounded-xl border p-4"
                >
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div>
                      <div className="flex flex-wrap items-center gap-2 text-[11.5px] text-slate-400">
                        <span className="font-semibold text-sky-400">
                          {run.sessionTitle}
                        </span>
                        <span>·</span>
                        <span>Modo {run.mode}</span>
                        <span>·</span>
                        <span className="tabular-nums font-mono">
                          {new Date(run.createdAt).toLocaleString()}
                        </span>
                      </div>
                      <h3 className="mt-1 text-[14px] font-semibold text-slate-100">
                        {run.instruction}
                      </h3>
                    </div>

                    <button
                      type="button"
                      onClick={onOpenGlobalChat}
                      className="btn-base py-1 text-[12px]"
                    >
                      Ir a Chat Global
                    </button>
                  </div>

                  {run.finalSynthesis && (
                    <div className="rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-input)] p-3.5 text-[12.5px]">
                      <MarkdownView content={run.finalSynthesis} />
                    </div>
                  )}
                </article>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
