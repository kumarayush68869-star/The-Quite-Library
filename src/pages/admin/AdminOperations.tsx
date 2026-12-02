import React, { useCallback, useEffect, useState } from 'react';
import {
  Bell,
  BookMarked,
  Clock,
  Copy,
  CreditCard,
  Edit3,
  History,
  Pin,
  Plus,
  QrCode,
  RefreshCw,
  Search,
  ShieldOff,
  Trash2,
  XCircle,
} from 'lucide-react';
import { ApiError, apiRequest } from '../../lib/api';
import { hasPermission } from '../../lib/access';
import { useAuth } from '../../lib/auth';
import {
  formatDurationMinutes,
  formatLocalDateTime,
  formatLocalTime,
  formatRupees,
} from '../../lib/library-utils';
import { useRealtimeEvent } from '../../lib/realtime';
import type {
  AttendanceSession,
  MembershipPlan,
  Notice,
  Payment,
  QrToken,
  Student,
} from '../../lib/types';
import {
  Card,
  ConfirmDialog,
  EmptyState,
  Field,
  INPUT_CLS,
  Modal,
  PageHeader,
  StatusBadge,
  TEXTAREA_CLS,
  useToast,
} from '../../components/shared/Bits';

// ============================================================================
// 1. Live Attendance & QR (/admin/attendance)
// ============================================================================

export function AdminAttendancePage() {
  const { user } = useAuth();
  const toast = useToast();
  const canManage = hasPermission(user, 'attendance.manage');

  const [openSessions, setOpenSessions] = useState<AttendanceSession[]>([]);
  const [activeQr, setActiveQr] = useState<QrToken | null>(null);
  const [qrDataUrl, setQrDataUrl] = useState('');
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);

  const [resolveTarget, setResolveTarget] = useState<AttendanceSession | null>(null);
  const [resolveReason, setResolveReason] = useState('Student forgot to scan on exit');

  const load = useCallback(async () => {
    try {
      const res = await apiRequest<{
        openSessions: AttendanceSession[];
        activeQr: QrToken | null;
        qrDataUrl: string;
      }>('/api/admin/attendance');
      setOpenSessions(res.openSessions);
      setActiveQr(res.activeQr);
      setQrDataUrl(res.qrDataUrl);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  useRealtimeEvent(['attendance:updated', 'qr:updated', 'system:wiped'], () => {
    load();
  });

  const handleGenerateQr = async () => {
    setBusy(true);
    try {
      const res = await apiRequest<{ activeQr: QrToken; qrDataUrl: string }>(
        '/api/admin/qr/generate',
        { method: 'POST' }
      );
      setActiveQr(res.activeQr);
      setQrDataUrl(res.qrDataUrl);
      toast.push('New entrance QR code generated. Previous QR tokens revoked.');
    } catch (err) {
      toast.push(err instanceof ApiError ? err.message : 'Failed to generate QR.', 'error');
    } finally {
      setBusy(false);
    }
  };

  const handleRevokeQr = async () => {
    if (!activeQr) return;
    setBusy(true);
    try {
      await apiRequest(`/api/admin/qr/${activeQr.id}/revoke`, { method: 'POST' });
      toast.push('Entrance QR code revoked immediately.');
      load();
    } catch (err) {
      toast.push(err instanceof ApiError ? err.message : 'Failed to revoke QR.', 'error');
    } finally {
      setBusy(false);
    }
  };

  const handleResolveSession = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!resolveTarget) return;
    setBusy(true);
    try {
      await apiRequest(`/api/admin/attendance/${resolveTarget.id}/resolve`, {
        method: 'POST',
        body: { reason: resolveReason },
      });
      toast.push(`Closed open session for ${resolveTarget.libraryId}.`);
      setResolveTarget(null);
      load();
    } catch (err) {
      toast.push(err instanceof ApiError ? err.message : 'Failed to close session.', 'error');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title="Live Attendance & Entrance QR"
        subtitle="Manage the active entrance QR code and monitor students currently inside the reading hall."
      />

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* QR Code Card */}
        <Card className="lg:col-span-5">
          <div className="flex items-center justify-between gap-2 mb-4">
            <div>
              <h2 className="font-heading text-base font-semibold text-forest">
                Entrance QR Code
              </h2>
              <p className="text-xs text-muted-foreground">
                Exactly one active QR token at a time
              </p>
            </div>
            {activeQr && <StatusBadge status="active" />}
          </div>

          {loading ? (
            <div className="h-56 rounded-xl bg-muted animate-pulse" />
          ) : activeQr && qrDataUrl ? (
            <div className="space-y-4">
              <div className="rounded-xl border border-border bg-cream p-5 flex flex-col items-center">
                <img
                  src={qrDataUrl}
                  alt="Active Library Entrance QR Code"
                  className="w-52 h-52 rounded-lg bg-white p-2 border border-border"
                />
                <p className="text-[11px] text-muted-foreground mt-3 tabular-nums">
                  Expires: {formatLocalDateTime(activeQr.expiresAt)}
                </p>
              </div>
              <div className="rounded-lg bg-muted/70 px-3 py-2 flex items-center justify-between gap-2 text-xs">
                <code className="truncate font-mono text-forest" data-testid="active-qr-token">
                  {activeQr.token}
                </code>
                <button
                  type="button"
                  onClick={() => {
                    navigator.clipboard?.writeText(activeQr.token);
                    toast.push('QR token copied to clipboard.');
                  }}
                  aria-label="Copy QR token"
                  className="p-1 text-moss hover:text-forest shrink-0"
                >
                  <Copy className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
          ) : (
            <EmptyState
              icon={<QrCode className="w-6 h-6" />}
              title="No active QR code"
              description="Generate a daily entrance QR code so students can check in and out."
            />
          )}

          {canManage && (
            <div className="mt-5 flex flex-wrap gap-2">
              <button
                type="button"
                disabled={busy}
                onClick={handleGenerateQr}
                className="flex-1 h-9 px-4 rounded-md bg-moss text-white text-xs font-semibold hover:bg-forest inline-flex items-center justify-center gap-1.5"
              >
                <RefreshCw className="w-3.5 h-3.5" />
                {activeQr ? 'Regenerate QR' : 'Generate QR'}
              </button>
              {activeQr && (
                <button
                  type="button"
                  disabled={busy}
                  onClick={handleRevokeQr}
                  className="h-9 px-4 rounded-md border border-red-200 bg-red-50 text-xs font-medium text-red-700 hover:bg-red-100 inline-flex items-center gap-1.5"
                >
                  <ShieldOff className="w-3.5 h-3.5" />
                  Revoke
                </button>
              )}
            </div>
          )}
        </Card>

        {/* Who is Inside / Open Sessions */}
        <Card className="lg:col-span-7">
          <div className="flex items-center justify-between mb-4">
            <div>
              <h2 className="font-heading text-base font-semibold text-forest">
                Currently Inside ({openSessions.length})
              </h2>
              <p className="text-xs text-muted-foreground">
                Open sessions update live when students scan in or out
              </p>
            </div>
          </div>

          {openSessions.length === 0 ? (
            <EmptyState
              icon={<Clock className="w-5 h-5" />}
              title="Reading hall is currently empty"
              description="Active student sessions will appear here in real time upon QR check-in."
            />
          ) : (
            <div className="divide-y divide-border">
              {openSessions.map((ses) => (
                <div
                  key={ses.id}
                  className="py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                >
                  <div>
                    <p className="font-medium text-sm text-forest">
                      {ses.studentName}{' '}
                      <span className="font-mono text-xs text-muted-foreground ml-1">
                        {ses.libraryId}
                      </span>
                    </p>
                    <p className="text-xs text-muted-foreground tabular-nums mt-0.5">
                      Checked in at {formatLocalTime(ses.checkIn)} ({ses.dateKey})
                    </p>
                  </div>
                  {canManage && (
                    <button
                      type="button"
                      onClick={() => {
                        setResolveTarget(ses);
                        setResolveReason('Student forgot to scan on exit');
                      }}
                      className="h-8 px-3 rounded-md border border-border bg-white text-xs font-medium text-forest hover:bg-muted inline-flex items-center gap-1 self-start sm:self-auto"
                    >
                      <XCircle className="w-3.5 h-3.5 text-amber-700" />
                      Close session
                    </button>
                  )}
                </div>
              ))}
            </div>
          )}
        </Card>
      </div>

      <Modal
        open={Boolean(resolveTarget)}
        onClose={() => setResolveTarget(null)}
        title={`Close Open Session — ${resolveTarget?.libraryId || ''}`}
      >
        <form onSubmit={handleResolveSession} className="space-y-4">
          <Field label="Reason for manual closure" htmlFor="res-reason" required>
            <input
              id="res-reason"
              type="text"
              required
              value={resolveReason}
              onChange={(e) => setResolveReason(e.target.value)}
              className={INPUT_CLS}
            />
          </Field>
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setResolveTarget(null)}
              className="h-9 px-4 rounded-md border border-border bg-white text-xs font-medium text-forest"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={busy}
              className="h-9 px-4 rounded-md bg-moss text-white text-xs font-semibold hover:bg-forest"
            >
              Close Session
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}

// ============================================================================
// 2. Attendance History (/admin/attendance-history)
// ============================================================================

export function AdminAttendanceHistoryPage() {
  const [sessions, setSessions] = useState<AttendanceSession[]>([]);
  const [dateKey, setDateKey] = useState('');
  const [search, setSearch] = useState('');
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    const qs = new URLSearchParams();
    if (dateKey) qs.set('dateKey', dateKey);
    if (search.trim()) qs.set('search', search.trim());
    try {
      const res = await apiRequest<{ sessions: AttendanceSession[] }>(
        `/api/admin/attendance-history?${qs.toString()}`
      );
      setSessions(res.sessions);
    } finally {
      setLoading(false);
    }
  }, [dateKey, search]);

  useEffect(() => {
    load();
  }, [load]);

  useRealtimeEvent(['attendance:updated', 'system:wiped'], () => load());

  const totalMinutes = sessions.reduce((sum, s) => sum + (s.durationMinutes || 0), 0);

  return (
    <div className="space-y-6">
      <PageHeader
        title="Attendance History"
        subtitle="Searchable historical log of student entries, exits, durations, and staff-resolved sessions."
      />

      <Card>
        <div className="flex flex-col sm:flex-row gap-3">
          <div className="flex-1 relative">
            <Search className="w-4 h-4 text-muted-foreground absolute left-3 top-3" />
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search student name or Library ID..."
              aria-label="Search attendance history"
              className={`${INPUT_CLS} pl-9`}
            />
          </div>
          <input
            type="date"
            aria-label="Filter by date"
            value={dateKey}
            onChange={(e) => setDateKey(e.target.value)}
            className={`${INPUT_CLS} sm:w-48`}
          />
        </div>
      </Card>

      {loading ? (
        <div className="h-48 rounded-2xl bg-white border border-border animate-pulse" />
      ) : sessions.length === 0 ? (
        <EmptyState
          icon={<History className="w-6 h-6" />}
          title="No attendance records found"
          description="Try clearing your filters or check back after students scan the entrance QR code."
        />
      ) : (
        <Card className="p-0 overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-sm">
              <thead>
                <tr className="border-b border-border bg-cream/70 text-[11px] uppercase tracking-wider text-muted-foreground">
                  <th className="py-3 px-4">Date</th>
                  <th className="py-3 px-4">Student</th>
                  <th className="py-3 px-4">Check In</th>
                  <th className="py-3 px-4">Check Out</th>
                  <th className="py-3 px-4">Duration</th>
                  <th className="py-3 px-4">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {sessions.map((s) => (
                  <tr key={s.id}>
                    <td className="py-3 px-4 tabular-nums text-xs">{s.dateKey}</td>
                    <td className="py-3 px-4">
                      <span className="font-medium text-forest">{s.studentName}</span>
                      <span className="font-mono text-xs text-muted-foreground ml-2">
                        {s.libraryId}
                      </span>
                    </td>
                    <td className="py-3 px-4 text-xs tabular-nums">
                      {formatLocalTime(s.checkIn)}
                    </td>
                    <td className="py-3 px-4 text-xs tabular-nums">
                      {s.checkOut ? formatLocalTime(s.checkOut) : '—'}
                    </td>
                    <td className="py-3 px-4 text-xs tabular-nums font-medium text-forest">
                      {s.durationMinutes ? formatDurationMinutes(s.durationMinutes) : '—'}
                    </td>
                    <td className="py-3 px-4">
                      <StatusBadge status={s.status} />
                    </td>
                  </tr>
                ))}
              </tbody>
              <tfoot>
                <tr className="border-t border-border bg-cream/60 text-xs font-semibold text-forest">
                  <td colSpan={4} className="py-3 px-4">
                    Total ({sessions.length} sessions)
                  </td>
                  <td colSpan={2} className="py-3 px-4 tabular-nums">
                    {formatDurationMinutes(totalMinutes)}
                  </td>
                </tr>
              </tfoot>
            </table>
          </div>
        </Card>
      )}
    </div>
  );
}

// ============================================================================
// 3. Payments & Fee Ledger (/admin/payments)
// ============================================================================

export function AdminPaymentsPage() {
  const { user } = useAuth();
  const toast = useToast();
  const canManage = hasPermission(user, 'payments.manage');

  const [payments, setPayments] = useState<Payment[]>([]);
  const [dues, setDues] = useState<
    Array<{
      studentId: string;
      libraryId: string;
      fullName: string;
      planName: string;
      totalFee: number;
      discount: number;
      totalPaid: number;
      dueAmount: number;
    }>
  >([]);
  const [typeFilter, setTypeFilter] = useState('all');
  const [monthFilter, setMonthFilter] = useState('');
  const [modalOpen, setModalOpen] = useState(false);

  const [studentId, setStudentId] = useState('');
  const [amount, setAmount] = useState('');
  const [type, setType] = useState<'payment' | 'refund'>('payment');
  const [method, setMethod] = useState('UPI');
  const [reference, setReference] = useState('');
  const [note, setNote] = useState('');
  const [saving, setSaving] = useState(false);

  const load = useCallback(async () => {
    const res = await apiRequest<{ payments: Payment[]; dues: typeof dues }>('/api/admin/payments');
    setPayments(res.payments);
    setDues(res.dues);
    if (!studentId && res.dues[0]) setStudentId(res.dues[0].studentId);
  }, [studentId]);

  useEffect(() => {
    load();
  }, [load]);

  useRealtimeEvent(['payment:recorded', 'student:updated', 'system:wiped'], () => load());

  const filtered = payments.filter((p) => {
    if (typeFilter !== 'all' && p.type !== typeFilter) return false;
    if (monthFilter && !p.paidOn.startsWith(monthFilter)) return false;
    return true;
  });

  const netFiltered = filtered.reduce(
    (sum, p) => sum + (p.type === 'refund' ? -p.amount : p.amount),
    0
  );
  const totalOutstanding = dues.reduce((sum, d) => sum + d.dueAmount, 0);

  const handleRecord = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      const res = await apiRequest<{ payment: Payment }>('/api/admin/payments', {
        method: 'POST',
        body: { studentId, amount: Number(amount), type, method, reference, note },
      });
      toast.push(`Recorded ${res.payment.receiptNo} (${formatRupees(res.payment.amount)}).`);
      setModalOpen(false);
      setAmount('');
      setReference('');
      setNote('');
      load();
    } catch (err) {
      toast.push(err instanceof ApiError ? err.message : 'Payment failed.', 'error');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title="Payments & Fee Ledger"
        subtitle="Record fee payments and refunds, generate consecutive receipts (RCT-00001), and track pending student dues."
        actions={
          canManage && (
            <button
              type="button"
              onClick={() => setModalOpen(true)}
              className="h-9 px-4 rounded-md bg-moss text-white text-sm font-medium hover:bg-forest inline-flex items-center gap-1.5"
            >
              <CreditCard className="w-4 h-4" />
              Record payment
            </button>
          )
        }
      />

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        <Card>
          <p className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
            Filtered Net Collection
          </p>
          <p className="font-heading text-2xl font-semibold text-forest tabular-nums mt-1">
            {formatRupees(netFiltered)}
          </p>
        </Card>
        <Card>
          <p className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
            Total Pending Dues Across Students
          </p>
          <p className="font-heading text-2xl font-semibold text-forest tabular-nums mt-1">
            {formatRupees(totalOutstanding)}
          </p>
        </Card>
      </div>

      <Card>
        <div className="flex flex-wrap gap-3">
          <select
            aria-label="Filter by payment type"
            value={typeFilter}
            onChange={(e) => setTypeFilter(e.target.value)}
            className={`${INPUT_CLS} w-44`}
          >
            <option value="all">All Types</option>
            <option value="payment">Payments</option>
            <option value="refund">Refunds</option>
          </select>
          <input
            type="month"
            aria-label="Filter by month"
            value={monthFilter}
            onChange={(e) => setMonthFilter(e.target.value)}
            className={`${INPUT_CLS} w-48`}
          />
        </div>
      </Card>

      {filtered.length === 0 ? (
        <EmptyState
          icon={<CreditCard className="w-6 h-6" />}
          title="No transactions recorded"
          description="Record a student payment or refund to generate receipts."
        />
      ) : (
        <Card className="p-0 overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-sm">
              <thead>
                <tr className="border-b border-border bg-cream/70 text-[11px] uppercase tracking-wider text-muted-foreground">
                  <th className="py-3 px-4">Receipt</th>
                  <th className="py-3 px-4">Student</th>
                  <th className="py-3 px-4">Type</th>
                  <th className="py-3 px-4">Method</th>
                  <th className="py-3 px-4">Paid On</th>
                  <th className="py-3 px-4 text-right">Amount</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {filtered.map((p) => (
                  <tr key={p.id}>
                    <td className="py-3 px-4 font-mono text-xs font-semibold text-forest">
                      {p.receiptNo}
                    </td>
                    <td className="py-3 px-4">
                      <span className="font-medium text-forest">{p.studentName}</span>
                      <span className="font-mono text-xs text-muted-foreground ml-2">
                        {p.libraryId}
                      </span>
                    </td>
                    <td className="py-3 px-4">
                      <StatusBadge status={p.type} />
                    </td>
                    <td className="py-3 px-4 text-xs text-muted-foreground">{p.method}</td>
                    <td className="py-3 px-4 text-xs tabular-nums">{p.paidOn}</td>
                    <td className="py-3 px-4 text-right font-semibold tabular-nums text-forest">
                      {p.type === 'refund' ? '-' : ''}
                      {formatRupees(p.amount)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Card>
      )}

      <Modal open={modalOpen} onClose={() => setModalOpen(false)} title="Record Payment / Refund">
        <form onSubmit={handleRecord} className="space-y-4">
          <Field label="Student" htmlFor="pay-student" required>
            <select
              id="pay-student"
              required
              value={studentId}
              onChange={(e) => setStudentId(e.target.value)}
              className={INPUT_CLS}
            >
              <option value="">Select student</option>
              {dues.map((d) => (
                <option key={d.studentId} value={d.studentId}>
                  {d.libraryId} — {d.fullName} (Due: {formatRupees(d.dueAmount)})
                </option>
              ))}
            </select>
          </Field>
          <div className="grid grid-cols-2 gap-4">
            <Field label="Type" htmlFor="pay-type">
              <select
                id="pay-type"
                value={type}
                onChange={(e) => setType(e.target.value as 'payment' | 'refund')}
                className={INPUT_CLS}
              >
                <option value="payment">Payment</option>
                <option value="refund">Refund</option>
              </select>
            </Field>
            <Field label="Amount (₹)" htmlFor="pay-amount" required>
              <input
                id="pay-amount"
                type="number"
                min={1}
                required
                value={amount}
                onChange={(e) => setAmount(e.target.value)}
                className={INPUT_CLS}
              />
            </Field>
          </div>
          <div className="grid grid-cols-2 gap-4">
            <Field label="Method" htmlFor="pay-method">
              <select
                id="pay-method"
                value={method}
                onChange={(e) => setMethod(e.target.value)}
                className={INPUT_CLS}
              >
                <option value="UPI">UPI</option>
                <option value="Cash">Cash</option>
                <option value="Card">Card</option>
                <option value="Bank Transfer">Bank Transfer</option>
              </select>
            </Field>
            <Field label="Reference" htmlFor="pay-ref">
              <input
                id="pay-ref"
                type="text"
                value={reference}
                onChange={(e) => setReference(e.target.value)}
                placeholder="Txn / UTR #"
                className={INPUT_CLS}
              />
            </Field>
          </div>
          <Field label="Note" htmlFor="pay-note">
            <input
              id="pay-note"
              type="text"
              value={note}
              onChange={(e) => setNote(e.target.value)}
              className={INPUT_CLS}
            />
          </Field>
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
              disabled={saving || !studentId}
              className="h-9 px-4 rounded-md bg-moss text-white text-xs font-semibold hover:bg-forest"
            >
              {saving ? 'Recording...' : 'Save Transaction'}
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}

// ============================================================================
// 4. Membership Plans CRUD (/admin/plans)
// ============================================================================

export function AdminPlansPage() {
  const toast = useToast();
  const [plans, setPlans] = useState<MembershipPlan[]>([]);
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<MembershipPlan | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<MembershipPlan | null>(null);

  const [name, setName] = useState('');
  const [price, setPrice] = useState('800');
  const [validityDays, setValidityDays] = useState('30');
  const [dailyHours, setDailyHours] = useState('4');
  const [admissionFee, setAdmissionFee] = useState('0');
  const [deposit, setDeposit] = useState('0');
  const [overtimeRate, setOvertimeRate] = useState('0');
  const [description, setDescription] = useState('');
  const [terms, setTerms] = useState('');
  const [active, setActive] = useState(true);

  const load = useCallback(async () => {
    const res = await apiRequest<{ plans: MembershipPlan[] }>('/api/admin/plans');
    setPlans(res.plans);
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const openEditor = (plan: MembershipPlan | null) => {
    setEditing(plan);
    setName(plan?.name || '');
    setPrice(String(plan?.price ?? 800));
    setValidityDays(String(plan?.validityDays ?? 30));
    setDailyHours(String(plan?.dailyHours ?? 4));
    setAdmissionFee(String(plan?.admissionFee ?? 0));
    setDeposit(String(plan?.deposit ?? 0));
    setOvertimeRate(String(plan?.overtimeRate ?? 0));
    setDescription(plan?.description || '');
    setTerms(plan?.terms || '');
    setActive(plan ? plan.active : true);
    setModalOpen(true);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    const payload = {
      name,
      price: Number(price),
      validityDays: Number(validityDays),
      dailyHours: Number(dailyHours),
      admissionFee: Number(admissionFee),
      deposit: Number(deposit),
      overtimeRate: Number(overtimeRate),
      description,
      terms,
      active,
    };
    try {
      if (editing) {
        await apiRequest(`/api/admin/plans/${editing.id}`, { method: 'PUT', body: payload });
        toast.push(`Updated plan "${name}". Public website & application portal synced live.`);
      } else {
        await apiRequest('/api/admin/plans', { method: 'POST', body: payload });
        toast.push(`Created plan "${name}".`);
      }
      setModalOpen(false);
      load();
    } catch (err) {
      toast.push(err instanceof ApiError ? err.message : 'Unable to save plan.', 'error');
    }
  };

  const handleDelete = async () => {
    if (!deleteTarget) return;
    await apiRequest(`/api/admin/plans/${deleteTarget.id}`, { method: 'DELETE' });
    toast.push(`Deleted plan "${deleteTarget.name}".`);
    setDeleteTarget(null);
    load();
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title="Membership Plans"
        subtitle="Active plans appear dynamically on the public website and the Online Membership Application form."
        actions={
          <button
            type="button"
            onClick={() => openEditor(null)}
            className="h-9 px-4 rounded-md bg-moss text-white text-sm font-medium hover:bg-forest inline-flex items-center gap-1.5"
          >
            <Plus className="w-4 h-4" />
            Add plan
          </button>
        }
      />

      {plans.length === 0 ? (
        <EmptyState
          icon={<BookMarked className="w-6 h-6" />}
          title="No membership plans yet"
          description="Create at least one active plan so visitors can apply online."
        />
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
          {plans.map((p) => (
            <Card key={p.id} className="flex flex-col justify-between">
              <div>
                <div className="flex items-start justify-between gap-2">
                  <h3 className="font-heading text-base font-semibold text-forest">{p.name}</h3>
                  <StatusBadge status={p.active ? 'active' : 'inactive'} />
                </div>
                <p className="font-heading text-2xl font-semibold text-forest tabular-nums mt-2">
                  {formatRupees(p.price)}
                  <span className="text-xs font-normal text-muted-foreground ml-1">
                    / {p.validityDays} days
                  </span>
                </p>
                <div className="mt-3 text-xs text-muted-foreground space-y-1">
                  <p>Daily hours: {p.dailyHours} hrs/day</p>
                  <p>
                    Admission fee: {formatRupees(p.admissionFee)} · Deposit:{' '}
                    {formatRupees(p.deposit)}
                  </p>
                </div>
                {p.description && <p className="text-xs text-ink/80 mt-2">{p.description}</p>}
              </div>
              <div className="mt-5 pt-3 border-t border-border flex items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={() => openEditor(p)}
                  className="h-8 px-3 rounded-md border border-border bg-white text-xs font-medium text-forest hover:bg-muted inline-flex items-center gap-1"
                >
                  <Edit3 className="w-3.5 h-3.5" />
                  Edit
                </button>
                <button
                  type="button"
                  onClick={() => setDeleteTarget(p)}
                  className="h-8 px-3 rounded-md border border-red-200 bg-red-50 text-xs font-medium text-red-700 hover:bg-red-100 inline-flex items-center gap-1"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  Delete
                </button>
              </div>
            </Card>
          ))}
        </div>
      )}

      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title={editing ? 'Edit Membership Plan' : 'Add Membership Plan'}
        maxWidth="max-w-xl"
      >
        <form onSubmit={handleSave} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <Field label="Plan Name" htmlFor="pl-name" required>
              <input
                id="pl-name"
                required
                value={name}
                onChange={(e) => setName(e.target.value)}
                className={INPUT_CLS}
              />
            </Field>
            <Field label="Price (₹)" htmlFor="pl-price" required>
              <input
                id="pl-price"
                type="number"
                min={0}
                required
                value={price}
                onChange={(e) => setPrice(e.target.value)}
                className={INPUT_CLS}
              />
            </Field>
            <Field label="Validity (days)" htmlFor="pl-days">
              <input
                id="pl-days"
                type="number"
                min={1}
                value={validityDays}
                onChange={(e) => setValidityDays(e.target.value)}
                className={INPUT_CLS}
              />
            </Field>
            <Field label="Daily Study Hours" htmlFor="pl-hours">
              <input
                id="pl-hours"
                type="number"
                min={1}
                value={dailyHours}
                onChange={(e) => setDailyHours(e.target.value)}
                className={INPUT_CLS}
              />
            </Field>
            <Field label="Admission Fee (₹)" htmlFor="pl-adm">
              <input
                id="pl-adm"
                type="number"
                min={0}
                value={admissionFee}
                onChange={(e) => setAdmissionFee(e.target.value)}
                className={INPUT_CLS}
              />
            </Field>
            <Field label="Refundable Deposit (₹)" htmlFor="pl-dep">
              <input
                id="pl-dep"
                type="number"
                min={0}
                value={deposit}
                onChange={(e) => setDeposit(e.target.value)}
                className={INPUT_CLS}
              />
            </Field>
          </div>
          <Field label="Description" htmlFor="pl-desc">
            <textarea
              id="pl-desc"
              rows={2}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              className={TEXTAREA_CLS}
            />
          </Field>
          <Field label="Membership Terms" htmlFor="pl-terms">
            <textarea
              id="pl-terms"
              rows={2}
              value={terms}
              onChange={(e) => setTerms(e.target.value)}
              className={TEXTAREA_CLS}
            />
          </Field>
          <label className="flex items-center gap-2 text-sm text-forest cursor-pointer">
            <input
              type="checkbox"
              checked={active}
              onChange={(e) => setActive(e.target.checked)}
              className="accent-moss w-4 h-4"
            />
            Active (visible on website and online application form)
          </label>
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
              Save Plan
            </button>
          </div>
        </form>
      </Modal>

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        title={`Delete "${deleteTarget?.name || ''}"?`}
        description="Existing students keep their copied plan details, but new applicants will no longer see this plan."
        confirmLabel="Delete Plan"
        destructive
        onConfirm={handleDelete}
        onCancel={() => setDeleteTarget(null)}
      />
    </div>
  );
}

// ============================================================================
// 5. Notices CRUD (/admin/notices)
// ============================================================================

export function AdminNoticesPage() {
  const toast = useToast();
  const [notices, setNotices] = useState<Notice[]>([]);
  const [students, setStudents] = useState<Pick<Student, 'id' | 'libraryId' | 'fullName'>[]>([]);
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<Notice | null>(null);

  const [title, setTitle] = useState('');
  const [body, setBody] = useState('');
  const [status, setStatus] = useState<'draft' | 'published'>('published');
  const [pinned, setPinned] = useState(false);
  const [showOnWebsite, setShowOnWebsite] = useState(true);
  const [audience, setAudience] = useState<'all' | 'selected'>('all');
  const [studentIds, setStudentIds] = useState<string[]>([]);

  const load = useCallback(async () => {
    const res = await apiRequest<{
      notices: Notice[];
      students: Pick<Student, 'id' | 'libraryId' | 'fullName'>[];
    }>('/api/admin/notices');
    setNotices(res.notices);
    setStudents(res.students);
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const openEditor = (n: Notice | null) => {
    setEditing(n);
    setTitle(n?.title || '');
    setBody(n?.body || '');
    setStatus(n?.status || 'published');
    setPinned(n?.pinned ?? false);
    setShowOnWebsite(n?.showOnWebsite ?? true);
    setAudience(n?.audience || 'all');
    setStudentIds(n?.studentIds || []);
    setModalOpen(true);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    const payload = { title, body, status, pinned, showOnWebsite, audience, studentIds };
    if (editing) {
      await apiRequest(`/api/admin/notices/${editing.id}`, { method: 'PUT', body: payload });
      toast.push('Notice updated.');
    } else {
      await apiRequest('/api/admin/notices', { method: 'POST', body: payload });
      toast.push('Notice published.');
    }
    setModalOpen(false);
    load();
  };

  const handleDelete = async (id: string) => {
    await apiRequest(`/api/admin/notices/${id}`, { method: 'DELETE' });
    toast.push('Notice deleted.');
    load();
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title="Notices & Announcements"
        subtitle="Publish announcements to the public website, all students, or selected students."
        actions={
          <button
            type="button"
            onClick={() => openEditor(null)}
            className="h-9 px-4 rounded-md bg-moss text-white text-sm font-medium hover:bg-forest inline-flex items-center gap-1.5"
          >
            <Plus className="w-4 h-4" />
            New notice
          </button>
        }
      />

      {notices.length === 0 ? (
        <EmptyState
          icon={<Bell className="w-6 h-6" />}
          title="No notices yet"
          description="Create a notice to share updates with students or website visitors."
        />
      ) : (
        <div className="space-y-3">
          {notices.map((n) => (
            <Card key={n.id} className="flex flex-col sm:flex-row sm:items-start justify-between gap-4">
              <div className="space-y-1.5">
                <div className="flex flex-wrap items-center gap-2">
                  <h3 className="font-heading text-base font-semibold text-forest">{n.title}</h3>
                  <StatusBadge status={n.status} />
                  {n.pinned && (
                    <span className="text-xs text-moss font-medium inline-flex items-center gap-1">
                      <Pin className="w-3 h-3" /> Pinned
                    </span>
                  )}
                  {n.showOnWebsite && (
                    <span className="text-xs text-muted-foreground">· Website</span>
                  )}
                  <span className="text-xs text-muted-foreground">
                    · Audience: {n.audience === 'all' ? 'All students' : `${n.studentIds.length} selected`}
                  </span>
                </div>
                <p className="text-sm text-ink/85 whitespace-pre-line">{n.body}</p>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() => openEditor(n)}
                  className="h-8 px-3 rounded-md border border-border bg-white text-xs font-medium text-forest hover:bg-muted"
                >
                  Edit
                </button>
                <button
                  type="button"
                  onClick={() => handleDelete(n.id)}
                  className="h-8 px-3 rounded-md border border-red-200 bg-red-50 text-xs font-medium text-red-700 hover:bg-red-100"
                >
                  Delete
                </button>
              </div>
            </Card>
          ))}
        </div>
      )}

      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title={editing ? 'Edit Notice' : 'Create Notice'}
        maxWidth="max-w-xl"
      >
        <form onSubmit={handleSave} className="space-y-4">
          <Field label="Title" htmlFor="nt-title" required>
            <input
              id="nt-title"
              required
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              className={INPUT_CLS}
            />
          </Field>
          <Field label="Body" htmlFor="nt-body" required>
            <textarea
              id="nt-body"
              rows={4}
              required
              value={body}
              onChange={(e) => setBody(e.target.value)}
              className={TEXTAREA_CLS}
            />
          </Field>
          <div className="grid grid-cols-2 gap-4">
            <Field label="Status" htmlFor="nt-status">
              <select
                id="nt-status"
                value={status}
                onChange={(e) => setStatus(e.target.value as 'draft' | 'published')}
                className={INPUT_CLS}
              >
                <option value="published">Published</option>
                <option value="draft">Draft</option>
              </select>
            </Field>
            <Field label="Audience" htmlFor="nt-aud">
              <select
                id="nt-aud"
                value={audience}
                onChange={(e) => setAudience(e.target.value as 'all' | 'selected')}
                className={INPUT_CLS}
              >
                <option value="all">All Students</option>
                <option value="selected">Selected Students</option>
              </select>
            </Field>
          </div>
          {audience === 'selected' && (
            <div className="max-h-36 overflow-y-auto rounded-lg border border-border p-3 space-y-1.5">
              {students.map((s) => (
                <label key={s.id} className="flex items-center gap-2 text-xs text-forest">
                  <input
                    type="checkbox"
                    checked={studentIds.includes(s.id)}
                    onChange={(e) =>
                      setStudentIds((prev) =>
                        e.target.checked ? [...prev, s.id] : prev.filter((id) => id !== s.id)
                      )
                    }
                    className="accent-moss"
                  />
                  <span className="font-mono">{s.libraryId}</span> {s.fullName}
                </label>
              ))}
            </div>
          )}
          <div className="flex flex-wrap gap-5 text-sm text-forest">
            <label className="flex items-center gap-2 cursor-pointer">
              <input
                type="checkbox"
                checked={pinned}
                onChange={(e) => setPinned(e.target.checked)}
                className="accent-moss w-4 h-4"
              />
              Pin notice
            </label>
            <label className="flex items-center gap-2 cursor-pointer">
              <input
                type="checkbox"
                checked={showOnWebsite}
                onChange={(e) => setShowOnWebsite(e.target.checked)}
                className="accent-moss w-4 h-4"
              />
              Show on public website
            </label>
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
              Save Notice
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
