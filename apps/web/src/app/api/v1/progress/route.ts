import { progressFor } from '@/server/progress';
import { authed, ok } from '@/server/api';

export const GET = authed(async ({ user }) => ok(await progressFor(user.id)));
