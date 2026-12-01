import { exportUserData } from '@/server/profile';
import { authed } from '@/server/api';

/** GDPR data portability: a JSON file with everything stored about the student. */
export const GET = authed(async ({ user }) => {
  const data = await exportUserData(user.id);
  const date = new Date().toISOString().slice(0, 10);
  return new Response(JSON.stringify(data, null, 2), {
    headers: {
      'content-type': 'application/json; charset=utf-8',
      'content-disposition': `attachment; filename="medstudy-ai-dati-${date}.json"`,
      'cache-control': 'no-store',
    },
  });
});
