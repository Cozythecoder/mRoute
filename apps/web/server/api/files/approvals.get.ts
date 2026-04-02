/**
 * GET /api/files/approvals - List pending approvals
 */

import { listPendingApprovals } from '../../utils/file-service';

export default defineEventHandler(async () => {
  const approvals = listPendingApprovals();

  return {
    success: true,
    approvals: approvals.map(a => ({
      id: a.id,
      type: a.type,
      path: a.path,
      preview: a.preview,
      timestamp: a.timestamp,
    })),
    total: approvals.length,
  };
});
