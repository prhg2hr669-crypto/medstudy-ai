import type { Metadata } from 'next';
import { requireStudent } from '@/server/session';
import { topicOptions } from '@/server/catalog';
import { PageHeader } from '@/components/ui';
import { Flashcards } from './Flashcards';

export const metadata: Metadata = { title: 'Flashcard' };

export default async function FlashcardPage() {
  await requireStudent();
  return (
    <>
      <PageHeader
        eyebrow="Flashcard"
        title="Ricorda più a lungo, ripassando meno."
        description="Ripetizione spaziata FSRS: ogni carta torna quando stai per dimenticarla. Le carte nascono dai tuoi errori nei quiz, dai tuoi documenti, dal professore o da te."
      />
      <Flashcards topics={topicOptions()} />
    </>
  );
}
