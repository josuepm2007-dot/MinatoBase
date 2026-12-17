import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { redactSecrets, sanitizeForExport } from './cryptoVault.ts';
import type {
  AiErrorCategory,
  ExecutionHistoryEntry,
  ExecutionHistorySummary,
  ExecutionOutcome,
  ExecutionProviderSwitch,
  ExecutionSource,
  ExecutionStatus,
} from './types.ts';

const MAX_HISTORY_ENTRIES = 1500;

export interface RecordExecutionHistoryInput {
  id?: string;
  ownerUid?: string;
  timestamp?: string;
  finishedAt?: string;
  source: ExecutionSource;
  runId?: string;
  sessionId?: string;
  taskId?: string;
  agentId?: string;
  agentName: string;
  operation: string;
  componentOrFile?: string;
  providerName: string;
  modelId: string;
  initialProviderName?: string;
  initialModelId?: string;
  status: ExecutionStatus;
  durationMs?: number;
  retries?: number;
  keyRotations?: number;
  providerSwitches?: ExecutionProviderSwitch[];
  recovered?: boolean;
  originalError?: string;
  originalErrorCategory?: AiErrorCategory;
  finalError?: string;
  recoverySummary?: string;
  metadata?: Record<string, string | number | boolean>;
}

export interface ExecutionHistoryFilter {
  ownerUid?: string;
  outcome?: ExecutionOutcome;
  status?: ExecutionStatus;
  source?: ExecutionSource;
  agentName?: string;
  providerName?: string;
  modelId?: string;
  search?: string;
  limit?: number;
}

export class ExecutionHistoryStore {
  private readonly filePath: string;
  private entries: ExecutionHistoryEntry[] = [];

  constructor(dataRoot: string) {
    this.filePath = path.join(dataRoot, 'execution-history.json');
    this.loadFromDisk();
  }

  private loadFromDisk(): void {
    try {
      if (!fs.existsSync(this.filePath)) {
        this.entries = [];
        return;
      }
      const raw = fs.readFileSync(this.filePath, 'utf8');
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) {
        this.entries = parsed.slice(0, MAX_HISTORY_ENTRIES) as ExecutionHistoryEntry[];
      } else {
        this.entries = [];
      }
    } catch {
      this.entries = [];
    }
  }

  private saveToDisk(): void {
    try {
      fs.mkdirSync(path.dirname(this.filePath), { recursive: true });
      const tmp = `${this.filePath}.${process.pid}.${crypto.randomBytes(4).toString('hex')}.tmp`;
      fs.writeFileSync(tmp, JSON.stringify(this.entries.slice(0, MAX_HISTORY_ENTRIES), null, 2), 'utf8');
      fs.renameSync(tmp, this.filePath);
    } catch {
      // non-fatal disk persistence fallback
    }
  }

  record(input: RecordExecutionHistoryInput): ExecutionHistoryEntry {
    const cleanOrigErr = input.originalError?.trim()
      ? redactSecrets(input.originalError.trim()).slice(0, 1600)
      : undefined;
    const cleanFinalErr = input.finalError?.trim()
      ? redactSecrets(input.finalError.trim()).slice(0, 1600)
      : undefined;
    const cleanRecoverySummary = input.recoverySummary?.trim()
      ? redactSecrets(input.recoverySummary.trim()).slice(0, 600)
      : undefined;

    const cleanSwitches: ExecutionProviderSwitch[] = (input.providerSwitches || []).map((sw) => ({
      timestamp: sw.timestamp || new Date().toISOString(),
      fromProvider: String(sw.fromProvider || '-'),
      fromModel: String(sw.fromModel || '-'),
      toProvider: String(sw.toProvider || '-'),
      toModel: String(sw.toModel || '-'),
      reason: redactSecrets(String(sw.reason || 'Fallback automático')).slice(0, 400),
      errorCategory: sw.errorCategory,
    }));

    const retries = Math.max(0, Math.round(input.retries ?? 0));
    const keyRotations = Math.max(0, Math.round(input.keyRotations ?? 0));

    let status: ExecutionStatus = input.status;
    const hadRecoverySignals =
      Boolean(input.recovered) ||
      Boolean(cleanOrigErr) ||
      retries > 0 ||
      keyRotations > 0 ||
      cleanSwitches.length > 0;

    if (status === 'success' && (Boolean(cleanOrigErr) || Boolean(input.recovered) || cleanSwitches.length > 0)) {
      status = 'recovered';
    }

    const recovered = status === 'recovered' || (hadRecoverySignals && status !== 'failed' && status !== 'cancelled');
    const outcome: ExecutionOutcome =
      status === 'success' || status === 'recovered' ? 'good' : 'bad';

    const sanitizedMeta = input.metadata
      ? (sanitizeForExport(input.metadata) as Record<string, string | number | boolean>)
      : undefined;

    const entry: ExecutionHistoryEntry = {
      id: input.id?.trim() || `exec-${crypto.randomUUID()}`,
      ownerUid: input.ownerUid?.trim() || 'local',
      timestamp: input.timestamp || new Date().toISOString(),
      finishedAt: input.finishedAt || new Date().toISOString(),
      source: input.source,
      runId: input.runId,
      sessionId: input.sessionId,
      taskId: input.taskId,
      agentId: input.agentId,
      agentName: String(input.agentName || 'Sistema'),
      operation: redactSecrets(String(input.operation || 'execution')).slice(0, 200),
      componentOrFile: input.componentOrFile
        ? redactSecrets(input.componentOrFile).slice(0, 260)
        : undefined,
      providerName: String(input.providerName || '-'),
      modelId: String(input.modelId || '-'),
      initialProviderName: input.initialProviderName,
      initialModelId: input.initialModelId,
      outcome,
      status,
      durationMs: Math.max(0, Math.round(input.durationMs ?? 0)),
      retries,
      keyRotations,
      providerSwitches: cleanSwitches,
      recovered,
      originalError: cleanOrigErr,
      originalErrorCategory: input.originalErrorCategory,
      finalError: cleanFinalErr,
      recoverySummary:
        cleanRecoverySummary ||
        (recovered
          ? cleanSwitches.length > 0
            ? `Recuperado mediante cambio de proveedor (${cleanSwitches[0].fromProvider} → ${input.providerName})`
            : retries > 0
              ? `Recuperado tras ${retries} reintento(s)`
              : keyRotations > 0
                ? `Recuperado tras ${keyRotations} rotación(es) de API Key`
                : undefined
          : undefined),
      metadata: sanitizedMeta,
    };

    const existingIdx = this.entries.findIndex((e) => e.id === entry.id);
    if (existingIdx >= 0) {
      this.entries[existingIdx] = entry;
    } else {
      this.entries.unshift(entry);
    }
    if (this.entries.length > MAX_HISTORY_ENTRIES) {
      this.entries = this.entries.slice(0, MAX_HISTORY_ENTRIES);
    }
    this.saveToDisk();
    return entry;
  }

  private scopeEntries(ownerUid?: string): ExecutionHistoryEntry[] {
    const uid = ownerUid?.trim();
    if (!uid || uid === '*') {
      return this.entries;
    }
    return this.entries.filter((e) => (e.ownerUid || 'local') === uid);
  }

  list(filter: ExecutionHistoryFilter = {}): ExecutionHistoryEntry[] {
    let items = this.scopeEntries(filter.ownerUid);

    if (filter.outcome) {
      items = items.filter((e) => e.outcome === filter.outcome);
    }
    if (filter.status) {
      items = items.filter((e) => e.status === filter.status);
    }
    if (filter.source) {
      items = items.filter((e) => e.source === filter.source);
    }
    if (filter.agentName) {
      const target = filter.agentName.toLowerCase();
      items = items.filter((e) => e.agentName.toLowerCase() === target);
    }
    if (filter.providerName) {
      const target = filter.providerName.toLowerCase();
      items = items.filter(
        (e) =>
          e.providerName.toLowerCase() === target ||
          (e.initialProviderName?.toLowerCase() === target)
      );
    }
    if (filter.modelId) {
      const target = filter.modelId.toLowerCase();
      items = items.filter(
        (e) =>
          e.modelId.toLowerCase() === target ||
          (e.initialModelId?.toLowerCase() === target)
      );
    }
    if (filter.search) {
      const q = filter.search.trim().toLowerCase();
      if (q) {
        items = items.filter((e) =>
          [
            e.agentName,
            e.operation,
            e.componentOrFile || '',
            e.providerName,
            e.modelId,
            e.originalError || '',
            e.finalError || '',
            e.recoverySummary || '',
          ]
            .join(' ')
            .toLowerCase()
            .includes(q)
        );
      }
    }

    const limit = Math.max(1, Math.min(500, filter.limit ?? 200));
    return items.slice(0, limit);
  }

  getSummary(ownerUid?: string): ExecutionHistorySummary {
    const items = this.scopeEntries(ownerUid);
    const total = items.length;
    const good = items.filter((e) => e.outcome === 'good').length;
    const bad = items.filter((e) => e.outcome === 'bad').length;
    const success = items.filter((e) => e.status === 'success').length;
    const recovered = items.filter((e) => e.status === 'recovered').length;
    const failed = items.filter((e) => e.status === 'failed').length;
    const cancelled = items.filter((e) => e.status === 'cancelled').length;
    const totalRetries = items.reduce((acc, e) => acc + (e.retries || 0), 0);
    const totalProviderSwitches = items.reduce(
      (acc, e) => acc + (e.providerSwitches?.length || 0),
      0
    );
    const avgDurationMs =
      total > 0
        ? Math.round(items.reduce((acc, e) => acc + (e.durationMs || 0), 0) / total)
        : 0;

    return {
      total,
      good,
      bad,
      success,
      recovered,
      failed,
      cancelled,
      totalRetries,
      totalProviderSwitches,
      avgDurationMs,
      distinct: {
        agents: Array.from(new Set(items.map((e) => e.agentName).filter(Boolean))).sort(),
        providers: Array.from(new Set(items.map((e) => e.providerName).filter(Boolean))).sort(),
        models: Array.from(new Set(items.map((e) => e.modelId).filter(Boolean))).sort(),
      },
    };
  }
}
