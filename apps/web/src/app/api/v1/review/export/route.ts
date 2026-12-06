import { reviewer } from '@/server/api';
import { exportReviewTodo } from '@/server/review';

/** The content team's to-do list as a Markdown file: requested changes with the notes, and items changed since review. */
export const GET = reviewer(async () => {
  const date = new Date().toISOString().slice(0, 10);
  return new Response(await exportReviewTodo(), {
    headers: {
      'content-type': 'text/markdown; charset=utf-8',
      'content-disposition': `attachment; filename="revisione-da-fare-${date}.md"`,
      'cache-control': 'no-store',
    },
  });
});
