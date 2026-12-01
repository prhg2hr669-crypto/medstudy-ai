import {
  ANATOMY_STRUCTURES,
  CARD_BY_TOPIC,
  GRAPH,
  ORAL_RUBRICS,
  QUESTIONS,
  QUESTION_BY_ID,
  TOPIC_BY_ID,
  normalizeText,
  pathTo,
  type KnowledgeCard,
  type Question,
} from '@medstudy/content';
import { buildOralReport, evaluateOralAnswer, gradeAnswer, type AnswerResponse } from '@medstudy/learning';
import { EXPERIMENTS } from '@medstudy/physio';
import { CONFIDENT_SCORE, MIN_COVERAGE, WEAK_SCORE, contentIndex, type ContentIndex } from './retrieval';
import { STRATEGY_INFO } from './strategies';
import {
  sanitizeActions,
  type RetrievedItem,
  type SceneAction,
  type TutorReply,
  type TutorRequest,
  type TutorState,
  type Uncertainty,
} from './types';

export const LOCAL_PROVIDER = { id: 'local' as const, label: 'Professore offline · schede revisionate' };

const LETTERS = ['a', 'b', 'c', 'd', 'e'];
const title = (id: string) => TOPIC_BY_ID.get(id)?.titleIt ?? id;

function formatQuestion(q: Question): string {
  if (q.type === 'mcq' || q.type === 'clinical') {
    const vignette = q.type === 'clinical' ? `${q.vignette}\n\n` : '';
    return `${vignette}${q.stem}\n${q.options.map((o) => `${o.id}) ${o.text}`).join('\n')}`;
  }
  if (q.type === 'true_false') return `Vero o falso? ${q.stem}`;
  return q.stem;
}

/** Parse a student's reply to a pending question; null when it is clearly a new question instead. */
export function parseAnswer(q: Question, message: string): AnswerResponse | null {
  const t = normalizeText(message);
  if (q.type === 'mcq' || q.type === 'clinical') {
    const m =
      t.match(/^(?:risposta|opzione|la|e la)?\s*([a-e])(?:[).:,\s]|$)/) ??
      t.match(/\b(?:risposta|opzione)\s+([a-e])\b/);
    if (m) return { type: q.type, optionId: m[1]! };
    const byText = q.options.find((o) => t.includes(normalizeText(o.text).slice(0, 40)));
    if (byText) return { type: q.type, optionId: byText.id };
    return null;
  }
  if (q.type === 'true_false') {
    if (/^(vero|si|giusto|corretto)\b/.test(t)) return { type: 'true_false', value: true };
    if (/^(falso|no|sbagliato)\b/.test(t)) return { type: 'true_false', value: false };
    return null;
  }
  if (t.endsWith('?') && t.split(' ').length > 6) return null;
  return q.type === 'completion' ? { type: 'completion', text: message } : { type: 'open', text: message };
}

function questionsFor(topicId: string): Question[] {
  return QUESTIONS.filter((q) => q.topicId === topicId);
}

function pickQuestion(topicId: string, prefer: Question['type'][], seed: string): Question | undefined {
  const pool = questionsFor(topicId);
  if (!pool.length) return undefined;
  const ordered = [...pool].sort((a, b) => {
    const pa = prefer.indexOf(a.type);
    const pb = prefer.indexOf(b.type);
    return (pa === -1 ? 9 : pa) - (pb === -1 ? 9 : pb);
  });
  const best = ordered.filter((q) => prefer.indexOf(q.type) === prefer.indexOf(ordered[0]!.type));
  // Deterministic rotation so repeated questions on a topic do not always ask the same item.
  const h = [...seed].reduce((s, c) => (s * 31 + c.charCodeAt(0)) >>> 0, 7);
  return best[h % best.length];
}

/** Visual actions that the scene can really perform for a topic. */
export function actionsForTopic(topicId: string, environment: string): SceneAction[] {
  const actions: unknown[] = [];
  const structures = ANATOMY_STRUCTURES.filter((s) => s.topicId === topicId);
  if (structures.length === 1) actions.push({ type: 'highlight', structureId: structures[0]!.id });
  else if (structures.length > 1) actions.push({ type: 'isolate', structureIds: structures.map((s) => s.id) });
  if (['cv.physio.cardiac_cycle', 'cv.physio.wiggers', 'cv.physio.heart_sounds'].includes(topicId)) {
    actions.push({ type: 'open_diagram', diagram: 'wiggers' });
    actions.push({ type: 'play_phase', phase: 'isovolumetric_contraction' });
  }
  if (['cv.physio.pv_loop', 'cv.physio.contractility', 'cv.physio.afterload', 'cv.physio.preload'].includes(topicId))
    actions.push({ type: 'open_diagram', diagram: 'pv_loop' });
  if (topicId.startsWith('cv.ep')) actions.push({ type: 'open_diagram', diagram: 'ecg' });
  const exp = EXPERIMENTS.find((e) => e.topicId === topicId);
  if (exp && (environment === 'heartlab' || environment === 'biolab'))
    actions.push({ type: 'set_param', experimentId: exp.id, value: exp.suggested });
  if (questionsFor(topicId).length)
    actions.push({ type: 'quiz_me', topicId, count: Math.min(3, questionsFor(topicId).length) });
  const cards = questionsFor(topicId)
    .slice(0, 3)
    .map((q) => ({
      front: q.type === 'true_false' ? `Vero o falso? ${q.stem}` : q.stem,
      back:
        q.type === 'mcq' || q.type === 'clinical'
          ? q.options.find((o) => o.id === q.correct)!.text
          : q.type === 'true_false'
            ? `${q.correct ? 'Vero' : 'Falso'}. ${q.explanation}`
            : q.type === 'completion'
              ? q.answers[0]!
              : q.modelAnswer,
    }));
  if (cards.length) actions.push({ type: 'create_flashcards', topicId, cards });
  return sanitizeActions(actions);
}

function citationsFrom(items: RetrievedItem[]) {
  const seen = new Set<string>();
  return items
    .filter((i) => (seen.has(i.id) ? false : (seen.add(i.id), true)))
    .map((i) => ({ id: i.id, title: i.title, source: i.source }));
}

function reply(partial: Omit<TutorReply, 'provider'>): TutorReply {
  return { ...partial, provider: LOCAL_PROVIDER };
}

/** Grade the student's answer to the question the professor asked last turn; null when there is none to grade. */
export function evaluatePending(req: TutorRequest): TutorReply | null {
  const pending = req.state?.pending;
  if (!pending) return null;

  if (pending.kind === 'question') {
    const q = QUESTION_BY_ID.get(pending.questionId);
    if (!q) return null;
    const answer = parseAnswer(q, req.message);
    if (!answer) return null;
    const g = gradeAnswer(q, answer);
    const head =
      g.outcome === 'correct' ? 'Corretto.' : g.outcome === 'partial' ? 'Risposta parziale.' : 'Non proprio.';
    const parts = [head];
    if (q.type === 'mcq' || q.type === 'clinical') {
      parts.push(g.feedback);
      if (g.outcome !== 'correct') parts.push(`Risposta corretta: ${g.correctAnswer}.`);
    } else if (q.type === 'open') {
      parts.push(g.feedback);
    } else if (g.outcome !== 'correct') {
      parts.push(`Risposta corretta: ${g.correctAnswer}.`);
    }
    parts.push(q.explanation);
    if (req.strategy !== 'rapid') parts.push(`Come ragionare: ${q.reasoning}`);
    if (g.outcome !== 'correct')
      parts.push('Vuoi che te lo rispieghi in un altro modo, o che te ne aggiunga una flashcard?');
    return reply({
      text: parts.join('\n\n'),
      citations: [
        {
          id: `question:${q.id}`,
          title: 'Banca domande MedStudy AI (bozza)',
          source: q.sources.map((s) => s.sourceId).join('; '),
        },
      ],
      actions: actionsForTopic(q.topicId, req.context.environment).filter((a) => a.type !== 'quiz_me'),
      uncertainty: 'low',
      followUp: null,
      state: {},
      evaluation: { outcome: g.outcome, topicId: q.topicId, questionId: q.id },
    });
  }

  const rubric = ORAL_RUBRICS.find((r) => r.id === pending.rubricId);
  const rq = rubric?.questions[pending.questionIndex];
  if (!rubric || !rq) return null;
  const ev = evaluateOralAnswer(rq, req.message);
  const lines: string[] = [];
  if (ev.tooShort) lines.push('Risposta troppo breve per valutarla: all’esame serve un’esposizione articolata.');
  if (ev.covered.length) lines.push(`Punti toccati: ${ev.covered.map((c) => c.text.toLowerCase()).join('; ')}.`);
  if (ev.misconceptions.length) lines.push(`Imprecisione: ${ev.misconceptions.join(' ')}`);
  const outcome =
    ev.coverage >= 0.75 && !ev.misconceptions.length ? 'correct' : ev.coverage >= 0.35 ? 'partial' : 'incorrect';
  let state: TutorState = {};
  let followUp: string | null = null;
  if (ev.missing.length && !pending.followUpAsked) {
    followUp = ev.followUp;
    lines.push(followUp!);
    state = { pending: { ...pending, followUpAsked: true } };
  } else if (pending.questionIndex + 1 < rubric.questions.length) {
    if (ev.missing.length) lines.push(`Mancava: ${ev.missing.map((m) => m.text.toLowerCase()).join('; ')}.`);
    const next = rubric.questions[pending.questionIndex + 1]!;
    lines.push(`Passiamo oltre. ${next.prompt}`);
    followUp = next.prompt;
    state = {
      pending: { kind: 'oral', rubricId: rubric.id, questionIndex: pending.questionIndex + 1, followUpAsked: false },
    };
  } else {
    const report = buildOralReport(rubric, [ev]);
    if (ev.missing.length) lines.push(`Mancava: ${ev.missing.map((m) => m.text.toLowerCase()).join('; ')}.`);
    lines.push(
      `Fine dell’interrogazione su “${rubric.title}”. ${report.summary} Per il resoconto completo usa il simulatore d’esame orale.`,
    );
  }
  return reply({
    text: lines.join('\n\n'),
    citations: rubric.sources.map((s, i) => ({
      id: `rubric:${rubric.id}:${i}`,
      title: rubric.title,
      source: s.sourceId + (s.locator ? `, ${s.locator}` : ''),
    })),
    actions: [],
    uncertainty: 'low',
    followUp,
    state,
    evaluation: { outcome, topicId: rq.topicId, questionId: rq.id },
  });
}

function cardFor(topicId: string | undefined): KnowledgeCard | undefined {
  return topicId ? CARD_BY_TOPIC.get(topicId)?.[0] : undefined;
}

/**
 * The free, deterministic professor. It answers only from the reviewed
 * layer (knowledge cards, question bank, rubrics) and from the student's
 * own documents, says so when it has nothing relevant, keeps a pending
 * question between turns and grades the answer.
 */
export function localProfessor(req: TutorRequest, index: ContentIndex = contentIndex()): TutorReply {
  const evaluated = evaluatePending(req);
  if (evaluated) return evaluated;

  const hits = index.search(req.message, { topicId: req.context.topicId, limit: 4 });
  const docs = (req.documentChunks ?? []).slice(0, 3);
  const top = hits[0];
  const topicId = top?.topicId ?? req.context.topicId;
  const best = top?.score ?? 0;
  // A strong score on the wrong subject ("ciclo di Krebs" → ciclo cardiaco) is not a match.
  const offTopic = (top?.coverage ?? 1) < MIN_COVERAGE;
  const uncertainty: Uncertainty =
    best >= CONFIDENT_SCORE && !offTopic ? 'low' : (best >= WEAK_SCORE && !offTopic) || docs.length ? 'medium' : 'high';

  if (!topicId || (uncertainty === 'high' && !docs.length)) {
    const near = req.context.topicId
      ? [req.context.topicId, ...(GRAPH.children.get(req.context.topicId) ?? [])].slice(0, 3)
      : ['cv.physio.cardiac_cycle', 'cv.heart', 'cv.path.stemi'];
    return reply({
      text:
        'Non ho materiale revisionato su questa domanda, quindi preferisco non improvvisare una risposta. ' +
        `Al momento i contenuti coprono il sistema cardiovascolare: prova a riformulare, oppure parti da ${near.map((n) => `“${title(n)}”`).join(', ')}.` +
        '\n\nSe hai caricato appunti o slide su questo argomento, li cerco anche lì: chiedimelo dalla sezione Documenti.',
      citations: [],
      actions: [],
      uncertainty: 'high',
      followUp: null,
      state: {},
    });
  }

  const card = cardFor(topicId);
  const crumbs = pathTo(GRAPH, topicId)
    .map((t) => t.titleIt)
    .join(' › ');
  const docLines = docs.map((d) => `• ${d.source}: «${d.text.slice(0, 280).trim()}${d.text.length > 280 ? '…' : ''}»`);
  const intro =
    uncertainty === 'medium' ? 'Ho trovato materiale solo in parte pertinente: verifica sulle fonti citate.\n\n' : '';
  const used = [...hits.filter((h) => h.topicId === topicId).slice(0, 2), ...docs];
  const actions = actionsForTopic(topicId, req.context.environment);
  const seed = `${req.message}|${req.history.length}`;
  let text = '';
  let state: TutorState = {};
  let followUp: string | null = null;

  const summary = card?.summary ?? TOPIC_BY_ID.get(topicId)?.summary ?? '';
  switch (req.strategy) {
    case 'patient': {
      const q = pickQuestion(topicId, ['true_false', 'completion', 'mcq', 'clinical'], seed);
      const parts = [`**${card?.title ?? title(topicId)}** · ${crumbs}`, summary];
      if (card) {
        parts.push(`Punti chiave:\n${card.keyPoints.map((k) => `• ${k}`).join('\n')}`);
        if (card.body[0]) parts.push(card.body[0]);
        if (card.misconceptions[0])
          parts.push(
            `Attenzione a un errore frequente: «${card.misconceptions[0].wrong}» In realtà: ${card.misconceptions[0].right}`,
          );
        if (card.clinical) parts.push(`Collegamento clinico: ${card.clinical}`);
      }
      if (docLines.length) parts.push(`Dai tuoi documenti:\n${docLines.join('\n')}`);
      if (q) {
        followUp = formatQuestion(q);
        parts.push(`Verifichiamo: ${followUp}`);
        state = { pending: { kind: 'question', questionId: q.id } };
      }
      text = parts.join('\n\n');
      break;
    }
    case 'socratic': {
      const q = pickQuestion(topicId, ['clinical', 'mcq', 'completion', 'true_false'], seed);
      if (q) {
        followUp = formatQuestion(q);
        text = [
          `Ragioniamoci insieme su “${title(topicId)}”, prima di darti la risposta.`,
          followUp,
          `Indizio: ${q.reasoning}`,
          'Scrivimi la tua risposta (per le domande a scelta basta la lettera).',
        ].join('\n\n');
        state = { pending: { kind: 'question', questionId: q.id } };
      } else {
        text = [
          `Partiamo da ciò che sai già su “${title(topicId)}”.`,
          summary,
          card
            ? `Prova a spiegare con parole tue questo punto: ${card.keyPoints[0]}`
            : 'Prova a spiegare con parole tue il concetto principale.',
        ].join('\n\n');
      }
      if (docLines.length) text += `\n\nNei tuoi documenti c’è materiale utile:\n${docLines.join('\n')}`;
      break;
    }
    case 'examiner': {
      const rubricIndex = ORAL_RUBRICS.findIndex(
        (r) => r.topicId === topicId || r.questions.some((x) => x.topicId === topicId),
      );
      if (rubricIndex >= 0) {
        const rubric = ORAL_RUBRICS[rubricIndex]!;
        const qi = Math.max(
          0,
          rubric.questions.findIndex((x) => x.topicId === topicId),
        );
        followUp = rubric.questions[qi]!.prompt;
        text = `Interrogazione: ${rubric.title}.\n\n${followUp}`;
        state = { pending: { kind: 'oral', rubricId: rubric.id, questionIndex: qi, followUpAsked: false } };
      } else {
        const q = pickQuestion(topicId, ['open', 'clinical', 'mcq', 'completion'], seed);
        if (q) {
          followUp = formatQuestion(q);
          text = `Domanda d’esame su “${title(topicId)}”.\n\n${followUp}`;
          state = { pending: { kind: 'question', questionId: q.id } };
        } else {
          followUp = `Mi esponga “${title(topicId)}”: definizione, meccanismo e un collegamento clinico.`;
          text = followUp;
        }
      }
      break;
    }
    case 'rapid': {
      const points = card ? card.keyPoints.slice(0, 5) : [summary];
      const q = pickQuestion(topicId, ['true_false', 'completion', 'mcq'], seed);
      text = [`Ripasso rapido · ${card?.title ?? title(topicId)}`, points.map((p) => `• ${p}`).join('\n')].join('\n\n');
      if (q) {
        followUp = formatQuestion(q);
        text += `\n\nDomanda lampo: ${followUp}`;
        state = { pending: { kind: 'question', questionId: q.id } };
      }
      break;
    }
  }

  return reply({
    text: intro + text,
    citations: citationsFrom(used),
    actions,
    uncertainty,
    followUp,
    state,
  });
}

export const STRATEGY_LABELS = Object.fromEntries(Object.entries(STRATEGY_INFO).map(([k, v]) => [k, v.label]));
export { LETTERS };
