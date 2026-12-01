/** Where a study-plan activity takes the student. Pure: safe on server and client. */
export function activityHref(activity: string, topicId: string): string {
  switch (activity) {
    case 'flashcards':
      return '/flashcard';
    case 'oral_sim':
      return '/orale';
    case 'exam_sim':
      return `/quiz?mode=exam&topic=${topicId}`;
    case 'practice':
    case 'review':
      return `/quiz?topic=${topicId}`;
    default:
      return `/argomenti/${topicId}`;
  }
}
