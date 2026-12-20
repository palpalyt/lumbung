// Dashboard. The owner and staff views are built in the dashboard phase.
import { PageHeader } from '../components/page-header';
import { useCurrentUser } from '../features/auth/auth-context';

export function DashboardPage() {
  const user = useCurrentUser();
  return <PageHeader title={user.businessName} description="Today’s sales and what needs restocking." />;
}
