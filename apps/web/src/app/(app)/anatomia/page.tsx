import type { Metadata } from 'next';
import { STRUCTURE_BY_ID } from '@medstudy/content';
import { requireStudent } from '@/server/session';
import { reviewMarks } from '@/server/review';
import { AnatomyExplorer } from './AnatomyExplorer';

export const metadata: Metadata = { title: 'Anatomia 3D' };

export default async function AnatomyPage({ searchParams }: { searchParams: Promise<{ structure?: string }> }) {
  await requireStudent();
  const { structure } = await searchParams;
  const marks = await reviewMarks('structure');
  return (
    <AnatomyExplorer initialStructure={structure && STRUCTURE_BY_ID.has(structure) ? structure : null} marks={marks} />
  );
}
