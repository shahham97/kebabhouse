import { NextRequest, NextResponse } from 'next/server';
import { getStaffActor } from '@/lib/auth';
import { writeAudit } from '@/lib/audit';
import type { AuditCategory } from '@/lib/audit-meta';
import { getAdminAuditLogs } from '@/modules/admin/queries';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

function csvCell(value: string): string {
  const s = String(value ?? '');
  if (/[",\r\n]/.test(s)) {
    return `"${s.replace(/"/g, '""')}"`;
  }
  return s;
}

const VALID_CATEGORIES = new Set(['all', 'danger', 'create', 'sensitive', 'info']);

export async function GET(req: NextRequest) {
  const actor = await getStaffActor();
  if (!actor) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }
  if (!actor.isSuperAdmin && !actor.permissions.has('audit.view')) {
    return NextResponse.json({ error: 'Forbidden: audit.view required' }, { status: 403 });
  }

  const sp = req.nextUrl.searchParams;
  const format = sp.get('format') === 'json' ? 'json' : 'csv';
  const q = sp.get('q') ?? '';
  const rawCategory = sp.get('category') ?? 'all';
  const category = (VALID_CATEGORIES.has(rawCategory) ? rawCategory : 'all') as
    | AuditCategory
    | 'all';
  const role = sp.get('role') ?? 'all';

  const rows = await getAdminAuditLogs({
    limit: 2000,
    q,
    category,
    role,
  });

  // Even admin downloading the audit trail is recorded
  await writeAudit(actor, 'admin.audit.export', {
    entity: 'audit',
    entityId: format,
    after: {
      name: `${format.toUpperCase()} (${rows.length} rows)`,
      format,
      rowCount: rows.length,
      category,
      role,
    },
  });

  const stamp = new Date().toISOString().slice(0, 10);

  if (format === 'json') {
    const filename = `star-kebab-audit-trail-${stamp}.json`;
    return new NextResponse(
      JSON.stringify(
        {
          exportedAt: new Date().toISOString(),
          exportedBy: actor.name,
          exportedByRole: actor.roleName,
          filters: { q, category, role },
          total: rows.length,
          entries: rows,
        },
        null,
        2
      ),
      {
        status: 200,
        headers: {
          'Content-Type': 'application/json; charset=utf-8',
          'Content-Disposition': `attachment; filename="${filename}"`,
          'Cache-Control': 'no-store',
        },
      }
    );
  }

  const header = [
    'Exact Date',
    'Time',
    'Username',
    'User Role',
    'Category',
    'Action Done',
    'Action Code',
    'Entity',
    'Entity ID',
    'IP Address',
    'Request ID',
  ];

  const lines = [
    header.map(csvCell).join(','),
    ...rows.map((r) =>
      [
        r.exactDate,
        r.exactTime,
        r.actorName,
        r.actorRole,
        r.categoryLabel,
        r.taskSummary,
        r.action,
        r.entity,
        r.entityId,
        r.ip || '—',
        r.requestId,
      ]
        .map(csvCell)
        .join(',')
    ),
  ];

  // UTF-8 BOM ensures Excel opens accented/special characters cleanly
  const csvBody = '\uFEFF' + lines.join('\r\n');
  const filename = `star-kebab-audit-trail-${stamp}.csv`;

  return new NextResponse(csvBody, {
    status: 200,
    headers: {
      'Content-Type': 'text/csv; charset=utf-8',
      'Content-Disposition': `attachment; filename="${filename}"`,
      'Cache-Control': 'no-store',
    },
  });
}
