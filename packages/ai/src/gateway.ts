import { createHash } from 'node:crypto';
import { CONTENT_VERSION, normalizeText } from '@medstudy/content';
import { AnthropicProvider, SYSTEM_PROMPT, buildUserTurn, type ModelRoute, type ParsedResponse } from './anthropic';
import { LOCAL_PROVIDER, evaluatePending, localProfessor } from './local';
import { PLANS, monthKey, monthStart, type PlanId } from './plans';
import { DEFAULT_USD_TO_EUR, estimateTokens, maxCostEur } from './pricing';
import { WEAK_SCORE, contentIndex, type ContentIndex } from './retrieval';
import { REAL_PATIENT_REFUSAL, isRealPatientRequest } from './safety';
import type { AiTask, RetrievedItem, TutorReply, TutorRequest } from './types';

/* ─────────────────────────────── Storage ─────────────────────────────── */

export interface UsageTotals {
  /** Paid, uncached calls. */
  messages: number;
  /** Paid, uncached calls routed to the deeper model. */
  deepTasks: number;
  costEur: number;
}

export interface UsageRow {
  userId: string | null;
  /** The route actually used (a deep task downgraded to chat is recorded as tutor_chat). */
  task: AiTask;
  provider: 'local' | 'anthropic';
  model: string;
  inputTokens: number;
  outputTokens: number;
  costEur: number;
  cached: boolean;
  latencyMs: number;
  status: 'ok' | 'error' | 'blocked';
  createdAt: Date;
}

export interface CachedAnswer {
  reply: Pick<TutorReply, 'text' | 'citations' | 'actions' | 'uncertainty' | 'followUp'>;
  model: string;
  createdAt: string;
}

/**
 * Persistence the gateway needs. The web server implements it on the
 * ai_usage, ai_cache, app_settings and audit_log tables; tests use
 * MemoryAiStore.
 */
export interface AiStore {
  paidUsageSince(userId: string | null, since: Date): Promise<UsageTotals>;
  recordUsage(row: UsageRow): Promise<void>;
  cacheGet(key: string): Promise<CachedAnswer | null>;
  cachePut(key: string, value: CachedAnswer): Promise<void>;
  getSetting(key: string): Promise<unknown>;
  setSetting(key: string, value: unknown): Promise<void>;
  audit(action: string, target: string | null, payload: Record<string, unknown>): Promise<void>;
}

export class MemoryAiStore implements AiStore {
  rows: UsageRow[] = [];
  cache = new Map<string, CachedAnswer>();
  settings = new Map<string, unknown>();
  audits: { action: string; target: string | null; payload: Record<string, unknown> }[] = [];

  async paidUsageSince(userId: string | null, since: Date): Promise<UsageTotals> {
    const rows = this.rows.filter(
      (r) => r.provider === 'anthropic' && r.createdAt >= since && (userId === null || r.userId === userId),
    );
    const billed = rows.filter((r) => !r.cached);
    return {
      messages: billed.length,
      deepTasks: billed.filter((r) => r.task !== 'tutor_chat').length,
      costEur: rows.reduce((s, r) => s + r.costEur, 0),
    };
  }
  async recordUsage(row: UsageRow) {
    this.rows.push(row);
  }
  async cacheGet(key: string) {
    return this.cache.get(key) ?? null;
  }
  async cachePut(key: string, value: CachedAnswer) {
    this.cache.set(key, value);
  }
  async getSetting(key: string) {
    return this.settings.get(key) ?? null;
  }
  async setSetting(key: string, value: unknown) {
    this.settings.set(key, value);
  }
  async audit(action: string, target: string | null, payload: Record<string, unknown>) {
    this.audits.push({ action, target, payload });
  }
}

/* ───────────────────────────── Rate limiting ─────────────────────────── */

/** How many requests a key may burst (`capacity`) and how fast it refills. */
export interface RateRule {
  capacity: number;
  perMinute: number;
}

export type RateDecision = { ok: true } | { ok: false; retryAfterMs: number };

/**
 * Where the gateway's rate limits live. The web server passes one backed by
 * the database, shared by every instance and kept across restarts; without
 * it the gateway keeps buckets in memory (tests, scripts).
 */
export interface RateLimiter {
  take(key: string, rule: RateRule, nowMs: number): Promise<RateDecision>;
}

/** Per-key token bucket. In-process: one bucket set per server instance. */
export class TokenBucket {
  private buckets = new Map<string, { tokens: number; at: number }>();
  constructor(
    private capacity: number,
    private perMinute: number,
  ) {}

  take(key: string, nowMs: number): { ok: true } | { ok: false; retryAfterMs: number } {
    const refill = this.perMinute / 60_000;
    const b = this.buckets.get(key) ?? { tokens: this.capacity, at: nowMs };
    b.tokens = Math.min(this.capacity, b.tokens + (nowMs - b.at) * refill);
    b.at = nowMs;
    this.buckets.set(key, b);
    if (b.tokens >= 1) {
      b.tokens -= 1;
      return { ok: true };
    }
    return { ok: false, retryAfterMs: Math.ceil((1 - b.tokens) / refill) };
  }
}

/** In-memory RateLimiter: one TokenBucket per rule. */
export class MemoryRateLimiter implements RateLimiter {
  private buckets = new Map<string, TokenBucket>();
  async take(key: string, rule: RateRule, nowMs: number): Promise<RateDecision> {
    const id = `${rule.capacity}/${rule.perMinute}`;
    let bucket = this.buckets.get(id);
    if (!bucket) this.buckets.set(id, (bucket = new TokenBucket(rule.capacity, rule.perMinute)));
    return bucket.take(key, nowMs);
  }
}

export class AiRateLimitError extends Error {
  constructor(readonly retryAfterSec: number) {
    super(`Troppe richieste in poco tempo: riprova tra ${retryAfterSec} secondi.`);
    this.name = 'AiRateLimitError';
  }
}

/* ─────────────────────────────── Gateway ─────────────────────────────── */

export interface GatewayRequest extends TutorRequest {
  plan: PlanId;
  /**
   * The student consented to sending their text to an external AI provider
   * (GDPR). Without it every answer stays on the local professor.
   */
  allowExternal?: boolean;
}

export interface BudgetAlert {
  month: string;
  level: 50 | 80 | 100;
  spentEur: number;
  budgetEur: number;
}

export interface AiStatus {
  /** "local" until the server has a key and a monthly budget above zero. */
  mode: 'local' | 'paid';
  killSwitch: boolean;
  models: { chat: string; deep: string } | null;
  /** Server-side refusal fallback on the deep route (Sonnet 5.5 and later). */
  fallbacksEnabled: boolean;
  budgetEur: number;
  spentEur: number;
  month: string;
}

export interface UserAiUsage {
  plan: PlanId;
  messagesUsed: number;
  messagesQuota: number;
  deepUsed: number;
  deepQuota: number;
  eurUsed: number;
  eurCap: number;
}

export interface GatewayOptions {
  store: AiStore;
  /**
   * Server environment. ANTHROPIC_API_KEY and AI_MONTHLY_BUDGET_EUR > 0 turn
   * the paid model on; AI_KILL_SWITCH=1 turns it off again; AI_MODEL_CHAT /
   * AI_MODEL_DEEP override the routes; AI_USD_TO_EUR and AI_RATE_PER_MINUTE
   * tune accounting and rate limiting.
   */
  env?: Record<string, string | undefined>;
  /** Injected for tests; created from the key otherwise. */
  provider?: Pick<AnthropicProvider, 'respond' | 'routes'> | null;
  /** Shared rate limits (the web server's are in the database); in memory when absent. */
  limiter?: RateLimiter;
  index?: ContentIndex;
  now?: () => Date;
  onAlert?: (alert: BudgetAlert) => void;
}

const CACHE_TTL_MS = 30 * 24 * 3600 * 1000;
const KILL_SWITCH_KEY = 'ai.kill_switch';
const ALERT_KEY = 'ai.budget_alert';

export const NOTICES = {
  consent:
    'Per usare il Professore AI serve il tuo consenso all’invio dei messaggi al fornitore AI (Profilo › Privacy): intanto ti risponde il professore offline.',
  killSwitch:
    'Il Professore AI è sospeso in questo momento: ti rispondo con il professore offline sulle schede curate.',
  quota: (n: number, plan: string) =>
    `Hai usato i ${n} messaggi del Professore AI inclusi nel piano ${plan} per questo mese: continuo con il professore offline sulle schede curate.`,
  deepQuota:
    'Le analisi approfondite incluse nel tuo piano per questo mese sono esaurite: rispondo con il modello rapido.',
  userCap: 'Hai raggiunto il tetto di spesa AI del tuo piano per questo mese: continuo con il professore offline.',
  budget:
    'Il budget mensile dell’AI della piattaforma è esaurito: fino al prossimo mese rispondo con il professore offline.',
  unavailable: 'Il Professore AI non è raggiungibile in questo momento: ti rispondo con le schede curate.',
  unusable: 'La risposta del Professore AI non era utilizzabile: ti rispondo con le schede curate.',
} as const;

/** "claude-haiku-5-5" → "Claude Haiku 5.5". */
export function modelLabel(model: string): string {
  const [vendor, family, ...rest] = model.split('-');
  const cap = (w = '') => w.charAt(0).toUpperCase() + w.slice(1);
  const version = rest.filter((p) => /^\d+$/.test(p)).join('.');
  return [cap(vendor), cap(family), version].filter(Boolean).join(' ');
}

const truthy = (v: string | undefined) => v === '1' || v?.toLowerCase() === 'true';

/**
 * The only way the app reaches a model. It enforces, in order: rate limits,
 * the real-patient refusal, deterministic grading of pending answers, the
 * kill switch, plan quotas, the per-user and global monthly budgets (checked
 * against the worst-case cost before sending), the answer cache, and the
 * fallback to the free local professor on any error.
 */
export class AiGateway {
  private store: AiStore;
  private provider: Pick<AnthropicProvider, 'respond' | 'routes'> | null;
  private index: ContentIndex;
  private now: () => Date;
  private limiter: RateLimiter;
  private rateRule: RateRule;
  private budgetEur: number;
  private envKill: boolean;
  private onAlert?: (alert: BudgetAlert) => void;

  constructor(opts: GatewayOptions) {
    const env = opts.env ?? {};
    this.store = opts.store;
    this.index = opts.index ?? contentIndex();
    this.now = opts.now ?? (() => new Date());
    this.onAlert = opts.onAlert;
    this.budgetEur = Math.max(0, Number(env.AI_MONTHLY_BUDGET_EUR ?? 0) || 0);
    this.envKill = truthy(env.AI_KILL_SWITCH);
    const perMinute = Math.max(1, Number(env.AI_RATE_PER_MINUTE ?? 12) || 12);
    this.rateRule = { capacity: Math.min(8, perMinute), perMinute };
    this.limiter = opts.limiter ?? new MemoryRateLimiter();
    const apiKey = env.ANTHROPIC_API_KEY?.trim();
    if (opts.provider !== undefined) this.provider = this.budgetEur > 0 ? opts.provider : null;
    else
      this.provider =
        apiKey && this.budgetEur > 0
          ? new AnthropicProvider({ apiKey, env, usdToEur: Number(env.AI_USD_TO_EUR) || DEFAULT_USD_TO_EUR })
          : null;
  }

  async killSwitchOn(): Promise<boolean> {
    return this.envKill || (await this.store.getSetting(KILL_SWITCH_KEY)) === true;
  }

  async setKillSwitch(on: boolean, actorUserId: string | null): Promise<void> {
    await this.store.setSetting(KILL_SWITCH_KEY, on);
    await this.store.audit(on ? 'ai.kill_switch.on' : 'ai.kill_switch.off', actorUserId, {});
  }

  async status(): Promise<AiStatus> {
    const now = this.now();
    const all = await this.store.paidUsageSince(null, monthStart(now));
    const routes = this.provider?.routes;
    return {
      mode: this.provider ? 'paid' : 'local',
      killSwitch: await this.killSwitchOn(),
      models: routes ? { chat: routes.tutor_chat.model, deep: routes.deep_explanation.model } : null,
      fallbacksEnabled: routes?.deep_explanation.fallbacks ?? false,
      budgetEur: this.budgetEur,
      spentEur: Math.round(all.costEur * 10_000) / 10_000,
      month: monthKey(now),
    };
  }

  async usageFor(userId: string, plan: PlanId): Promise<UserAiUsage> {
    const p = PLANS[plan];
    const mine = await this.store.paidUsageSince(userId, monthStart(this.now()));
    return {
      plan,
      messagesUsed: mine.messages,
      messagesQuota: p.quotas.aiMessagesPerMonth,
      deepUsed: mine.deepTasks,
      deepQuota: p.quotas.deepTasksPerMonth,
      eurUsed: Math.round(mine.costEur * 10_000) / 10_000,
      eurCap: p.aiMonthlyEurCap,
    };
  }

  /** Throws AiRateLimitError when the user sends too much too fast. */
  async respond(input: GatewayRequest): Promise<TutorReply> {
    const now = this.now();
    const req: GatewayRequest = { ...input, message: input.message.trim().slice(0, 4000) };
    const base = { userId: req.userId, task: req.task, createdAt: now };

    const rl = await this.limiter.take(`ai:${req.userId}`, this.rateRule, now.getTime());
    if (!rl.ok) {
      await this.store.recordUsage({ ...base, ...ZERO_LOCAL, status: 'blocked' });
      throw new AiRateLimitError(Math.max(1, Math.ceil(rl.retryAfterMs / 1000)));
    }

    if (isRealPatientRequest(req.message)) {
      await this.store.recordUsage({ ...base, ...ZERO_LOCAL, status: 'blocked' });
      return {
        text: REAL_PATIENT_REFUSAL,
        citations: [],
        actions: [],
        uncertainty: 'low',
        followUp: null,
        state: {},
        provider: LOCAL_PROVIDER,
        refused: true,
      };
    }

    // Answers to a question the professor asked are graded deterministically, whatever the provider.
    const graded = evaluatePending(req);
    if (graded) {
      await this.store.recordUsage({ ...base, ...ZERO_LOCAL, status: 'ok' });
      return graded;
    }

    const local = async (notice?: string, task: AiTask = req.task): Promise<TutorReply> => {
      const reply = localProfessor(req, this.index);
      await this.store.recordUsage({ ...base, task, ...ZERO_LOCAL, status: 'ok' });
      return notice ? { ...reply, notice } : reply;
    };

    if (!this.provider) return local();
    if (!req.allowExternal) return local(NOTICES.consent);
    if (await this.killSwitchOn()) return local(NOTICES.killSwitch);

    const plan = PLANS[req.plan] ?? PLANS.free;
    const since = monthStart(now);
    const [mine, all] = await Promise.all([
      this.store.paidUsageSince(req.userId, since),
      this.store.paidUsageSince(null, since),
    ]);
    if (mine.messages >= plan.quotas.aiMessagesPerMonth)
      return local(NOTICES.quota(plan.quotas.aiMessagesPerMonth, plan.name));

    let task = req.task;
    let notice: string | undefined;
    if (task !== 'tutor_chat' && mine.deepTasks >= plan.quotas.deepTasksPerMonth) {
      task = 'tutor_chat';
      if (plan.quotas.deepTasksPerMonth > 0) notice = NOTICES.deepQuota;
    }
    const route: ModelRoute = this.provider.routes[task];
    const sources = this.sourcesFor(req);

    const estimatedInput =
      estimateTokens(SYSTEM_PROMPT) +
      estimateTokens(buildUserTurn(req, sources)) +
      req.history.slice(-8).reduce((s, t) => s + estimateTokens(t.text) + 4, 0);
    const worstCase = maxCostEur(route.model, estimatedInput, route.maxTokens);
    if (mine.costEur + worstCase > plan.aiMonthlyEurCap) return local(NOTICES.userCap, task);
    if (all.costEur + worstCase > this.budgetEur) {
      await this.maybeAlert(now, all.costEur, 100);
      return local(NOTICES.budget, task);
    }

    const cacheKey = isCacheable(req) ? answerCacheKey(req, route.model, task, sources) : null;
    if (cacheKey) {
      const hit = await this.store.cacheGet(cacheKey);
      if (hit && now.getTime() - Date.parse(hit.createdAt) < CACHE_TTL_MS) {
        await this.store.recordUsage({
          ...base,
          task,
          provider: 'anthropic',
          model: hit.model,
          inputTokens: 0,
          outputTokens: 0,
          costEur: 0,
          cached: true,
          latencyMs: 0,
          status: 'ok',
        });
        return { ...hit.reply, state: {}, provider: paidProvider(hit.model), ...(notice ? { notice } : {}) };
      }
    }

    let parsed: ParsedResponse;
    try {
      parsed = await this.provider.respond({ ...req, task }, sources, route);
    } catch (e) {
      await this.store.recordUsage({
        ...base,
        task,
        ...ZERO_LOCAL,
        provider: 'anthropic',
        model: route.model,
        status: 'error',
      });
      await this.store.audit('ai.provider_error', req.userId, { model: route.model, error: errorName(e) });
      return local(NOTICES.unavailable, task);
    }

    const u = parsed.usage;
    await this.store.recordUsage({
      ...base,
      task,
      provider: 'anthropic',
      model: u.model,
      inputTokens: u.inputTokens + u.cacheReadTokens + u.cacheWriteTokens,
      outputTokens: u.outputTokens,
      costEur: u.costEur,
      cached: false,
      latencyMs: u.latencyMs,
      status: parsed.reply ? 'ok' : 'error',
    });
    await this.maybeAlert(now, all.costEur + u.costEur);

    if (!parsed.reply) {
      await this.store.audit('ai.unusable_output', req.userId, {
        model: u.model,
        failure: parsed.failure ?? 'unknown',
      });
      return local(NOTICES.unusable, task);
    }
    if (cacheKey)
      await this.store.cachePut(cacheKey, { reply: parsed.reply, model: u.model, createdAt: now.toISOString() });
    return { ...parsed.reply, state: {}, provider: paidProvider(u.model), ...(notice ? { notice } : {}) };
  }

  /** Reviewed content plus the student's own document chunks, best first. */
  sourcesFor(req: TutorRequest): RetrievedItem[] {
    const reviewed = this.index
      .search(req.message, { topicId: req.context.topicId, limit: 6 })
      .filter((s, i) => i < 2 || s.score >= WEAK_SCORE);
    return [...reviewed, ...(req.documentChunks ?? []).slice(0, 4)];
  }

  private async maybeAlert(now: Date, spentEur: number, force?: 100) {
    if (this.budgetEur <= 0) return;
    const ratio = spentEur / this.budgetEur;
    const level = force ?? (ratio >= 1 ? 100 : ratio >= 0.8 ? 80 : ratio >= 0.5 ? 50 : 0);
    if (!level) return;
    const month = monthKey(now);
    const prev = (await this.store.getSetting(ALERT_KEY)) as { month: string; level: number } | null;
    if (prev && prev.month === month && prev.level >= level) return;
    await this.store.setSetting(ALERT_KEY, { month, level });
    const alert: BudgetAlert = { month, level, spentEur: Math.round(spentEur * 100) / 100, budgetEur: this.budgetEur };
    await this.store.audit('ai.budget_alert', null, { ...alert });
    this.onAlert?.(alert);
  }
}

const ZERO_LOCAL = {
  provider: 'local' as const,
  model: 'local',
  inputTokens: 0,
  outputTokens: 0,
  costEur: 0,
  cached: false,
  latencyMs: 0,
};

function paidProvider(model: string): TutorReply['provider'] {
  return { id: 'anthropic', label: `Professore AI · ${modelLabel(model)}`, model };
}

function errorName(e: unknown): string {
  if (e && typeof e === 'object') {
    const status = (e as { status?: number }).status;
    return `${(e as Error).name ?? 'Error'}${status ? ` ${status}` : ''}`;
  }
  return 'Error';
}

/**
 * Only first turns over reviewed content are cached, keyed on everything that
 * reaches the prompt, so a cached answer never carries another student's data.
 */
function isCacheable(req: TutorRequest): boolean {
  return req.history.length === 0 && !req.documentChunks?.length && !req.state?.pending && !req.context.selection;
}

export function answerCacheKey(req: TutorRequest, model: string, task: AiTask, sources: RetrievedItem[]): string {
  const key = JSON.stringify([
    CONTENT_VERSION,
    model,
    task,
    req.strategy,
    req.context.environment,
    req.context.topicId ?? '',
    req.context.learner ?? {},
    req.context.exam ?? null,
    normalizeText(req.message).replace(/[^\p{L}\p{N} ]/gu, ''),
    sources.map((s) => s.id),
  ]);
  return createHash('sha256').update(key).digest('hex');
}
