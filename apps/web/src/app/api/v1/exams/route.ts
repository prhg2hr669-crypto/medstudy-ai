import { z } from 'zod';
import { SUBJECT_BY_ID } from '@medstudy/content';
import { addExam, examsFor, regeneratePlan } from '@/server/learning';
import { ApiError, authed, body, ok } from '@/server/api';

export const GET = authed(async ({ user }) => ok({ exams: await examsFor(user.id) }));

const ExamInput = z.object({
  subjectId: z.string().max(80).nullable(),
  name: z.string().trim().min(2, 'Dai un nome all’esame.').max(120),
  date: z.iso.date('Data non valida.'),
  format: z.enum(['oral', 'written', 'mixed']).default('oral'),
});

export const POST = authed(async ({ req, user }) => {
  const input = await body(req, ExamInput);
  if (input.subjectId && !SUBJECT_BY_ID.has(input.subjectId)) throw new ApiError(400, 'Materia non riconosciuta.');
  if (input.date < new Date().toISOString().slice(0, 10)) throw new ApiError(400, 'La data dell’esame è già passata.');
  const id = await addExam(user.id, input);
  await regeneratePlan(user.id, user.profile?.dailyMinutes ?? 90);
  return ok({ id }, { status: 201 });
});
