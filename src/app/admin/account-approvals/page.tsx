import { AdminAccountApprovalClient } from '@/components/admin/AdminAccountApprovalClient';

export default function AdminAccountApprovalsPage() {
  return (
    <div className="space-y-4">
      <div>
        <p className="text-xs font-semibold uppercase tracking-wide text-grape-600">Hesap yönetimi</p>
        <h1 className="mt-1 text-xl font-semibold text-[#221C46]">Hesap onayı</h1>
      </div>
      <AdminAccountApprovalClient />
    </div>
  );
}
