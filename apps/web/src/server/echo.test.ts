import { beforeAll, describe, expect, it, vi } from 'vitest';

vi.hoisted(() => {
  // A fresh in-memory database for this file.
  process.env.MEDSTUDY_DATA_DIR = 'memory://';
});

import { STRUCTURE_BY_ID } from '@medstudy/content';
import { ECHO_VIEWS, ECHO_VIEW_BY_ID } from '@/lib/echo/views';
import { echoQuizCase, gradeEchoQuiz } from '@/lib/echo/quiz';
import { topicLinks } from './catalog';
import { echoQuizEvents, recordEchoQuiz } from './echo';
import { loadEvents } from './learning';
import { reviewItem, reviewItems } from './review-items';
import { registerUser } from './users';

describe('Riconosci la vista', () => {
  let userId: string;
  beforeAll(async () => {
    const r = await registerUser({
      email: 'eco@example.com',
      password: 'una-password-lunga',
      displayName: 'Studente',
      acceptTerms: true,
      acceptEducational: true,
      aiProcessing: false,
    });
    if (!r.ok) throw new Error(r.error);
    userId = r.userId;
  });

  it('records the view on the echocardiography topic and the structure on its anatomy topic', async () => {
    const c = echoQuizCase(77);
    const r = await recordEchoQuiz(userId, { seed: 77, answers: { view: c.viewId, structure: c.target } });
    expect(r).toMatchObject({ score: 2, max: 2, viewId: c.viewId, target: c.target });
    const events = await loadEvents(userId);
    expect(events.map((e) => [e.topicId, e.kind, e.outcome, e.weight])).toEqual([
      ['cv.clin.echocardiography', 'echo_view', 'correct', 0.8],
      [STRUCTURE_BY_ID.get(c.target)!.topicId, 'echo_view', 'correct', 0.4],
    ]);
  });

  it('grades on the server: a view from another window and no structure earn nothing', () => {
    const c = echoQuizCase(91);
    const otherWindow = ECHO_VIEWS.find((v) => v.window !== ECHO_VIEW_BY_ID.get(c.viewId)!.window)!;
    const events = echoQuizEvents(gradeEchoQuiz(91, { view: otherWindow.id, structure: null }));
    expect(events.map((e) => [e.topicId, e.outcome])).toEqual([['cv.clin.echocardiography', 'incorrect']]);
  });

  it('lists every view in the medical review console', () => {
    expect(reviewItems().list.filter((i) => i.kind === 'echo')).toHaveLength(ECHO_VIEWS.length);
    const a4c = reviewItem('echo', 'view.a4c')!;
    expect(a4c.studentHref).toBe('/heartlab/eco?vista=a4c');
    expect(JSON.stringify(a4c.data)).toContain('Ventricolo sinistro');
  });

  it('links the topic, and the chambers and valves, to the echo planes', () => {
    const hrefs = (topicId: string) => topicLinks(topicId).map((l) => l.href);
    expect(hrefs('cv.clin.echocardiography')).toEqual(
      expect.arrayContaining(['/heartlab/eco', '/heartlab/eco?mode=riconosci']),
    );
    expect(hrefs(STRUCTURE_BY_ID.get('left_ventricle')!.topicId)).toContain('/heartlab/eco?vista=plax');
    expect(hrefs(STRUCTURE_BY_ID.get('tricuspid_valve')!.topicId)).toContain('/heartlab/eco?vista=a4c');
  });
});
