import React, { useCallback, useEffect, useState } from 'react';
import {
  Activity,
  AlertTriangle,
  Database,
  Download,
  MapPin,
  Navigation,
  Plus,
  Printer,
  Save,
  Search,
  ShieldCheck,
  Trash2,
  UserCog,
} from 'lucide-react';
import { APIProvider, Map, AdvancedMarker } from '@vis.gl/react-google-maps';
import { ApiError, apiRequest } from '../../lib/api';
import { PERMISSION_GROUPS } from '../../lib/access';
import { buildAndDownloadLibraryZip, type ExportPayload } from '../../lib/export-zip';
import { formatLocalDateTime, formatRupees } from '../../lib/library-utils';
import { useRealtimeEvent } from '../../lib/realtime';
import { Link } from '../../lib/router';
import type {
  AuditEvent,
  LibrarySettings,
  PermissionKey,
  StaffMember,
  UserTier,
} from '../../lib/types';
import {
  Card,
  ConfirmDialog,
  EmptyState,
  Field,
  INPUT_CLS,
  Modal,
  PageHeader,
  SimpleBarChart,
  StatCard,
  StatusBadge,
  TEXTAREA_CLS,
  useToast,
} from '../../components/shared/Bits';

// ============================================================================
// 1. Staff Management (/admin/staff)
// ============================================================================

export function AdminStaffPage() {
  const toast = useToast();
  const [staff, setStaff] = useState<StaffMember[]>([]);
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<StaffMember | null>(null);
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [mobile, setMobile] = useState('');
  const [roleTitle, setRoleTitle] = useState('Desk Staff');
  const [permissions, setPermissions] = useState<PermissionKey[]>([
    'students.view',
    'applications.view',
    'attendance.view',
  ]);
  const [status, setStatus] = useState<'invited' | 'active' | 'suspended'>('active');

  const load = useCallback(async () => {
    const res = await apiRequest<{ staff: StaffMember[] }>('/api/admin/staff');
    setStaff(res.staff);
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const openEditor = (m: StaffMember | null) => {
    setEditing(m);
    setFullName(m?.fullName || '');
    setEmail(m?.email || '');
    setMobile(m?.mobile || '');
    setRoleTitle(m?.roleTitle || 'Desk Staff');
    setPermissions(m?.permissions || ['students.view', 'applications.view', 'attendance.view']);
    setStatus(m?.status || 'active');
    setModalOpen(true);
  };

  const togglePerm = (key: PermissionKey) => {
    setPermissions((prev) =>
      prev.includes(key) ? prev.filter((p) => p !== key) : [...prev, key]
    );
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      if (editing) {
        await apiRequest(`/api/admin/staff/${editing.id}`, {
          method: 'PUT',
          body: { fullName, mobile, roleTitle, permissions, status },
        });
        toast.push('Staff permissions updated.');
      } else {
        await apiRequest('/api/admin/staff', {
          method: 'POST',
          body: { fullName, email, mobile, roleTitle, permissions },
        });
        toast.push('Staff member added. They can activate their account at /register.');
      }
      setModalOpen(false);
      load();
    } catch (err) {
      toast.push(err instanceof ApiError ? err.message : 'Unable to save staff.', 'error');
    }
  };

  const handleDelete = async (id: string) => {
    await apiRequest(`/api/admin/staff/${id}`, { method: 'DELETE' });
    toast.push('Staff record removed.');
    load();
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title="Staff & Permissions"
        subtitle="Assign granular permissions including applications.view and applications.manage."
        actions={
          <button
            type="button"
            onClick={() => openEditor(null)}
            className="h-9 px-4 rounded-md bg-moss text-white text-sm font-medium hover:bg-forest inline-flex items-center gap-1.5"
          >
            <Plus className="w-4 h-4" />
            Add staff
          </button>
        }
      />

      {staff.length === 0 ? (
        <EmptyState
          icon={<ShieldCheck className="w-6 h-6" />}
          title="No staff members added yet"
          description="As the Owner you have full access. Add staff members here to delegate tasks safely."
        />
      ) : (
        <Card className="p-0 overflow-hidden">
          <table className="w-full text-left border-collapse text-sm">
            <thead>
              <tr className="border-b border-border bg-cream/70 text-[11px] uppercase tracking-wider text-muted-foreground">
                <th className="py-3 px-4">Staff Member</th>
                <th className="py-3 px-4">Role</th>
                <th className="py-3 px-4">Permissions</th>
                <th className="py-3 px-4">Status</th>
                <th className="py-3 px-4 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {staff.map((m) => (
                <tr key={m.id}>
                  <td className="py-3 px-4">
                    <p className="font-medium text-forest">{m.fullName}</p>
                    <p className="text-xs text-muted-foreground">{m.email}</p>
                  </td>
                  <td className="py-3 px-4 text-xs text-forest">{m.roleTitle || 'Staff'}</td>
                  <td className="py-3 px-4 text-xs text-muted-foreground">
                    {m.permissions.length} permission{m.permissions.length === 1 ? '' : 's'}
                  </td>
                  <td className="py-3 px-4">
                    <StatusBadge status={m.status} />
                  </td>
                  <td className="py-3 px-4 text-right space-x-2 whitespace-nowrap">
                    <button
                      type="button"
                      onClick={() => openEditor(m)}
                      className="h-8 px-3 rounded-md border border-border bg-white text-xs font-medium text-forest hover:bg-muted"
                    >
                      Edit
                    </button>
                    <button
                      type="button"
                      onClick={() => handleDelete(m.id)}
                      className="h-8 px-3 rounded-md border border-red-200 bg-red-50 text-xs font-medium text-red-700"
                    >
                      Remove
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </Card>
      )}

      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title={editing ? `Edit Staff — ${editing.fullName}` : 'Add Staff Member'}
        maxWidth="max-w-2xl"
      >
        <form onSubmit={handleSave} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <Field label="Full Name" htmlFor="st-name" required>
              <input
                id="st-name"
                required
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
                className={INPUT_CLS}
              />
            </Field>
            <Field label="Email" htmlFor="st-email" required>
              <input
                id="st-email"
                type="email"
                required
                disabled={Boolean(editing)}
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                className={INPUT_CLS}
              />
            </Field>
            <Field label="Role Title" htmlFor="st-role">
              <input
                id="st-role"
                value={roleTitle}
                onChange={(e) => setRoleTitle(e.target.value)}
                className={INPUT_CLS}
              />
            </Field>
            {editing && (
              <Field label="Status" htmlFor="st-status">
                <select
                  id="st-status"
                  value={status}
                  onChange={(e) => setStatus(e.target.value as 'invited' | 'active' | 'suspended')}
                  className={INPUT_CLS}
                >
                  <option value="active">Active</option>
                  <option value="invited">Invited</option>
                  <option value="suspended">Suspended</option>
                </select>
              </Field>
            )}
          </div>

          <div className="space-y-3 pt-2">
            <p className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
              Permissions
            </p>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {PERMISSION_GROUPS.map((g) => (
                <div key={g.label} className="rounded-xl border border-border bg-cream/50 p-3 space-y-2">
                  <p className="text-xs font-semibold text-forest">{g.label}</p>
                  {g.permissions.map((p) => (
                    <label key={p.key} className="flex items-center gap-2 text-xs text-ink cursor-pointer">
                      <input
                        type="checkbox"
                        checked={permissions.includes(p.key)}
                        onChange={() => togglePerm(p.key)}
                        className="accent-moss"
                      />
                      <span>{p.label}</span>
                    </label>
                  ))}
                </div>
              ))}
            </div>
          </div>

          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setModalOpen(false)}
              className="h-9 px-4 rounded-md border border-border bg-white text-xs font-medium text-forest"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="h-9 px-4 rounded-md bg-moss text-white text-xs font-semibold hover:bg-forest"
            >
              Save Staff
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}

// ============================================================================
// 2. User Accounts (/admin/users)
// ============================================================================

export function AdminUsersPage() {
  const toast = useToast();
  const [accounts, setAccounts] = useState<
    Array<{
      id: string;
      email: string;
      full_name: string;
      role: string;
      tier: UserTier;
      created_date: string;
      student: { id: string; libraryId: string; fullName: string } | null;
    }>
  >([]);
  const [search, setSearch] = useState('');
  const [deleteTarget, setDeleteTarget] = useState<{ id: string; email: string } | null>(null);
  const [deleteAllOpen, setDeleteAllOpen] = useState(false);

  const load = useCallback(async () => {
    const res = await apiRequest<{ accounts: typeof accounts }>('/api/admin/users');
    setAccounts(res.accounts);
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  useRealtimeEvent(['users:updated', 'system:wiped'], () => load());

  const filtered = accounts.filter(
    (a) =>
      a.email.toLowerCase().includes(search.toLowerCase()) ||
      a.full_name.toLowerCase().includes(search.toLowerCase())
  );

  const handleTierChange = async (id: string, tier: UserTier) => {
    try {
      await apiRequest(`/api/admin/users/${id}/tier`, { method: 'POST', body: { tier } });
      toast.push(`Tier updated to ${tier}.`);
      load();
    } catch (err) {
      toast.push(err instanceof ApiError ? err.message : 'Unable to change tier.', 'error');
    }
  };

  const handleDeleteOne = async () => {
    if (!deleteTarget) return;
    try {
      await apiRequest(`/api/admin/users/${deleteTarget.id}`, { method: 'DELETE' });
      toast.push(`Removed login ${deleteTarget.email}.`);
      setDeleteTarget(null);
      load();
    } catch (err) {
      toast.push(err instanceof ApiError ? err.message : 'Delete failed.', 'error');
    }
  };

  const handleDeleteAll = async () => {
    const res = await apiRequest<{ removedCount: number }>('/api/admin/users/delete-all', {
      method: 'POST',
    });
    toast.push(`Removed ${res.removedCount} non-admin accounts. Admin logins preserved.`);
    setDeleteAllOpen(false);
    load();
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title="User Accounts"
        subtitle="Owner has full access; Admin has all active staff permissions; User accesses the student portal."
        actions={
          <button
            type="button"
            onClick={() => setDeleteAllOpen(true)}
            className="h-9 px-4 rounded-md border border-red-200 bg-red-50 text-xs font-semibold text-red-700 hover:bg-red-100"
          >
            Delete all users
          </button>
        }
      />

      <Card>
        <div className="relative">
          <Search className="w-4 h-4 text-muted-foreground absolute left-3 top-3" />
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search logins by name or email..."
            aria-label="Search user accounts"
            className={`${INPUT_CLS} pl-9`}
          />
        </div>
      </Card>

      <div className="space-y-3">
        {filtered.map((acc) => (
          <Card key={acc.id} className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <p className="font-heading text-sm font-semibold text-forest">{acc.full_name}</p>
                <StatusBadge status={acc.tier} />
                {acc.student && (
                  <span className="font-mono text-xs text-moss font-medium">
                    {acc.student.libraryId}
                  </span>
                )}
              </div>
              <p className="text-xs text-muted-foreground mt-0.5">{acc.email}</p>
            </div>

            <div className="flex items-center gap-2 shrink-0">
              <select
                aria-label={`Tier for ${acc.email}`}
                value={acc.tier}
                onChange={(e) => handleTierChange(acc.id, e.target.value as UserTier)}
                className="h-8 rounded-md border border-border bg-white px-2.5 text-xs text-forest"
              >
                <option value="owner">Owner</option>
                <option value="admin">Admin</option>
                <option value="user">User</option>
              </select>
              <button
                type="button"
                onClick={() => setDeleteTarget({ id: acc.id, email: acc.email })}
                className="h-8 px-3 rounded-md border border-red-200 bg-red-50 text-xs font-medium text-red-700 hover:bg-red-100"
              >
                Delete
              </button>
            </div>
          </Card>
        ))}
      </div>

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        title="Delete User Account?"
        description={`Remove login access for ${deleteTarget?.email || ''}? They will no longer be able to sign in.`}
        confirmLabel="Delete Account"
        destructive
        onConfirm={handleDeleteOne}
        onCancel={() => setDeleteTarget(null)}
      />

      <ConfirmDialog
        open={deleteAllOpen}
        title="Delete All Non-Admin Users?"
        description="This removes every student and staff login while preserving Owner/admin accounts."
        confirmLabel="Delete All Non-Admin Users"
        destructive
        onConfirm={handleDeleteAll}
        onCancel={() => setDeleteAllOpen(false)}
      />
    </div>
  );
}

// ============================================================================
// 3. Reports & Application Analytics (/admin/reports)
// ============================================================================

export function AdminReportsPage() {
  const [days, setDays] = useState(14);
  const [data, setData] = useState<{
    attendanceDaily: { dateKey: string; sessions: number; totalMinutes: number }[];
    paymentsDaily: { dateKey: string; collected: number; refunded: number }[];
    applicationsAnalytics: {
      total: number;
      approved: number;
      rejected: number;
      pending: number;
      under_review: number;
      waitlisted: number;
      conversionRate: number;
      byMonth: { month: string; count: number }[];
      byPlan: { planName: string; count: number }[];
    };
  } | null>(null);

  const load = useCallback(async () => {
    const res = await apiRequest<typeof data>(`/api/admin/reports?days=${days}`);
    setData(res);
  }, [days]);

  useEffect(() => {
    load();
  }, [load]);

  const appStats = data?.applicationsAnalytics;

  return (
    <div className="space-y-6">
      <PageHeader
        title="Reports & Analytics"
        subtitle="Attendance trends, fee collection analytics, and online membership application conversion statistics."
        actions={
          <div className="flex items-center gap-2 no-print">
            <select
              aria-label="Date range"
              value={days}
              onChange={(e) => setDays(Number(e.target.value))}
              className="h-9 rounded-md border border-border bg-white px-3 text-xs font-medium text-forest"
            >
              <option value={7}>Last 7 days</option>
              <option value={14}>Last 14 days</option>
              <option value={30}>Last 30 days</option>
            </select>
            <button
              type="button"
              onClick={() => window.print()}
              className="h-9 px-3.5 rounded-md border border-border bg-white text-xs font-medium text-forest hover:bg-muted inline-flex items-center gap-1.5"
            >
              <Printer className="w-3.5 h-3.5" />
              Print
            </button>
          </div>
        }
      />

      {appStats && (
        <>
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
            <StatCard
              label="Total Applications"
              value={appStats.total}
              hint={`${appStats.pending} pending · ${appStats.under_review} under review`}
              icon={<UserCog className="w-4 h-4" />}
            />
            <StatCard
              label="Approved Applications"
              value={appStats.approved}
              icon={<ShieldCheck className="w-4 h-4" />}
            />
            <StatCard
              label="Rejected / Waitlisted"
              value={`${appStats.rejected} / ${appStats.waitlisted}`}
              icon={<AlertTriangle className="w-4 h-4" />}
            />
            <StatCard
              label="Conversion Rate"
              value={`${appStats.conversionRate}%`}
              hint="Approved ÷ Total applications"
              icon={<Activity className="w-4 h-4" />}
            />
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <Card>
              <h2 className="font-heading text-base font-semibold text-forest mb-2">
                Applications by Month
              </h2>
              {appStats.byMonth.length === 0 ? (
                <p className="text-xs text-muted-foreground py-8 text-center">
                  No applications submitted yet.
                </p>
              ) : (
                <SimpleBarChart
                  data={appStats.byMonth.map((m) => ({ label: m.month, value: m.count }))}
                />
              )}
            </Card>
            <Card>
              <h2 className="font-heading text-base font-semibold text-forest mb-3">
                Applications by Membership Plan
              </h2>
              {appStats.byPlan.length === 0 ? (
                <p className="text-xs text-muted-foreground py-8 text-center">
                  No plan breakdown available yet.
                </p>
              ) : (
                <ul className="divide-y divide-border text-sm">
                  {appStats.byPlan.map((item) => (
                    <li key={item.planName} className="py-2.5 flex items-center justify-between">
                      <span className="font-medium text-forest">{item.planName}</span>
                      <span className="font-semibold tabular-nums text-moss">{item.count}</span>
                    </li>
                  ))}
                </ul>
              )}
            </Card>
          </div>
        </>
      )}

      {data && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <Card>
            <h2 className="font-heading text-base font-semibold text-forest mb-2">
              Daily Attendance Sessions
            </h2>
            <SimpleBarChart
              data={data.attendanceDaily.map((d) => ({
                label: d.dateKey.slice(5),
                value: d.sessions,
              }))}
            />
          </Card>
          <Card>
            <h2 className="font-heading text-base font-semibold text-forest mb-2">
              Daily Payments Collected (₹)
            </h2>
            <SimpleBarChart
              barColor="#344E41"
              data={data.paymentsDaily.map((d) => ({
                label: d.dateKey.slice(5),
                value: d.collected,
              }))}
            />
          </Card>
        </div>
      )}
    </div>
  );
}

// ============================================================================
// 4. Audit Log (/admin/audit)
// ============================================================================

export function AdminAuditPage() {
  const [events, setEvents] = useState<AuditEvent[]>([]);
  const [actionTypes, setActionTypes] = useState<string[]>([]);
  const [timeZone, setTimeZone] = useState('Asia/Kolkata');
  const [search, setSearch] = useState('');
  const [action, setAction] = useState('all');

  const load = useCallback(async () => {
    const qs = new URLSearchParams();
    if (search.trim()) qs.set('search', search.trim());
    if (action !== 'all') qs.set('action', action);
    const res = await apiRequest<{
      events: AuditEvent[];
      actionTypes: string[];
      timeZone: string;
    }>(`/api/admin/audit?${qs.toString()}`);
    setEvents(res.events);
    setActionTypes(res.actionTypes);
    setTimeZone(res.timeZone);
  }, [search, action]);

  useEffect(() => {
    load();
  }, [load]);

  return (
    <div className="space-y-6">
      <PageHeader
        title="Audit Log"
        subtitle={`Complete chronological ledger of every administrative, application, and attendance action (${timeZone}).`}
      />

      <Card>
        <div className="flex flex-col sm:flex-row gap-3">
          <div className="flex-1 relative">
            <Search className="w-4 h-4 text-muted-foreground absolute left-3 top-3" />
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search actor, action, or details..."
              aria-label="Search audit events"
              className={`${INPUT_CLS} pl-9`}
            />
          </div>
          <select
            aria-label="Filter by action"
            value={action}
            onChange={(e) => setAction(e.target.value)}
            className={`${INPUT_CLS} sm:w-56`}
          >
            <option value="all">All Actions</option>
            {actionTypes.map((a) => (
              <option key={a} value={a}>
                {a}
              </option>
            ))}
          </select>
        </div>
      </Card>

      <Card className="p-0 overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="border-b border-border bg-cream/70 text-[11px] uppercase tracking-wider text-muted-foreground">
                <th className="py-3 px-4">Local Time</th>
                <th className="py-3 px-4">Action</th>
                <th className="py-3 px-4">Actor</th>
                <th className="py-3 px-4">Details</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {events.map((e) => (
                <tr key={e.id}>
                  <td className="py-2.5 px-4 tabular-nums whitespace-nowrap text-muted-foreground">
                    {formatLocalDateTime(e.created_date, timeZone)}
                  </td>
                  <td className="py-2.5 px-4 font-mono font-semibold text-forest whitespace-nowrap">
                    {e.action}
                  </td>
                  <td className="py-2.5 px-4 text-ink whitespace-nowrap">{e.actor}</td>
                  <td className="py-2.5 px-4 text-muted-foreground">{e.details || '—'}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Card>
    </div>
  );
}

// ============================================================================
// 5. Data Export & System Reset (/admin/export)
// ============================================================================

export function AdminExportPage() {
  const toast = useToast();
  const [exporting, setExporting] = useState(false);
  const [wipeOpen, setWipeOpen] = useState(false);
  const [confirmText, setConfirmText] = useState('');
  const [wiping, setWiping] = useState(false);

  const handleExportZip = async () => {
    setExporting(true);
    try {
      const payload = await apiRequest<ExportPayload>('/api/admin/export-data');
      await buildAndDownloadLibraryZip(payload);
      toast.push('Full library backup ZIP downloaded (includes Applications CSV & JSON).');
    } catch (err) {
      toast.push(err instanceof ApiError ? err.message : 'Export failed.', 'error');
    } finally {
      setExporting(false);
    }
  };

  const handleWipe = async (e: React.FormEvent) => {
    e.preventDefault();
    setWiping(true);
    try {
      await apiRequest('/api/admin/wipe-all-data', {
        method: 'POST',
        body: { confirmation: confirmText },
      });
      toast.push('All library data and non-admin accounts deleted. Owner account preserved.');
      setWipeOpen(false);
      setConfirmText('');
    } catch (err) {
      toast.push(err instanceof ApiError ? err.message : 'Reset failed.', 'error');
    } finally {
      setWiping(false);
    }
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title="Data Export & Reset"
        subtitle="Download a complete structured ZIP archive of all library entities, or reset the workspace."
      />

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <Card className="space-y-4">
          <div className="flex items-start gap-3">
            <div className="w-10 h-10 rounded-full bg-accent text-forest flex items-center justify-center shrink-0">
              <Database className="w-5 h-5" />
            </div>
            <div>
              <h2 className="font-heading text-lg font-semibold text-forest">
                Export Full Library Archive (ZIP)
              </h2>
              <p className="text-xs text-muted-foreground mt-1">
                Passwords, session tokens, API keys, and active QR token values are never included.
              </p>
            </div>
          </div>

          <ul className="text-xs text-ink/85 space-y-1.5 bg-cream rounded-xl border border-border p-4 font-mono">
            <li>Students/ (students.csv, students.json)</li>
            <li>Applications/ (applications.csv, applications.json)</li>
            <li>Attendance/ (sessions.csv, daily-summary.csv)</li>
            <li>Finance/ (payments.csv, refunds.csv, balances.csv)</li>
            <li>Academic/ (plans.csv, notices.csv)</li>
            <li>Analytics/ (summary.json, trends.csv)</li>
            <li>Reports/ (library-report.txt)</li>
            <li>Settings/ (library-settings.json, staff.csv, roles.csv)</li>
            <li>Other_Data/ (audit-log.csv, qr-history.csv, manifest.json)</li>
          </ul>

          <button
            type="button"
            disabled={exporting}
            onClick={handleExportZip}
            className="h-10 px-5 rounded-lg bg-moss text-white text-sm font-semibold hover:bg-forest inline-flex items-center gap-2 disabled:opacity-60"
          >
            <Download className="w-4 h-4" />
            {exporting ? 'Building ZIP...' : 'Download Full ZIP'}
          </button>
        </Card>

        <Card className="border-red-200 bg-red-50/30 space-y-4 flex flex-col justify-between">
          <div>
            <div className="flex items-start gap-3">
              <div className="w-10 h-10 rounded-full bg-red-100 text-red-700 flex items-center justify-center shrink-0">
                <Trash2 className="w-5 h-5" />
              </div>
              <div>
                <h2 className="font-heading text-lg font-semibold text-red-900">
                  Delete all data and start over
                </h2>
                <p className="text-xs text-red-900/80 mt-1 leading-relaxed">
                  Permanently clears all students, applications, attendance sessions, payments,
                  plans, notices, QR history, staff records, audit logs, and non-admin user logins.
                  Admin/Owner accounts remain intact so you can sign back in.
                </p>
              </div>
            </div>
          </div>

          <div>
            <button
              type="button"
              onClick={() => setWipeOpen(true)}
              className="h-10 px-5 rounded-lg bg-destructive text-white text-sm font-semibold hover:bg-red-700"
            >
              Delete all data and start over
            </button>
          </div>
        </Card>
      </div>

      <Modal
        open={wipeOpen}
        onClose={() => setWipeOpen(false)}
        title="Confirm Full System Reset"
        subtitle="This action cannot be undone."
      >
        <form onSubmit={handleWipe} className="space-y-4">
          <p className="text-sm text-ink">
            Type <strong className="font-mono text-red-700">DELETE ALL DATA</strong> to confirm.
          </p>
          <input
            type="text"
            value={confirmText}
            onChange={(e) => setConfirmText(e.target.value)}
            placeholder="DELETE ALL DATA"
            className={INPUT_CLS}
          />
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setWipeOpen(false)}
              className="h-9 px-4 rounded-md border border-border bg-white text-xs font-medium text-forest"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={wiping || confirmText !== 'DELETE ALL DATA'}
              className="h-9 px-4 rounded-md bg-destructive text-white text-xs font-semibold disabled:opacity-50"
            >
              {wiping ? 'Resetting...' : 'Permanently Wipe Data'}
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}

// ============================================================================
// 6. Settings (/admin/settings)
// ============================================================================

export function AdminSettingsPage() {
  const toast = useToast();
  const [tab, setTab] = useState<'profile' | 'location' | 'website' | 'email' | 'export'>('profile');
  const [settings, setSettings] = useState<LibrarySettings | null>(null);
  const [saving, setSaving] = useState(false);
  const [mapsApiKey, setMapsApiKey] = useState<string>('');
  const [locating, setLocating] = useState(false);
  const [addressQuery, setAddressQuery] = useState('');
  const [geocoding, setGeocoding] = useState(false);

  const load = useCallback(async () => {
    const res = await apiRequest<{ settings: LibrarySettings }>('/api/admin/settings');
    setSettings(res.settings);
  }, []);

  useEffect(() => {
    load();
    apiRequest<{ mapsApiKey: string }>('/api/config')
      .then((res) => setMapsApiKey(res.mapsApiKey))
      .catch(() => {});
  }, [load]);

  const handleUseCurrentLocation = () => {
    if (!navigator.geolocation) {
      toast.push('Geolocation is not supported by your browser', 'error');
      return;
    }
    setLocating(true);
    navigator.geolocation.getCurrentPosition(
      (position) => {
        setLocating(false);
        const lat = position.coords.latitude;
        const lng = position.coords.longitude;
        setSettings((prev) =>
          prev
            ? {
                ...prev,
                latitude: Number(lat.toFixed(6)),
                longitude: Number(lng.toFixed(6)),
              }
            : prev
        );
        toast.push(`Fetched current GPS location successfully (${lat.toFixed(4)}, ${lng.toFixed(4)})`);
      },
      (error) => {
        setLocating(false);
        toast.push('Browser geolocation restricted in iframe. Please use Address Geocoding search below or click on the map!', 'error');
      },
      { enableHighAccuracy: true, timeout: 8000, maximumAge: 0 }
    );
  };

  const handleGeocodeAddress = async () => {
    if (!addressQuery.trim()) {
      toast.push('Please enter an address to search', 'error');
      return;
    }
    if (!mapsApiKey) {
      toast.push('Maps API key not configured', 'error');
      return;
    }
    setGeocoding(true);
    try {
      const res = await fetch(`https://maps.googleapis.com/maps/api/geocode/json?address=${encodeURIComponent(addressQuery)}&key=${mapsApiKey}`);
      const data = await res.json();
      if (data.status === 'OK' && data.results?.[0]?.geometry?.location) {
        const { lat, lng } = data.results[0].geometry.location;
        const formattedAddress = data.results[0].formatted_address;
        setSettings((prev) =>
          prev
            ? {
                ...prev,
                latitude: Number(lat.toFixed(6)),
                longitude: Number(lng.toFixed(6)),
                address: formattedAddress || prev.address,
              }
            : prev
        );
        toast.push(`Successfully located: ${formattedAddress} (${lat.toFixed(4)}, ${lng.toFixed(4)})`);
      } else {
        toast.push(`Geocoding failed: ${data.status || 'Address not found'}`, 'error');
      }
    } catch (err) {
      toast.push('Failed to lookup address coordinates', 'error');
    } finally {
      setGeocoding(false);
    }
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!settings) return;
    setSaving(true);
    try {
      const res = await apiRequest<{ settings: LibrarySettings }>('/api/admin/settings', {
        method: 'PUT',
        body: { patch: settings },
      });
      setSettings(res.settings);
      toast.push('Settings saved and broadcast live to the public website.');
    } catch (err) {
      toast.push(err instanceof ApiError ? err.message : 'Unable to save settings.', 'error');
    } finally {
      setSaving(false);
    }
  };

  if (!settings) return <div className="h-64 rounded-2xl bg-white border border-border animate-pulse" />;

  return (
    <div className="space-y-6">
      <PageHeader
        title="Library Settings"
        subtitle="Configure library profile, GPS geofence & QR attendance rules, and live public website sections."
      />

      <div className="flex flex-wrap gap-1 p-1 bg-beige/60 rounded-lg w-fit">
        {(
          [
            ['profile', 'Profile'],
            ['location', 'Location & Attendance'],
            ['website', 'Website'],
            ['email', 'Email & SMTP'],
            ['export', 'Export'],
          ] as const
        ).map(([key, label]) => (
          <button
            key={key}
            type="button"
            onClick={() => setTab(key)}
            className={`px-4 py-1.5 rounded-md text-xs font-medium transition-colors ${
              tab === key ? 'bg-white text-forest shadow-sm' : 'text-muted-foreground hover:text-forest'
            }`}
          >
            {label}
          </button>
        ))}
      </div>

      {tab === 'export' ? (
        <Card className="space-y-3">
          <h2 className="font-heading text-base font-semibold text-forest">Data Export Shortcut</h2>
          <p className="text-sm text-muted-foreground">
            Export all library records (including applications CSV/JSON) or reset the workspace.
          </p>
          <Link
            to="/admin/export"
            className="h-9 px-4 rounded-md bg-moss text-white text-xs font-semibold hover:bg-forest inline-flex items-center gap-1.5 w-fit"
          >
            <Database className="w-4 h-4" />
            Open Data Export
          </Link>
        </Card>
      ) : (
        <form onSubmit={handleSave} className="space-y-6">
          {tab === 'email' && (
            <Card className="space-y-4">
              <h2 className="font-heading text-base font-semibold text-forest">SMTP Email Configuration</h2>
              <p className="text-sm text-muted-foreground">
                Configure your SMTP server (such as Gmail SMTP with App Password, SendGrid, or custom mail server) so that notifications, student invites, and receipts are delivered directly to users' inboxes.
              </p>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-2">
                <Field label="SMTP Host" htmlFor="set-smtphost">
                  <input
                    id="set-smtphost"
                    placeholder="smtp.gmail.com"
                    value={settings.smtpHost || ''}
                    onChange={(e) => setSettings({ ...settings, smtpHost: e.target.value })}
                    className={INPUT_CLS}
                  />
                </Field>
                <Field label="SMTP Port" htmlFor="set-smtpport">
                  <input
                    id="set-smtpport"
                    type="number"
                    placeholder="587 or 465"
                    value={settings.smtpPort ?? 587}
                    onChange={(e) => setSettings({ ...settings, smtpPort: Number(e.target.value) })}
                    className={INPUT_CLS}
                  />
                </Field>
                <Field label="SMTP Username / Email" htmlFor="set-smtpuser">
                  <input
                    id="set-smtpuser"
                    placeholder="your-email@gmail.com"
                    value={settings.smtpUser || ''}
                    onChange={(e) => setSettings({ ...settings, smtpUser: e.target.value })}
                    className={INPUT_CLS}
                  />
                </Field>
                <Field label="SMTP Password / App Password" htmlFor="set-smtppass">
                  <input
                    id="set-smtppass"
                    type="password"
                    placeholder="16-character app password"
                    value={settings.smtpPass || ''}
                    onChange={(e) => setSettings({ ...settings, smtpPass: e.target.value })}
                    className={INPUT_CLS}
                  />
                </Field>
                <div className="sm:col-span-2">
                  <Field label="From Header (Sender Name & Email)" htmlFor="set-smtpfrom">
                    <input
                      id="set-smtpfrom"
                      placeholder="LibroFlow Library <noreply@libroflow.app>"
                      value={settings.smtpFrom || ''}
                      onChange={(e) => setSettings({ ...settings, smtpFrom: e.target.value })}
                      className={INPUT_CLS}
                    />
                  </Field>
                </div>
              </div>
            </Card>
          )}

          {tab === 'profile' && (
            <Card className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <Field label="Library Name" htmlFor="set-name">
                <input
                  id="set-name"
                  value={settings.libraryName}
                  onChange={(e) => setSettings({ ...settings, libraryName: e.target.value })}
                  className={INPUT_CLS}
                />
              </Field>
              <Field label="Contact Email" htmlFor="set-email">
                <input
                  id="set-email"
                  value={settings.email || ''}
                  onChange={(e) => setSettings({ ...settings, email: e.target.value })}
                  className={INPUT_CLS}
                />
              </Field>
              <Field label="Phone" htmlFor="set-phone">
                <input
                  id="set-phone"
                  value={settings.phone || ''}
                  onChange={(e) => setSettings({ ...settings, phone: e.target.value })}
                  className={INPUT_CLS}
                />
              </Field>
              <Field label="Opening Hours Text" htmlFor="set-hours">
                <input
                  id="set-hours"
                  value={settings.hoursText || ''}
                  onChange={(e) => setSettings({ ...settings, hoursText: e.target.value })}
                  className={INPUT_CLS}
                />
              </Field>
              <div className="sm:col-span-2">
                <Field label="Address" htmlFor="set-addr">
                  <input
                    id="set-addr"
                    value={settings.address || ''}
                    onChange={(e) => setSettings({ ...settings, address: e.target.value })}
                    className={INPUT_CLS}
                  />
                </Field>
              </div>
            </Card>
          )}

          {tab === 'location' && (
            <Card className="space-y-6">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <label className="flex items-center gap-2.5 text-sm font-medium text-forest cursor-pointer">
                  <input
                    type="checkbox"
                    checked={settings.gpsEnabled}
                    onChange={(e) => setSettings({ ...settings, gpsEnabled: e.target.checked })}
                    className="accent-moss w-4 h-4"
                  />
                  Require GPS geofence verification before QR attendance check-in
                </label>

                <button
                  type="button"
                  onClick={handleUseCurrentLocation}
                  disabled={locating}
                  className="h-9 px-4 rounded-md bg-moss text-white text-xs font-semibold hover:bg-forest inline-flex items-center gap-1.5 transition-colors disabled:opacity-50 shadow-sm"
                >
                  <Navigation className={`w-4 h-4 ${locating ? 'animate-spin' : ''}`} />
                  {locating ? 'Detecting GPS...' : 'Use My Current Location'}
                </button>
              </div>

              {/* Address Geocoding Search Box */}
              <div className="p-4 rounded-xl bg-beige/40 border border-border space-y-3">
                <label className="block text-xs font-semibold text-forest uppercase tracking-wider">
                  Find Location by Address (Google Maps Geocoding)
                </label>
                <div className="flex gap-2">
                  <input
                    type="text"
                    placeholder="e.g. Connaught Place, New Delhi or Library Street..."
                    value={addressQuery}
                    onChange={(e) => setAddressQuery(e.target.value)}
                    onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); handleGeocodeAddress(); } }}
                    className={`${INPUT_CLS} flex-1`}
                  />
                  <button
                    type="button"
                    onClick={handleGeocodeAddress}
                    disabled={geocoding}
                    className="h-9 px-4 rounded-md bg-forest text-white text-xs font-semibold hover:bg-forest/90 inline-flex items-center gap-1.5 transition-colors disabled:opacity-50 shrink-0"
                  >
                    <Search className={`w-4 h-4 ${geocoding ? 'animate-spin' : ''}`} />
                    {geocoding ? 'Searching...' : 'Find Coordinates'}
                  </button>
                </div>
                <p className="text-[11px] text-muted-foreground">
                  If browser GPS permission is restricted by your browser iframe, search your address above or click directly on the interactive map below.
                </p>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <Field label="Latitude" htmlFor="set-lat">
                  <input
                    id="set-lat"
                    type="number"
                    step="any"
                    value={settings.latitude ?? ''}
                    onChange={(e) =>
                      setSettings({
                        ...settings,
                        latitude: e.target.value === '' ? null : Number(e.target.value),
                      })
                    }
                    className={INPUT_CLS}
                  />
                </Field>
                <Field label="Longitude" htmlFor="set-lng">
                  <input
                    id="set-lng"
                    type="number"
                    step="any"
                    value={settings.longitude ?? ''}
                    onChange={(e) =>
                      setSettings({
                        ...settings,
                        longitude: e.target.value === '' ? null : Number(e.target.value),
                      })
                    }
                    className={INPUT_CLS}
                  />
                </Field>
                <Field label="Geofence Radius (metres)" htmlFor="set-rad">
                  <input
                    id="set-rad"
                    type="number"
                    min={5}
                    value={settings.geofenceRadius}
                    onChange={(e) =>
                      setSettings({ ...settings, geofenceRadius: Number(e.target.value) })
                    }
                    className={INPUT_CLS}
                  />
                </Field>
                <Field label="Min GPS Accuracy (metres)" htmlFor="set-acc">
                  <input
                    id="set-acc"
                    type="number"
                    min={10}
                    value={settings.minAccuracy}
                    onChange={(e) =>
                      setSettings({ ...settings, minAccuracy: Number(e.target.value) })
                    }
                    className={INPUT_CLS}
                  />
                </Field>
                <Field label="QR Validity (days)" htmlFor="set-qrdays">
                  <input
                    id="set-qrdays"
                    type="number"
                    min={1}
                    value={settings.qrValidityDays}
                    onChange={(e) =>
                      setSettings({ ...settings, qrValidityDays: Number(e.target.value) })
                    }
                    className={INPUT_CLS}
                  />
                </Field>
                <Field label="Time Zone" htmlFor="set-tz">
                  <input
                    id="set-tz"
                    value={settings.timeZone}
                    onChange={(e) => setSettings({ ...settings, timeZone: e.target.value })}
                    className={INPUT_CLS}
                  />
                </Field>
              </div>

              {mapsApiKey && settings.latitude != null && settings.longitude != null ? (
                <div className="space-y-2 pt-2">
                  <div className="flex items-center justify-between text-xs font-semibold text-forest">
                    <span className="flex items-center gap-1.5">
                      <MapPin className="w-4 h-4 text-moss" />
                      Library Geofence Map Preview (Click or drag pin to adjust)
                    </span>
                    <span className="text-muted-foreground font-normal">
                      Lat: {settings.latitude.toFixed(5)}, Lng: {settings.longitude.toFixed(5)}
                    </span>
                  </div>
                  <div className="w-full h-72 rounded-xl overflow-hidden border border-border shadow-sm">
                    <APIProvider apiKey={mapsApiKey}>
                      <Map
                        mapId="DEMO_MAP_ID"
                        defaultCenter={{ lat: Number(settings.latitude), lng: Number(settings.longitude) }}
                        center={{ lat: Number(settings.latitude), lng: Number(settings.longitude) }}
                        defaultZoom={16}
                        gestureHandling="greedy"
                        internalUsageAttributionIds={["gmp_mcp_codeassist_v1_aistudio"]}
                        onClick={(e) => {
                          if (e.detail.latLng) {
                            setSettings({
                              ...settings,
                              latitude: Number(e.detail.latLng.lat.toFixed(6)),
                              longitude: Number(e.detail.latLng.lng.toFixed(6)),
                            });
                          }
                        }}
                      >
                        <AdvancedMarker
                          position={{ lat: Number(settings.latitude), lng: Number(settings.longitude) }}
                          draggable={true}
                          onDragEnd={(e) => {
                            if (e.latLng) {
                              setSettings({
                                ...settings,
                                latitude: Number(e.latLng.lat().toFixed(6)),
                                longitude: Number(e.latLng.lng().toFixed(6)),
                              });
                            }
                          }}
                        />
                      </Map>
                    </APIProvider>
                  </div>
                </div>
              ) : null}
            </Card>
          )}

          {tab === 'website' && (
            <Card className="space-y-4">
              <Field label="Hero Heading" htmlFor="set-htitle">
                <input
                  id="set-htitle"
                  value={settings.heroTitle}
                  onChange={(e) => setSettings({ ...settings, heroTitle: e.target.value })}
                  className={INPUT_CLS}
                />
              </Field>
              <Field label="Hero Subtitle" htmlFor="set-hsub">
                <textarea
                  id="set-hsub"
                  rows={2}
                  value={settings.heroSubtitle}
                  onChange={(e) => setSettings({ ...settings, heroSubtitle: e.target.value })}
                  className={TEXTAREA_CLS}
                />
              </Field>
              <Field label="Hero Image URL (optional)" htmlFor="set-himg">
                <input
                  id="set-himg"
                  value={settings.heroImage || ''}
                  onChange={(e) => setSettings({ ...settings, heroImage: e.target.value })}
                  placeholder="https://... or leave empty for architectural backdrop"
                  className={INPUT_CLS}
                />
              </Field>
              <Field label="About Section Copy" htmlFor="set-about">
                <textarea
                  id="set-about"
                  rows={3}
                  value={settings.about}
                  onChange={(e) => setSettings({ ...settings, about: e.target.value })}
                  className={TEXTAREA_CLS}
                />
              </Field>
              <Field label="Library Rules (one per line)" htmlFor="set-rules">
                <textarea
                  id="set-rules"
                  rows={4}
                  value={settings.rules}
                  onChange={(e) => setSettings({ ...settings, rules: e.target.value })}
                  className={TEXTAREA_CLS}
                />
              </Field>
              <Field label="Android APK Download URL (optional)" htmlFor="set-apk">
                <input
                  id="set-apk"
                  value={settings.apkUrl || ''}
                  onChange={(e) => setSettings({ ...settings, apkUrl: e.target.value })}
                  placeholder="https://..."
                  className={INPUT_CLS}
                />
              </Field>

              <div className="pt-2">
                <p className="text-xs font-semibold uppercase tracking-wider text-muted-foreground mb-2.5">
                  Visible Website Sections
                </p>
                <div className="flex flex-wrap gap-4 text-sm text-forest">
                  {(
                    Object.keys(settings.sections) as Array<keyof typeof settings.sections>
                  ).map((secKey) => (
                    <label key={secKey} className="flex items-center gap-2 capitalize cursor-pointer">
                      <input
                        type="checkbox"
                        checked={settings.sections[secKey]}
                        onChange={(e) =>
                          setSettings({
                            ...settings,
                            sections: { ...settings.sections, [secKey]: e.target.checked },
                          })
                        }
                        className="accent-moss w-4 h-4"
                      />
                      {secKey}
                    </label>
                  ))}
                </div>
              </div>
            </Card>
          )}

          <div>
            <button
              type="submit"
              disabled={saving}
              className="h-10 px-5 rounded-lg bg-moss text-white text-sm font-semibold hover:bg-forest inline-flex items-center gap-2"
            >
              <Save className="w-4 h-4" />
              {saving ? 'Saving...' : 'Save Settings'}
            </button>
          </div>
        </form>
      )}
    </div>
  );
}
