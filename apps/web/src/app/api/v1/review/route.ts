import { ok, reviewer } from '@/server/api';
import { reviewOverview } from '@/server/review';

/** Every curated item with its review state, and the counts by kind. */
export const GET = reviewer(async () => ok(await reviewOverview()));
