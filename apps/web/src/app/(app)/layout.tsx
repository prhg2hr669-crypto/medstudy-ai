import { AppShell } from '@/components/shell/AppShell';
import { requireStudent } from '@/server/session';

export const dynamic = 'force-dynamic';

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const user = await requireStudent();
  return <AppShell user={user}>{children}</AppShell>;
}
