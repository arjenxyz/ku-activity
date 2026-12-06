import { AdminEventForm } from '@/components/admin/AdminEventForm';

export default function NewStaffEventPage() {
  return <AdminEventForm mode="create" endpointPath="/api/staff/events" returnPath="/staff" />;
}
