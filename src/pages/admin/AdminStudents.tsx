import React, { useCallback, useEffect, useState } from 'react';
import {
  ArrowLeft,
  CreditCard,
  Download,
  Edit3,
  Eye,
  Mail,
  MoreVertical,
  Search,
  Send,
  Trash2,
  UserPlus,
  Users,
} from 'lucide-react';
import { ApiError, apiRequest } from '../../lib/api';
import { hasPermission } from '../../lib/access';
import { useAuth } from '../../lib/auth';
import {
  formatDurationMinutes,
  formatLocalDateTime,
  formatRupees,
  toCsv,
} from '../../lib/library-utils';
import { triggerFileDownload } from '../../lib/export-zip';
import { useRealtimeEvent } from '../../lib/realtime';
import { Link, useRouter } from '../../lib/router';
import type {
  AccountStatus,
  AttendanceSession,
  MembershipApplication,
  MembershipPlan,
  Payment,
  Student,
} from '../../lib/types';
import {
  Card,
  ConfirmDialog,
  EmptyState,
  Field,
  INPUT_CLS,
  LibraryIdCard,
  Modal,
  PageHeader,
  StatusBadge,
  TEXTAREA_CLS,
  useToast,
} from '../../components/shared/Bits';

type StudentRow = Student & { dueAmount: number; totalPaid: number };

export function AdminStudentsPage({ mode = 'table' }: { mode?: 'table' | 'cards' }) {
  const { user } = useAuth();
  const { navigate } = useRouter();
  const toast = useToast();

  const [students, setStudents] = useState<StudentRow[]>([]);
  const [plans, setPlans] = useState<MembershipPlan[]>([]);
  const [loading, setLoading] = useState(true);

  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('all');

  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState<StudentRow | null>(null);
  const [openMenuId, setOpenMenuId] = useState<string | null>(null);
  const [emailModalStudent, setEmailModalStudent] = useState<StudentRow | null>(null);
  const [emailSubject, setEmailSubject] = useState('');
  const [emailBody, setEmailBody] = useState('');
  const [deleteTarget, setDeleteTarget] = useState<StudentRow | null>(null);
  const [busy, setBusy] = useState(false);

  const canManage = hasPermission(user, 'students.manage');

  const load = useCallback(async () => {
    try {
      const res = await apiRequest<{ students: StudentRow[]; plans: MembershipPlan[] }>(
        '/api/admin/students'
      );
      setStudents(res.students);
      setPlans(res.plans);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  useRealtimeEvent(['student:updated', 'payment:recorded', 'system:wiped'], () => {
    load();
  });

  const filtered = students.filter((s) => {
    if (statusFilter !== 'all' && s.accountStatus !== statusFilter) return false;
    if (search.trim()) {
      const q = search.trim().toLowerCase();
      return (
        s.fullName.toLowerCase().includes(q) ||
        s.email.toLowerCase().includes(q) ||
        s.libraryId.toLowerCase().includes(q) ||
        (s.mobile || '').toLowerCase().includes(q)
      );
    }
    return true;
  });

  const handleExportCsv = () => {
    const csv = toCsv(
      ['Library ID', 'Full Name', 'Email', 'Mobile', 'Plan', 'Expiry', 'Total Fee', 'Due', 'Status'],
      filtered.map((s) => [
        s.libraryId,
        s.fullName,
        s.email,
        s.mobile,
        s.planName || '',
        s.membershipExpiry || '',
        s.totalFee,
        s.dueAmount,
        s.accountStatus,
      ])
    );
    triggerFileDownload(
      new Blob([csv], { type: 'text/csv;charset=utf-8' }),
      `students-${new Date().toISOString().slice(0, 10)}.csv`
    );
    toast.push('Students exported to CSV.');
  };

  const handleSetStatus = async (student: StudentRow, status: AccountStatus) => {
    setOpenMenuId(null);
    try {
      await apiRequest(`/api/admin/students/${student.id}/status`, {
        method: 'POST',
        body: { status },
      });
      toast.push(`${student.libraryId} status updated to ${status}.`);
      load();
    } catch (err) {
      toast.push(err instanceof ApiError ? err.message : 'Status update failed.', 'error');
    }
  };

  const handleResendInvite = async (student: StudentRow) => {
    setOpenMenuId(null);
    try {
      const res = await apiRequest<{ message: string }>(
        `/api/admin/students/${student.id}/resend-invite`,
        { method: 'POST' }
      );
      toast.push(res.message);
    } catch (err) {
      toast.push(err instanceof ApiError ? err.message : 'Invite failed.', 'error');
    }
  };

  const handleSendEmail = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!emailModalStudent) return;
    setBusy(true);
    try {
      const res = await apiRequest<{ message: string }>(
        `/api/admin/students/${emailModalStudent.id}/send-email`,
        { method: 'POST', body: { subject: emailSubject, message: emailBody } }
      );
      toast.push(res.message);
      setEmailModalStudent(null);
    } catch (err) {
      toast.push(err instanceof ApiError ? err.message : 'Failed to send email.', 'error');
    } finally {
      setBusy(false);
    }
  };

  const handleDelete = async () => {
    if (!deleteTarget) return;
    setBusy(true);
    try {
      await apiRequest(`/api/admin/students/${deleteTarget.id}`, { method: 'DELETE' });
      toast.push(`Deleted ${deleteTarget.libraryId} and renumbered remaining students.`);
      setDeleteTarget(null);
      load();
    } catch (err) {
      toast.push(err instanceof ApiError ? err.message : 'Delete failed.', 'error');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title={mode === 'cards' ? 'Student Records' : 'Students'}
        subtitle={
          mode === 'cards'
            ? 'Open any student file to inspect their ID card, attendance sessions, and payment ledger.'
            : 'Manage library members, consecutive Library IDs, invitations, and membership statuses.'
        }
        actions={
          <>
            <button
              type="button"
              onClick={handleExportCsv}
              className="h-9 px-3.5 rounded-md border border-border bg-white text-sm font-medium text-forest hover:bg-muted inline-flex items-center gap-1.5"
            >
              <Download className="w-4 h-4" />
              CSV
            </button>
            {canManage && (
              <button
                type="button"
                onClick={() => {
                  setEditing(null);
                  setFormOpen(true);
                }}
                className="h-9 px-4 rounded-md bg-moss text-white text-sm font-medium hover:bg-forest inline-flex items-center gap-1.5"
              >
                <UserPlus className="w-4 h-4" />
                Add student
              </button>
            )}
          </>
        }
      />

      <Card>
        <div className="flex flex-col sm:flex-row gap-3">
          <div className="flex-1 relative">
            <Search className="w-4 h-4 text-muted-foreground absolute left-3 top-3" />
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search by name, email, mobile or Library ID..."
              aria-label="Search students"
              className={`${INPUT_CLS} pl-9`}
            />
          </div>
          <select
            aria-label="Filter students by status"
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className={`${INPUT_CLS} sm:w-48`}
          >
            <option value="all">All Statuses</option>
            <option value="active">Active</option>
            <option value="invited">Invited</option>
            <option value="suspended">Suspended</option>
            <option value="inactive">Inactive</option>
            <option value="archived">Archived</option>
          </select>
        </div>
      </Card>

      {loading ? (
        <div className="h-48 rounded-2xl border border-border bg-white animate-pulse" />
      ) : filtered.length === 0 ? (
        <EmptyState
          icon={<Users className="w-6 h-6" />}
          title="No students found"
          description="Add a student manually or approve an incoming online membership application."
        />
      ) : mode === 'cards' ? (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {filtered.map((stu) => (
            <Link
              key={stu.id}
              to={`/admin/records/${stu.id}`}
              className="rounded-2xl border border-border bg-white p-5 shadow-card hover:shadow-lift hover:border-moss transition-all flex flex-col justify-between"
            >
              <div>
                <div className="flex items-start justify-between gap-2">
                  <span className="font-mono text-xs font-semibold text-moss tabular-nums">
                    {stu.libraryId}
                  </span>
                  <StatusBadge status={stu.accountStatus} />
                </div>
                <h3 className="font-heading text-base font-semibold text-forest mt-2">
                  {stu.fullName}
                </h3>
                <p className="text-xs text-muted-foreground mt-0.5 truncate">{stu.email}</p>
              </div>
              <div className="mt-4 pt-3 border-t border-border flex items-center justify-between text-xs">
                <span className="text-muted-foreground">{stu.planName || 'No Plan'}</span>
                <span className="font-semibold text-forest tabular-nums">
                  Due: {formatRupees(stu.dueAmount)}
                </span>
              </div>
            </Link>
          ))}
        </div>
      ) : (
        <Card className="p-0 overflow-visible">
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-border bg-cream/70 text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
                  <th className="py-3 px-4">Library ID</th>
                  <th className="py-3 px-4">Student</th>
                  <th className="py-3 px-4">Plan &amp; Expiry</th>
                  <th className="py-3 px-4 text-right">Due Balance</th>
                  <th className="py-3 px-4">Status</th>
                  <th className="py-3 px-4 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border text-sm">
                {filtered.map((stu) => (
                  <tr key={stu.id} className="hover:bg-cream/50 transition-colors">
                    <td className="py-3 px-4 font-mono text-xs font-semibold text-forest tabular-nums whitespace-nowrap">
                      {stu.libraryId}
                    </td>
                    <td className="py-3 px-4">
                      <Link
                        to={`/admin/records/${stu.id}`}
                        className="font-medium text-forest hover:text-moss"
                      >
                        {stu.fullName}
                      </Link>
                      <p className="text-xs text-muted-foreground">
                        {stu.email} {stu.mobile ? `· ${stu.mobile}` : ''}
                      </p>
                    </td>
                    <td className="py-3 px-4 text-xs">
                      <p className="font-medium text-forest">{stu.planName || '—'}</p>
                      <p className="text-muted-foreground tabular-nums">
                        Exp: {stu.membershipExpiry || '—'}
                      </p>
                    </td>
                    <td className="py-3 px-4 text-right font-semibold tabular-nums whitespace-nowrap text-forest">
                      {formatRupees(stu.dueAmount)}
                    </td>
                    <td className="py-3 px-4 whitespace-nowrap">
                      <StatusBadge status={stu.accountStatus} />
                    </td>
                    <td className="py-3 px-4 text-right relative">
                      <button
                        type="button"
                        onClick={() => setOpenMenuId(openMenuId === stu.id ? null : stu.id)}
                        aria-label={`Actions for ${stu.fullName}`}
                        className="p-1.5 rounded-md hover:bg-muted text-forest"
                      >
                        <MoreVertical className="w-4 h-4" />
                      </button>

                      {openMenuId === stu.id && (
                        <div className="absolute right-4 top-11 z-30 w-52 rounded-xl border border-border bg-white shadow-lift py-1.5 text-left text-xs">
                          <button
                            type="button"
                            onClick={() => {
                              setOpenMenuId(null);
                              navigate(`/admin/records/${stu.id}`);
                            }}
                            className="w-full px-3.5 py-2 hover:bg-cream flex items-center gap-2 text-forest"
                          >
                            <Eye className="w-3.5 h-3.5" />
                            View Student File
                          </button>
                          {canManage && (
                            <>
                              <button
                                type="button"
                                onClick={() => {
                                  setOpenMenuId(null);
                                  setEditing(stu);
                                  setFormOpen(true);
                                }}
                                className="w-full px-3.5 py-2 hover:bg-cream flex items-center gap-2 text-forest"
                              >
                                <Edit3 className="w-3.5 h-3.5" />
                                Edit Student
                              </button>
                              <button
                                type="button"
                                onClick={() => {
                                  setOpenMenuId(null);
                                  setEmailModalStudent(stu);
                                  setEmailSubject(`Message from LibroFlow (${stu.libraryId})`);
                                  setEmailBody(`Hello ${stu.fullName},\n\n`);
                                }}
                                className="w-full px-3.5 py-2 hover:bg-cream flex items-center gap-2 text-forest"
                              >
                                <Mail className="w-3.5 h-3.5" />
                                Send Email
                              </button>
                              <button
                                type="button"
                                onClick={() => handleResendInvite(stu)}
                                className="w-full px-3.5 py-2 hover:bg-cream flex items-center gap-2 text-forest"
                              >
                                <Send className="w-3.5 h-3.5" />
                                Resend Invitation
                              </button>
                              <div className="my-1 border-t border-border" />
                              {(['active', 'suspended', 'inactive', 'archived'] as AccountStatus[]).map(
                                (st) => (
                                  <button
                                    key={st}
                                    type="button"
                                    onClick={() => handleSetStatus(stu, st)}
                                    className="w-full px-3.5 py-1.5 hover:bg-cream text-left text-muted-foreground hover:text-forest capitalize"
                                  >
                                    Set status: {st}
                                  </button>
                                )
                              )}
                              <div className="my-1 border-t border-border" />
                              <button
                                type="button"
                                onClick={() => {
                                  setOpenMenuId(null);
                                  setDeleteTarget(stu);
                                }}
                                className="w-full px-3.5 py-2 hover:bg-red-50 flex items-center gap-2 text-red-700 font-medium"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                                Delete Student
                              </button>
                            </>
                          )}
                        </div>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Card>
      )}

      {/* Add/Edit Student Dialog */}
      <StudentFormModal
        open={formOpen}
        student={editing}
        plans={plans}
        onClose={() => setFormOpen(false)}
        onSaved={() => {
          setFormOpen(false);
          load();
        }}
      />

      {/* Send Email Draft Dialog */}
      <Modal
        open={Boolean(emailModalStudent)}
        onClose={() => setEmailModalStudent(null)}
        title={`Send Email to ${emailModalStudent?.fullName || ''}`}
        subtitle={`Recipient: ${emailModalStudent?.email || ''}`}
      >
        <form onSubmit={handleSendEmail} className="space-y-4">
          <Field label="Subject" htmlFor="em-subj" required>
            <input
              id="em-subj"
              type="text"
              required
              value={emailSubject}
              onChange={(e) => setEmailSubject(e.target.value)}
              className={INPUT_CLS}
            />
          </Field>
          <Field label="Message" htmlFor="em-body" required>
            <textarea
              id="em-body"
              rows={5}
              required
              value={emailBody}
              onChange={(e) => setEmailBody(e.target.value)}
              className={TEXTAREA_CLS}
            />
          </Field>
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setEmailModalStudent(null)}
              className="h-9 px-4 rounded-md border border-border bg-white text-xs font-medium text-forest"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={busy}
              className="h-9 px-4 rounded-md bg-moss text-white text-xs font-semibold hover:bg-forest"
            >
              {busy ? 'Sending...' : 'Send Email'}
            </button>
          </div>
        </form>
      </Modal>

      {/* Delete Student Confirmation */}
      <ConfirmDialog
        open={Boolean(deleteTarget)}
        title={`Delete ${deleteTarget?.libraryId || ''}?`}
        description={`Deleting ${deleteTarget?.fullName || ''} will also remove their attendance sessions and payments, and consecutively renumber remaining Library IDs.`}
        confirmLabel="Delete Student"
        destructive
        loading={busy}
        onConfirm={handleDelete}
        onCancel={() => setDeleteTarget(null)}
      />
    </div>
  );
}

function StudentFormModal({
  open,
  student,
  plans,
  onClose,
  onSaved,
}: {
  open: boolean;
  student: StudentRow | null;
  plans: MembershipPlan[];
  onClose: () => void;
  onSaved: () => void;
}) {
  const toast = useToast();
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [mobile, setMobile] = useState('');
  const [address, setAddress] = useState('');
  const [institution, setInstitution] = useState('');
  const [course, setCourse] = useState('');
  const [planId, setPlanId] = useState('');
  const [discount, setDiscount] = useState('0');
  const [notes, setNotes] = useState('');
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!open) return;
    setError('');
    setFullName(student?.fullName || '');
    setEmail(student?.email || '');
    setMobile(student?.mobile || '');
    setAddress(student?.address || '');
    setInstitution(student?.institution || '');
    setCourse(student?.course || '');
    setPlanId(student?.planId || plans.find((p) => p.active)?.id || '');
    setDiscount(String(student?.discount ?? 0));
    setNotes(student?.notes || '');
  }, [open, student, plans]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setSaving(true);
    try {
      const payload = {
        fullName,
        email,
        mobile,
        address,
        institution,
        course,
        planId,
        discount: Number(discount) || 0,
        notes,
      };
      if (student) {
        await apiRequest(`/api/admin/students/${student.id}`, { method: 'PUT', body: payload });
        toast.push(`Updated ${student.libraryId}.`);
      } else {
        const res = await apiRequest<{ student: Student }>('/api/admin/students', {
          method: 'POST',
          body: payload,
        });
        toast.push(`Created student ${res.student.libraryId}.`);
      }
      onSaved();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Unable to save student.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={student ? `Edit ${student.libraryId}` : 'Add New Student'}
      subtitle="No invitation email is sent automatically upon creation."
      maxWidth="max-w-xl"
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <Field label="Full Name" htmlFor="stu-name" required>
            <input
              id="stu-name"
              type="text"
              required
              value={fullName}
              onChange={(e) => setFullName(e.target.value)}
              className={INPUT_CLS}
            />
          </Field>
          <Field label="Email" htmlFor="stu-email" required>
            <input
              id="stu-email"
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              className={INPUT_CLS}
            />
          </Field>
          <Field label="Mobile Number" htmlFor="stu-mobile">
            <input
              id="stu-mobile"
              type="tel"
              value={mobile}
              onChange={(e) => setMobile(e.target.value)}
              className={INPUT_CLS}
            />
          </Field>
          <Field label="Membership Plan" htmlFor="stu-plan">
            <select
              id="stu-plan"
              value={planId}
              onChange={(e) => setPlanId(e.target.value)}
              className={INPUT_CLS}
            >
              <option value="">No plan</option>
              {plans.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name} ({formatRupees(p.price)})
                </option>
              ))}
            </select>
          </Field>
          <Field label="Institution" htmlFor="stu-inst">
            <input
              id="stu-inst"
              type="text"
              value={institution}
              onChange={(e) => setInstitution(e.target.value)}
              className={INPUT_CLS}
            />
          </Field>
          <Field label="Course" htmlFor="stu-course">
            <input
              id="stu-course"
              type="text"
              value={course}
              onChange={(e) => setCourse(e.target.value)}
              className={INPUT_CLS}
            />
          </Field>
          <Field label="Discount (₹)" htmlFor="stu-discount">
            <input
              id="stu-discount"
              type="number"
              min={0}
              value={discount}
              onChange={(e) => setDiscount(e.target.value)}
              className={INPUT_CLS}
            />
          </Field>
          <Field label="Address" htmlFor="stu-address">
            <input
              id="stu-address"
              type="text"
              value={address}
              onChange={(e) => setAddress(e.target.value)}
              className={INPUT_CLS}
            />
          </Field>
        </div>

        <Field label="Notes" htmlFor="stu-notes">
          <textarea
            id="stu-notes"
            rows={2}
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            className={TEXTAREA_CLS}
          />
        </Field>

        {error && (
          <p role="alert" className="text-xs text-red-700 bg-red-50 border border-red-200 rounded-lg p-3">
            {error}
          </p>
        )}

        <div className="flex justify-end gap-2 pt-2">
          <button
            type="button"
            onClick={onClose}
            className="h-9 px-4 rounded-md border border-border bg-white text-xs font-medium text-forest"
          >
            Cancel
          </button>
          <button
            type="submit"
            disabled={saving}
            className="h-9 px-4 rounded-md bg-moss text-white text-xs font-semibold hover:bg-forest"
          >
            {saving ? 'Saving...' : student ? 'Save Changes' : 'Create Student'}
          </button>
        </div>
      </form>
    </Modal>
  );
}

// ============================================================================
// Student File Page (/admin/records/:studentId)
// ============================================================================

export function AdminStudentFile({ studentId }: { studentId: string }) {
  const { user, libraryName } = useAuth();
  const toast = useToast();

  const [student, setStudent] = useState<Student | null>(null);
  const [sessions, setSessions] = useState<AttendanceSession[]>([]);
  const [payments, setPayments] = useState<Payment[]>([]);
  const [balance, setBalance] = useState({
    rawBalance: 0,
    dueAmount: 0,
    totalPaid: 0,
    totalRefunded: 0,
  });
  const [application, setApplication] = useState<MembershipApplication | null>(null);
  const [tab, setTab] = useState<'attendance' | 'payments' | 'notes'>('attendance');
  const [payOpen, setPayOpen] = useState(false);
  const [payAmount, setPayAmount] = useState('');
  const [payMethod, setPayMethod] = useState('UPI');
  const [payNote, setPayNote] = useState('');
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    try {
      const res = await apiRequest<{
        student: Student;
        sessions: AttendanceSession[];
        payments: Payment[];
        balance: { rawBalance: number; dueAmount: number; totalPaid: number; totalRefunded: number };
        application: MembershipApplication | null;
      }>(`/api/admin/students/${studentId}`);
      setStudent(res.student);
      setSessions(res.sessions);
      setPayments(res.payments);
      setBalance(res.balance);
      setApplication(res.application);
    } finally {
      setLoading(false);
    }
  }, [studentId]);

  useEffect(() => {
    load();
  }, [load]);

  useRealtimeEvent(['student:updated', 'attendance:updated', 'payment:recorded'], () => {
    load();
  });

  const handleRecordPayment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!student) return;
    try {
      const res = await apiRequest<{ payment: Payment }>('/api/admin/payments', {
        method: 'POST',
        body: {
          studentId: student.id,
          amount: Number(payAmount),
          type: 'payment',
          method: payMethod,
          note: payNote,
        },
      });
      toast.push(`Recorded ${res.payment.receiptNo} (${formatRupees(res.payment.amount)}).`);
      setPayOpen(false);
      setPayAmount('');
      setPayNote('');
      load();
    } catch (err) {
      toast.push(err instanceof ApiError ? err.message : 'Payment failed.', 'error');
    }
  };

  if (loading) return <div className="h-64 rounded-2xl border border-border bg-white animate-pulse" />;
  if (!student) {
    return (
      <EmptyState
        icon={<Users className="w-6 h-6" />}
        title="Student not found"
        description="This student record does not exist."
      />
    );
  }

  return (
    <div className="space-y-6">
      <Link
        to="/admin/records"
        className="text-xs font-medium text-muted-foreground hover:text-forest inline-flex items-center gap-1"
      >
        <ArrowLeft className="w-3.5 h-3.5" />
        Back to Student Records
      </Link>

      <PageHeader
        title={`${student.fullName} · ${student.libraryId}`}
        subtitle={`${student.email}${student.mobile ? ` · ${student.mobile}` : ''}`}
        actions={
          <div className="flex items-center gap-2">
            <StatusBadge status={student.accountStatus} />
            {hasPermission(user, 'payments.manage') && (
              <button
                type="button"
                onClick={() => setPayOpen(true)}
                className="h-9 px-4 rounded-md bg-moss text-white text-xs font-medium hover:bg-forest inline-flex items-center gap-1.5"
              >
                <CreditCard className="w-3.5 h-3.5" />
                Record payment
              </button>
            )}
          </div>
        }
      />

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-7">
          <LibraryIdCard student={student} libraryName={libraryName} />
        </div>
        <Card className="lg:col-span-5 flex flex-col justify-between">
          <div>
            <p className="text-xs uppercase tracking-wider text-muted-foreground font-semibold">
              Fee Balance
            </p>
            <p className="font-heading text-3xl font-semibold text-forest tabular-nums mt-1">
              {formatRupees(balance.dueAmount)}
            </p>
            <p className="text-xs text-muted-foreground mt-1">
              Total Fee {formatRupees(student.totalFee)} − Discount {formatRupees(student.discount)}{' '}
              − Paid {formatRupees(balance.totalPaid)}
              {balance.totalRefunded > 0 ? ` + Refunded ${formatRupees(balance.totalRefunded)}` : ''}
            </p>
          </div>
          {application && (
            <div className="mt-4 pt-3 border-t border-border text-xs flex items-center justify-between">
              <span className="text-muted-foreground">
                Source Application: <strong className="font-mono text-forest">{application.applicationNumber}</strong>
              </span>
              <Link
                to={`/admin/applications/${application.id}`}
                className="text-moss font-medium hover:underline"
              >
                View Application
              </Link>
            </div>
          )}
        </Card>
      </div>

      {/* Tabs */}
      <div className="flex items-center gap-1 p-1 bg-beige/60 rounded-lg w-fit">
        {(['attendance', 'payments', 'notes'] as const).map((t) => (
          <button
            key={t}
            type="button"
            onClick={() => setTab(t)}
            className={`px-4 py-1.5 rounded-md text-xs font-medium capitalize transition-colors ${
              tab === t ? 'bg-white text-forest shadow-sm' : 'text-muted-foreground hover:text-forest'
            }`}
          >
            {t}
          </button>
        ))}
      </div>

      {tab === 'attendance' && (
        <Card className="p-0 overflow-hidden">
          {sessions.length === 0 ? (
            <div className="p-8 text-center text-sm text-muted-foreground">
              No attendance sessions recorded yet.
            </div>
          ) : (
            <table className="w-full text-left border-collapse text-sm">
              <thead>
                <tr className="border-b border-border bg-cream/70 text-[11px] uppercase tracking-wider text-muted-foreground">
                  <th className="py-3 px-4">Date</th>
                  <th className="py-3 px-4">Check In</th>
                  <th className="py-3 px-4">Check Out</th>
                  <th className="py-3 px-4">Duration</th>
                  <th className="py-3 px-4">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {sessions.map((s) => (
                  <tr key={s.id}>
                    <td className="py-2.5 px-4 tabular-nums">{s.dateKey}</td>
                    <td className="py-2.5 px-4 tabular-nums text-xs">
                      {formatLocalDateTime(s.checkIn)}
                    </td>
                    <td className="py-2.5 px-4 tabular-nums text-xs">
                      {s.checkOut ? formatLocalDateTime(s.checkOut) : '—'}
                    </td>
                    <td className="py-2.5 px-4 tabular-nums">
                      {s.durationMinutes ? formatDurationMinutes(s.durationMinutes) : '—'}
                    </td>
                    <td className="py-2.5 px-4">
                      <StatusBadge status={s.status} />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </Card>
      )}

      {tab === 'payments' && (
        <Card className="p-0 overflow-hidden">
          {payments.length === 0 ? (
            <div className="p-8 text-center text-sm text-muted-foreground">
              No payments or refunds recorded yet.
            </div>
          ) : (
            <table className="w-full text-left border-collapse text-sm">
              <thead>
                <tr className="border-b border-border bg-cream/70 text-[11px] uppercase tracking-wider text-muted-foreground">
                  <th className="py-3 px-4">Receipt</th>
                  <th className="py-3 px-4">Type</th>
                  <th className="py-3 px-4">Method</th>
                  <th className="py-3 px-4">Date</th>
                  <th className="py-3 px-4 text-right">Amount</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {payments.map((p) => (
                  <tr key={p.id}>
                    <td className="py-2.5 px-4 font-mono text-xs font-semibold text-forest">
                      {p.receiptNo}
                    </td>
                    <td className="py-2.5 px-4">
                      <StatusBadge status={p.type} />
                    </td>
                    <td className="py-2.5 px-4 text-xs">{p.method}</td>
                    <td className="py-2.5 px-4 text-xs tabular-nums">{p.paidOn}</td>
                    <td className="py-2.5 px-4 text-right font-semibold tabular-nums text-forest">
                      {formatRupees(p.amount)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </Card>
      )}

      {tab === 'notes' && (
        <Card>
          <p className="text-sm text-ink whitespace-pre-line">
            {student.notes || 'No notes recorded for this student.'}
          </p>
        </Card>
      )}

      <Modal open={payOpen} onClose={() => setPayOpen(false)} title="Record Payment">
        <form onSubmit={handleRecordPayment} className="space-y-4">
          <Field label="Amount (₹)" htmlFor="fp-amt" required>
            <input
              id="fp-amt"
              type="number"
              min={1}
              required
              value={payAmount}
              onChange={(e) => setPayAmount(e.target.value)}
              className={INPUT_CLS}
            />
          </Field>
          <Field label="Payment Method" htmlFor="fp-method">
            <select
              id="fp-method"
              value={payMethod}
              onChange={(e) => setPayMethod(e.target.value)}
              className={INPUT_CLS}
            >
              <option value="UPI">UPI</option>
              <option value="Cash">Cash</option>
              <option value="Card">Card</option>
              <option value="Bank Transfer">Bank Transfer</option>
            </select>
          </Field>
          <Field label="Note" htmlFor="fp-note">
            <input
              id="fp-note"
              type="text"
              value={payNote}
              onChange={(e) => setPayNote(e.target.value)}
              className={INPUT_CLS}
            />
          </Field>
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setPayOpen(false)}
              className="h-9 px-4 rounded-md border border-border bg-white text-xs font-medium text-forest"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="h-9 px-4 rounded-md bg-moss text-white text-xs font-semibold hover:bg-forest"
            >
              Save Payment
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
