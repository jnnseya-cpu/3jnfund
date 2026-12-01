import { route, json } from '@/server/http';
import { requireRole } from '@/server/auth';
import { approvePeriod, periodView } from '@/server/royalty';

type Ctx = { params: Promise<{ id: string }> };

/** Independent approval by staff. Founders and whoever submitted the figures are refused. */
export const POST = route<Ctx>(async (_req, { params }) => {
  const staff = await requireRole('ADMIN', 'COMPLIANCE_OFFICER', 'ACCOUNTING_OPERATOR');
  const { id } = await params;
  const period = await approvePeriod({ periodId: id, approverId: staff.id });
  return json(periodView(period));
});
