import { describe, expect, it, vi } from 'vitest';
import type Anthropic from '@anthropic-ai/sdk';
import {
  AnthropicProvider,
  SYSTEM_PROMPT,
  buildParams,
  modelRoutes,
  parseResponse,
  type ModelRoute,
  type ParsedResponse,
} from './anthropic';
import { AiGateway, AiRateLimitError, MemoryAiStore, NOTICES, type GatewayRequest, type RateLimiter } from './gateway';
import { contentIndex } from './retrieval';
import type { RetrievedItem, TutorRequest } from './types';

const NOW = new Date('2026-12-01T10:00:00Z');

const request = (message: string, extra: Partial<GatewayRequest> = {}): GatewayRequest => ({
  userId: 'u1',
  plan: 'premium',
  allowExternal: true,
  task: 'tutor_chat',
  strategy: 'patient',
  message,
  context: { environment: 'professor' },
  history: [],
  ...extra,
});

function fakeMessage(body: unknown, opts: { stop?: string; model?: string } = {}): Anthropic.Beta.BetaMessage {
  return {
    id: 'msg_test',
    type: 'message',
    role: 'assistant',
    model: opts.model ?? 'claude-haiku-5-5',
    content: [{ type: 'text', text: typeof body === 'string' ? body : JSON.stringify(body), citations: null }],
    stop_reason: opts.stop ?? 'end_turn',
    stop_sequence: null,
    usage: { input_tokens: 1200, output_tokens: 300, cache_read_input_tokens: 1500, cache_creation_input_tokens: 0 },
  } as unknown as Anthropic.Beta.BetaMessage;
}

const goodBody = {
  answer: 'La mitrale si chiude quando la pressione ventricolare supera quella atriale.',
  citations: ['card:card.mitral_valve', 'card:invented'],
  uncertainty: 'low',
  follow_up: 'Quale tono cardiaco corrisponde alla sua chiusura?',
  actions: [
    {
      type: 'highlight',
      structure_id: 'mitral_valve',
      structure_ids: [],
      view: null,
      phase: null,
      experiment_id: null,
      value: null,
      diagram: null,
      topic_id: null,
      count: null,
      cards: [],
    },
    {
      type: 'highlight',
      structure_id: 'spleen',
      structure_ids: [],
      view: null,
      phase: null,
      experiment_id: null,
      value: null,
      diagram: null,
      topic_id: null,
      count: null,
      cards: [],
    },
  ],
};

/** A provider double: the gateway logic is tested without any network call or spend. */
function fakeProvider(
  impl?: (req: TutorRequest, sources: RetrievedItem[], route: ModelRoute) => Promise<ParsedResponse>,
) {
  const routes = modelRoutes({});
  const respond = vi.fn(
    impl ??
      (async (_req: TutorRequest, sources: RetrievedItem[], route: ModelRoute) =>
        parseResponse(fakeMessage(goodBody, { model: route.model }), sources, 900)),
  );
  return { routes, respond };
}

function gateway(
  opts: {
    budget?: string;
    provider?: ReturnType<typeof fakeProvider> | null;
    store?: MemoryAiStore;
    env?: Record<string, string>;
    limiter?: RateLimiter;
  } = {},
) {
  const store = opts.store ?? new MemoryAiStore();
  const alerts: unknown[] = [];
  const gw = new AiGateway({
    store,
    env: { AI_MONTHLY_BUDGET_EUR: opts.budget ?? '50', ...opts.env },
    provider: opts.provider === undefined ? fakeProvider() : opts.provider,
    limiter: opts.limiter,
    now: () => NOW,
    onAlert: (a) => alerts.push(a),
  });
  return { gw, store, alerts };
}

describe('Anthropic request and response mapping', () => {
  const sources = contentIndex().search('Perché si chiude la mitrale?', { limit: 3 });

  it('caches the stable system prompt and asks for the reply schema', () => {
    const routes = modelRoutes({});
    const p = buildParams(request('Perché si chiude la mitrale?'), sources, routes.tutor_chat);
    expect(p.model).toBe('claude-haiku-5-5');
    expect(p.system).toEqual([{ type: 'text', text: SYSTEM_PROMPT, cache_control: { type: 'ephemeral' } }]);
    expect(p.output_config?.format?.type).toBe('json_schema');
    expect(p.output_config?.effort).toBe('low');
    expect('betas' in p).toBe(false);
    expect(p).not.toHaveProperty('temperature');
    // The prompt stays above the minimum cacheable prefix.
    expect(SYSTEM_PROMPT.length / 3.5).toBeGreaterThan(512);
  });

  it('enables the server-side refusal fallback on the Sonnet 5.5 route only', () => {
    const routes = modelRoutes({});
    const p = buildParams(request('x', { task: 'deep_explanation' }), sources, routes.deep_explanation);
    expect(p.model).toBe('claude-sonnet-5-5');
    expect(p).toMatchObject({ betas: ['server-side-fallback-2026-07-01'], fallbacks: 'default' });
    expect(modelRoutes({ AI_MODEL_DEEP: 'claude-haiku-5-5' }).deep_explanation.fallbacks).toBe(false);
  });

  it('starts the conversation with a user turn and keeps the last eight turns', () => {
    const history = Array.from({ length: 11 }, (_, i) => ({
      role: i % 2 ? ('student' as const) : ('professor' as const),
      text: `t${i}`,
    }));
    const p = buildParams(request('domanda', { history }), sources, modelRoutes({}).tutor_chat);
    expect(p.messages[0]!.role).toBe('user');
    expect(p.messages.length).toBeLessThanOrEqual(9);
    const last = p.messages.at(-1)!.content as string;
    expect(last).toMatch(/<fonti>/);
    expect(last).toMatch(/\[card:card\.mitral_valve\]/);
  });

  it('keeps only citations that were provided and only whitelisted actions', () => {
    const parsed = parseResponse(fakeMessage(goodBody), sources, 800, 1);
    expect(parsed.reply?.citations.map((c) => c.id)).toEqual(['card:card.mitral_valve']);
    expect(parsed.reply?.actions).toEqual([{ type: 'highlight', structureId: 'mitral_valve' }]);
    expect(parsed.usage.costEur).toBeCloseTo((1200 * 0.1 + 300 * 0.5 + 1500 * 0.01) / 1e6, 9);
  });

  it('never claims low uncertainty without a real citation', () => {
    const parsed = parseResponse(fakeMessage({ ...goodBody, citations: ['card:invented'] }), sources, 800);
    expect(parsed.reply?.uncertainty).toBe('medium');
  });

  it('returns no reply (but still bills) on refusal, truncation or invalid output', () => {
    expect(parseResponse(fakeMessage(goodBody, { stop: 'refusal' }), sources, 1)).toMatchObject({
      reply: null,
      failure: 'refusal',
    });
    expect(parseResponse(fakeMessage(goodBody, { stop: 'max_tokens' }), sources, 1)).toMatchObject({
      reply: null,
      failure: 'max_tokens',
    });
    const bad = parseResponse(fakeMessage('not json'), sources, 1);
    expect(bad).toMatchObject({ reply: null, failure: 'invalid_output' });
    expect(bad.usage.costEur).toBeGreaterThan(0);
  });

  it('sends the request through the SDK beta messages endpoint', async () => {
    const create = vi.fn(async () => fakeMessage(goodBody));
    const provider = new AnthropicProvider({ apiKey: 'test', client: { beta: { messages: { create } } } as never });
    const out = await provider.respond(request('Perché si chiude la mitrale?'), sources);
    expect(create).toHaveBeenCalledTimes(1);
    expect((create.mock.calls[0] as unknown[])[0]).toMatchObject({ model: 'claude-haiku-5-5', max_tokens: 4000 });
    expect(out.reply?.text).toMatch(/mitrale/);
  });
});

describe('AI gateway', () => {
  it('stays on the free local professor without a key or budget', async () => {
    const { gw, store } = gateway({ provider: null });
    const r = await gw.respond(request('Perché si chiude la mitrale?'));
    expect(r.provider.id).toBe('local');
    expect(r.notice).toBeUndefined();
    expect(store.rows.at(-1)).toMatchObject({ provider: 'local', costEur: 0 });
    expect((await gw.status()).mode).toBe('local');
    // A provider with a zero budget is never used either.
    const zero = gateway({ budget: '0' });
    expect((await zero.gw.respond(request('Perché si chiude la mitrale?'))).provider.id).toBe('local');
  });

  it('answers with the paid model inside quota and records the cost', async () => {
    const { gw, store } = gateway();
    const r = await gw.respond(request('Perché si chiude la mitrale?'));
    expect(r.provider).toMatchObject({ id: 'anthropic', label: 'Professore AI · Claude Haiku 5.5' });
    expect(r.citations.map((c) => c.id)).toEqual(['card:card.mitral_valve']);
    const row = store.rows.at(-1)!;
    expect(row).toMatchObject({ provider: 'anthropic', model: 'claude-haiku-5-5', status: 'ok', cached: false });
    expect(row.costEur).toBeGreaterThan(0);
    const usage = await gw.usageFor('u1', 'premium');
    expect(usage).toMatchObject({ messagesUsed: 1, messagesQuota: 400 });
  });

  it('never sends text to the provider without the student’s consent', async () => {
    const provider = fakeProvider();
    const { gw } = gateway({ provider });
    const r = await gw.respond(request('Perché si chiude la mitrale?', { allowExternal: false }));
    expect(r.provider.id).toBe('local');
    expect(r.notice).toBe(NOTICES.consent);
    expect(provider.respond).not.toHaveBeenCalled();
  });

  it('refuses real-patient requests before any provider call', async () => {
    const provider = fakeProvider();
    const { gw } = gateway({ provider });
    const r = await gw.respond(request('Mio padre ha un dolore al petto, che farmaco gli do?'));
    expect(r.refused).toBe(true);
    expect(r.text).toMatch(/112/);
    expect(provider.respond).not.toHaveBeenCalled();
  });

  it('grades pending answers locally even when the paid model is on', async () => {
    const provider = fakeProvider();
    const { gw } = gateway({ provider });
    const r = await gw.respond(
      request('vero', { state: { pending: { kind: 'question', questionId: 'q.anat.mitral_leaflets' } } }),
    );
    expect(r.evaluation?.questionId).toBe('q.anat.mitral_leaflets');
    expect(provider.respond).not.toHaveBeenCalled();
  });

  it('honours the kill switch from settings and from the environment', async () => {
    const provider = fakeProvider();
    const { gw } = gateway({ provider });
    await gw.setKillSwitch(true, 'admin');
    const r = await gw.respond(request('Perché si chiude la mitrale?'));
    expect(r.provider.id).toBe('local');
    expect(r.notice).toBe(NOTICES.killSwitch);
    expect(provider.respond).not.toHaveBeenCalled();
    const env = gateway({ env: { AI_KILL_SWITCH: '1' } });
    expect((await env.gw.respond(request('Perché si chiude la mitrale?'))).notice).toBe(NOTICES.killSwitch);
  });

  it('falls back to the offline professor when the monthly message quota is used', async () => {
    const store = new MemoryAiStore();
    for (let i = 0; i < 40; i++)
      store.rows.push({
        userId: 'u1',
        task: 'tutor_chat',
        provider: 'anthropic',
        model: 'claude-haiku-5-5',
        inputTokens: 1,
        outputTokens: 1,
        costEur: 0.0001,
        cached: false,
        latencyMs: 1,
        status: 'ok',
        createdAt: NOW,
      });
    const provider = fakeProvider();
    const { gw } = gateway({ provider, store });
    const r = await gw.respond(request('Perché si chiude la mitrale?', { plan: 'free' }));
    expect(r.provider.id).toBe('local');
    expect(r.notice).toMatch(/40 messaggi/);
    // Usage from last month does not count.
    const old = new MemoryAiStore();
    old.rows = store.rows.map((x) => ({ ...x, createdAt: new Date('2026-11-15T00:00:00Z') }));
    const fresh = gateway({ store: old });
    expect((await fresh.gw.respond(request('Perché si chiude la mitrale?', { plan: 'free' }))).provider.id).toBe(
      'anthropic',
    );
  });

  it('routes deep tasks to the chat model when the plan has no deep quota', async () => {
    const provider = fakeProvider();
    const { gw } = gateway({ provider });
    await gw.respond(request('Spiegami in profondità il ciclo cardiaco', { plan: 'free', task: 'deep_explanation' }));
    expect(provider.respond.mock.calls[0]![2].model).toBe('claude-haiku-5-5');
    await gw.respond(
      request('Spiegami in profondità il ciclo cardiaco', { plan: 'pro', task: 'deep_explanation', userId: 'u2' }),
    );
    expect(provider.respond.mock.calls[1]![2].model).toBe('claude-sonnet-5-5');
  });

  it('checks the worst-case cost against the global budget before sending', async () => {
    const provider = fakeProvider();
    const { gw, alerts, store } = gateway({ provider, budget: '0.0001' });
    const r = await gw.respond(request('Perché si chiude la mitrale?'));
    expect(r.provider.id).toBe('local');
    expect(r.notice).toBe(NOTICES.budget);
    expect(provider.respond).not.toHaveBeenCalled();
    expect(alerts).toEqual([expect.objectContaining({ level: 100 })]);
    expect(store.audits.some((a) => a.action === 'ai.budget_alert')).toBe(true);
  });

  it('enforces the per-user monthly cap of the plan', async () => {
    const store = new MemoryAiStore();
    store.rows.push({
      userId: 'u1',
      task: 'tutor_chat',
      provider: 'anthropic',
      model: 'claude-haiku-5-5',
      inputTokens: 1,
      outputTokens: 1,
      costEur: 0.25,
      cached: false,
      latencyMs: 1,
      status: 'ok',
      createdAt: NOW,
    });
    const { gw } = gateway({ store });
    const r = await gw.respond(request('Perché si chiude la mitrale?', { plan: 'free' }));
    expect(r.notice).toBe(NOTICES.userCap);
  });

  it('raises budget alerts at 50, 80 and 100 percent once per month', async () => {
    const store = new MemoryAiStore();
    const { gw, alerts } = gateway({ store, budget: '1' });
    const spend = (eur: number) =>
      store.rows.push({
        userId: 'other',
        task: 'tutor_chat',
        provider: 'anthropic',
        model: 'claude-haiku-5-5',
        inputTokens: 1,
        outputTokens: 1,
        costEur: eur,
        cached: false,
        latencyMs: 1,
        status: 'ok',
        createdAt: NOW,
      });
    spend(0.5);
    await gw.respond(request('Perché si chiude la mitrale?'));
    await gw.respond(request('Perché si chiude la tricuspide?', { userId: 'u3' }));
    spend(0.3);
    await gw.respond(request('cos è il precarico', { userId: 'u4' }));
    expect(alerts.map((a) => (a as { level: number }).level)).toEqual([50, 80]);
  });

  it('serves repeated first-turn questions from the cache at no cost', async () => {
    const provider = fakeProvider();
    const { gw, store } = gateway({ provider });
    const a = await gw.respond(request('Perché si chiude la mitrale?'));
    const b = await gw.respond(request('perché si chiude la mitrale', { userId: 'u9' }));
    expect(provider.respond).toHaveBeenCalledTimes(1);
    expect(b.text).toBe(a.text);
    expect(store.rows.at(-1)).toMatchObject({ cached: true, costEur: 0 });
    // Follow-up turns are personal and never cached.
    await gw.respond(request('Perché si chiude la mitrale?', { history: [{ role: 'student', text: 'ciao' }] }));
    expect(provider.respond).toHaveBeenCalledTimes(2);
  });

  it('falls back to the offline professor on provider errors and unusable output', async () => {
    const failing = fakeProvider(async () => {
      throw Object.assign(new Error('overloaded'), { name: 'InternalServerError', status: 529 });
    });
    const one = gateway({ provider: failing });
    const r1 = await one.gw.respond(request('Perché si chiude la mitrale?'));
    expect(r1).toMatchObject({ notice: NOTICES.unavailable, provider: { id: 'local' } });
    expect(one.store.audits).toEqual([
      expect.objectContaining({
        action: 'ai.provider_error',
        payload: { model: 'claude-haiku-5-5', error: 'InternalServerError 529' },
      }),
    ]);

    const refusing = fakeProvider(async (_req, sources) =>
      parseResponse(fakeMessage(goodBody, { stop: 'refusal' }), sources, 10),
    );
    const two = gateway({ provider: refusing });
    const r2 = await two.gw.respond(request('Perché si chiude la mitrale?'));
    expect(r2.notice).toBe(NOTICES.unusable);
    // The refused call was billed and is in the ledger.
    expect(two.store.rows.find((x) => x.provider === 'anthropic')).toMatchObject({ status: 'error' });
  });

  it('rate-limits bursts per user', async () => {
    const { gw } = gateway({ provider: null, env: { AI_RATE_PER_MINUTE: '6' } });
    for (let i = 0; i < 6; i++) await gw.respond(request('cos è il precarico'));
    await expect(gw.respond(request('cos è il precarico'))).rejects.toBeInstanceOf(AiRateLimitError);
    // Another user is not affected.
    await expect(gw.respond(request('cos è il precarico', { userId: 'u2' }))).resolves.toBeTruthy();
  });

  it('uses the injected shared limiter and records refusals as blocked', async () => {
    const calls: string[] = [];
    const limiter = {
      async take(key: string, rule: { capacity: number; perMinute: number }) {
        calls.push(`${key} ${rule.capacity}/${rule.perMinute}`);
        return calls.length > 2 ? { ok: false as const, retryAfterMs: 4_200 } : { ok: true as const };
      },
    };
    const { gw, store } = gateway({ provider: null, env: { AI_RATE_PER_MINUTE: '20' }, limiter });
    await gw.respond(request('cos è il precarico'));
    await gw.respond(request('cos è il precarico'));
    const refused = await gw.respond(request('cos è il precarico')).catch((e: unknown) => e);
    expect(refused).toBeInstanceOf(AiRateLimitError);
    expect((refused as AiRateLimitError).retryAfterSec).toBe(5);
    expect(calls).toEqual(['ai:u1 8/20', 'ai:u1 8/20', 'ai:u1 8/20']);
    expect(store.rows.at(-1)).toMatchObject({ status: 'blocked', provider: 'local' });
  });

  it('reports status for the admin page', async () => {
    const { gw } = gateway();
    await gw.respond(request('Perché si chiude la mitrale?'));
    const s = await gw.status();
    expect(s).toMatchObject({
      mode: 'paid',
      killSwitch: false,
      models: { chat: 'claude-haiku-5-5', deep: 'claude-sonnet-5-5' },
      fallbacksEnabled: true,
      budgetEur: 50,
      month: '2026-12',
    });
    expect(s.spentEur).toBeGreaterThan(0);
  });
});
