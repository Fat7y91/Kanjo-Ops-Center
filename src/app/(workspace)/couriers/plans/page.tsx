import { ClientErrorBoundary } from "@/components/errors/client-error-boundary";
import { ProfitPlansIsland } from "@/components/couriers/plans/profit-plans-island";
import { requireModuleAccess } from "@/lib/auth/guard";
import { listProfitPlansPayload } from "@/lib/couriers/profit-plans-service";

export const dynamic = "force-dynamic";
export const runtime = "edge";

/**
 * Courier profit plans shell (`خطط الأرباح`).
 *
 * The server resolves access and seeds the island with the current plans and
 * partner links; the island owns the editor, the one-click reassignment and
 * the refresh that follows a save.
 */
export default async function ProfitPlansPage() {
  const session = await requireModuleAccess("/couriers/plans");

  const payload = await listProfitPlansPayload().catch(() => ({
    plans: [],
    couriers: [],
  }));

  return (
    <ClientErrorBoundary
      title="تعذر عرض خطط الأرباح"
      description="لم تكتمل قراءة خطط أرباح المناديب. أعد المحاولة دون مغادرة الصفحة."
      connectionTitle="انقطع الاتصال أثناء تحميل خطط الأرباح"
    >
      <ProfitPlansIsland
        initialPlans={payload.plans}
        initialCouriers={payload.couriers}
        canManage={session.permissions.includes("manage_courier_plans")}
      />
    </ClientErrorBoundary>
  );
}
