import React, { useCallback, useEffect, useState } from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  CheckCircle2,
  ClipboardCheck,
  Clock,
  Download,
  ExternalLink,
  Eye,
  FileText,
  Mail,
  Search,
  Trash2,
  UserCheck,
  XCircle,
} from 'lucide-react';
import { ApiError, apiRequest } from '../../lib/api';
import { hasPermission } from '../../lib/access';
import { useAuth } from '../../lib/auth';
import { formatLocalDateTime, formatRupees, toCsv } from '../../lib/library-utils';
import { triggerFileDownload } from '../../lib/export-zip';
import { useRealtimeEvent } from '../../lib/realtime';
import { Link, useRouter } from '../../lib/router';
import type {
  ApplicationSummaryCounts,
  MembershipApplication,
  MembershipPlan,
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
  StatCard,
  StatusBadge,
  TEXTAREA_CLS,
  useToast,
} from '../../components/shared/Bits';

export function AdminApplicationsList() {
  const { user } = useAuth();
  const { navigate } = useRouter();
  const toast = useToast();

  const [summary, setSummary] = useState<ApplicationSummaryCounts>({
    total: 0,
    pending: 0,
    under_review: 0,
    approved: 0,
    rejected: 0,
    waitlisted: 0,
  });
  const [items, setItems] = useState<MembershipApplication[]>([]);
  const [plans, setPlans] = useState<MembershipPlan[]>([]);
  const [loading, setLoading] = useState(true);

  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('all');
  const [planFilter, setPlanFilter] = useState('all');
  const [dateFilter, setDateFilter] = useState('');
  const [sort, setSort] = useState('newest');

  const load = useCallback(async () => {
    try {
      const qs = new URLSearchParams();
      if (search.trim()) qs.set('search', search.trim());
      if (statusFilter !== 'all') qs.set('status', statusFilter);
      if (planFilter !== 'all') qs.set('planId', planFilter);
      if (dateFilter) qs.set('date', dateFilter);
      qs.set('sort', sort);
      const res = await apiRequest<{
        summary: ApplicationSummaryCounts;
        items: MembershipApplication[];
        plans: MembershipPlan[];
      }>(`/api/admin/applications?${qs.toString()}`);
      setSummary(res.summary);
      setItems(res.items);
      setPlans(res.plans);
    } catch (err) {
      toast.push(err instanceof ApiError ? err.message : 'Failed to load applications.', 'error');
    } finally {
      setLoading(false);
    }
  }, [search, statusFilter, planFilter, dateFilter, sort, toast]);

  useEffect(() => {
    load();
  }, [load]);

  useRealtimeEvent(['application:submitted', 'application:updated', 'system:wiped'], () => {
    load();
  });

  const handleExportCsv = () => {
    const csv = toCsv(
      [
        'Application ID',
        'Applicant Name',
        'Mobile',
        'Email',
        'Selected Plan',
        'Total Amount',
        'Application Date',
        'Status',
        'Linked Student ID',
      ],
      items.map((a) => [
        a.applicationNumber,
        a.fullName,
        a.mobile,
        a.email,
        a.planName,
        a.totalAmount,
        a.submittedAt,
        a.status,
        a.studentId || '',
      ])
    );
    triggerFileDownload(
      new Blob([csv], { type: 'text/csv;charset=utf-8' }),
      `membership-applications-${new Date().toISOString().slice(0, 10)}.csv`
    );
    toast.push('Applications exported to CSV.');
  };

  if (!hasPermission(user, 'applications.view')) {
    return (
      <EmptyState
        icon={<AlertTriangle className="w-6 h-6" />}
        title="Access Restricted"
        description="You do not have permission to view membership applications."
      />
    );
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title="Membership Applications"
        subtitle="Review online admissions, track approval statuses, and convert approved applicants into students."
        actions={
          <>
            <button
              type="button"
              onClick={handleExportCsv}
              className="h-9 px-4 rounded-md border border-border bg-white text-sm font-medium text-forest hover:bg-muted inline-flex items-center gap-1.5 whitespace-nowrap"
            >
              <Download className="w-4 h-4" />
              Export CSV
            </button>
            <Link
              to="/apply"
              className="h-9 px-4 rounded-md bg-moss text-white text-sm font-medium hover:bg-forest inline-flex items-center gap-1.5 whitespace-nowrap"
            >
              Public Application Form
              <ExternalLink className="w-3.5 h-3.5" />
            </Link>
          </>
        }
      />

      {/* 6 Summary Cards */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3.5">
        <StatCard label="Total" value={summary.total} icon={<ClipboardCheck className="w-4 h-4" />} />
        <StatCard
          label="Pending"
          value={summary.pending}
          highlight={summary.pending > 0}
          icon={<Clock className="w-4 h-4" />}
        />
        <StatCard label="Under Review" value={summary.under_review} icon={<Eye className="w-4 h-4" />} />
        <StatCard label="Approved" value={summary.approved} icon={<CheckCircle2 className="w-4 h-4" />} />
        <StatCard label="Rejected" value={summary.rejected} icon={<XCircle className="w-4 h-4" />} />
        <StatCard label="Waitlisted" value={summary.waitlisted} icon={<Clock className="w-4 h-4" />} />
      </div>

      {/* Filters & Search */}
      <Card>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-12 gap-3">
          <div className="lg:col-span-4 relative">
            <Search className="w-4 h-4 text-muted-foreground absolute left-3 top-3" />
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search name, mobile, email, APP ID..."
              aria-label="Search applications"
              className={`${INPUT_CLS} pl-9`}
            />
          </div>
          <div className="lg:col-span-2">
            <select
              aria-label="Filter by status"
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              className={INPUT_CLS}
            >
              <option value="all">All Statuses</option>
              <option value="pending">Pending</option>
              <option value="under_review">Under Review</option>
              <option value="approved">Approved</option>
              <option value="rejected">Rejected</option>
              <option value="waitlisted">Waitlisted</option>
            </select>
          </div>
          <div className="lg:col-span-2">
            <select
              aria-label="Filter by membership plan"
              value={planFilter}
              onChange={(e) => setPlanFilter(e.target.value)}
              className={INPUT_CLS}
            >
              <option value="all">All Plans</option>
              {plans.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name}
                </option>
              ))}
            </select>
          </div>
          <div className="lg:col-span-2">
            <input
              type="date"
              aria-label="Filter by submission date"
              value={dateFilter}
              onChange={(e) => setDateFilter(e.target.value)}
              className={INPUT_CLS}
            />
          </div>
          <div className="lg:col-span-2">
            <select
              aria-label="Sort applications"
              value={sort}
              onChange={(e) => setSort(e.target.value)}
              className={INPUT_CLS}
            >
              <option value="newest">Newest first</option>
              <option value="oldest">Oldest first</option>
            </select>
          </div>
        </div>
      </Card>

      {/* Applications Table / Mobile Cards */}
      {loading ? (
        <div className="h-48 rounded-2xl border border-border bg-white animate-pulse" />
      ) : items.length === 0 ? (
        <EmptyState
          icon={<ClipboardCheck className="w-6 h-6" />}
          title="No applications match your filters"
          description="Submitted online membership applications will appear here immediately in real time."
        />
      ) : (
        <Card className="p-0 overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-border bg-cream/70 text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
                  <th className="py-3 px-4">Application ID</th>
                  <th className="py-3 px-4">Applicant</th>
                  <th className="py-3 px-4">Contact</th>
                  <th className="py-3 px-4">Selected Plan</th>
                  <th className="py-3 px-4 text-right">Total</th>
                  <th className="py-3 px-4">Submitted</th>
                  <th className="py-3 px-4">Status</th>
                  <th className="py-3 px-4 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border text-sm">
                {items.map((app) => (
                  <tr
                    key={app.id}
                    className="hover:bg-cream/50 transition-colors"
                  >
                    <td className="py-3 px-4 font-mono text-xs font-semibold text-forest tabular-nums whitespace-nowrap">
                      {app.applicationNumber}
                    </td>
                    <td className="py-3 px-4">
                      <button
                        type="button"
                        onClick={() => navigate(`/admin/applications/${app.id}`)}
                        className="font-medium text-forest hover:text-moss text-left"
                      >
                        {app.fullName}
                      </button>
                    </td>
                    <td className="py-3 px-4 text-xs text-muted-foreground">
                      <p className="tabular-nums text-ink">{app.mobile}</p>
                      <p className="truncate max-w-[180px]">{app.email}</p>
                    </td>
                    <td className="py-3 px-4 text-xs text-forest font-medium">{app.planName}</td>
                    <td className="py-3 px-4 text-right font-semibold text-forest tabular-nums whitespace-nowrap">
                      {formatRupees(app.totalAmount)}
                    </td>
                    <td className="py-3 px-4 text-xs text-muted-foreground tabular-nums whitespace-nowrap">
                      {formatLocalDateTime(app.submittedAt)}
                    </td>
                    <td className="py-3 px-4 whitespace-nowrap">
                      <StatusBadge status={app.status} />
                    </td>
                    <td className="py-3 px-4 text-right whitespace-nowrap">
                      <button
                        type="button"
                        onClick={() => navigate(`/admin/applications/${app.id}`)}
                        className="h-8 px-3 rounded-md border border-border bg-white text-xs font-medium text-forest hover:bg-muted inline-flex items-center gap-1"
                      >
                        <Eye className="w-3.5 h-3.5" />
                        Review
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Card>
      )}
    </div>
  );
}

// ============================================================================
// Application Details Page (/admin/applications/:id)
// ============================================================================

export function AdminApplicationDetail({ applicationId }: { applicationId: string }) {
  const { user } = useAuth();
  const { navigate } = useRouter();
  const toast = useToast();

  const [application, setApplication] = useState<MembershipApplication | null>(null);
  const [linkedStudent, setLinkedStudent] = useState<Student | null>(null);
  const [duplicateCheck, setDuplicateCheck] = useState<{
    emailMatch: string | null;
    mobileMatch: string | null;
  }>({ emailMatch: null, mobileMatch: null });
  const [loading, setLoading] = useState(true);

  const [adminNotes, setAdminNotes] = useState('');
  const [savingNotes, setSavingNotes] = useState(false);

  const [approveModalOpen, setApproveModalOpen] = useState(false);
  const [admissionDate, setAdmissionDate] = useState('');
  const [rejectModalOpen, setRejectModalOpen] = useState(false);
  const [rejectionReason, setRejectionReason] = useState('');
  const [deleteConfirmOpen, setDeleteConfirmOpen] = useState(false);
  const [actionBusy, setActionBusy] = useState(false);
  const [previewDoc, setPreviewDoc] = useState<{ name: string; mimeType: string; dataUrl: string } | null>(null);

  const canManage = hasPermission(user, 'applications.manage');

  const load = useCallback(async () => {
    try {
      const res = await apiRequest<{
        application: MembershipApplication;
        linkedStudent: Student | null;
        duplicateCheck: { emailMatch: string | null; mobileMatch: string | null };
      }>(`/api/admin/applications/${applicationId}`);
      setApplication(res.application);
      setLinkedStudent(res.linkedStudent);
      setDuplicateCheck(res.duplicateCheck);
      setAdminNotes(res.application.adminNotes || '');
      setAdmissionDate(
        res.application.preferredAdmissionDate || new Date().toISOString().slice(0, 10)
      );
    } catch (err) {
      toast.push(err instanceof ApiError ? err.message : 'Unable to load application.', 'error');
    } finally {
      setLoading(false);
    }
  }, [applicationId, toast]);

  useEffect(() => {
    load();
  }, [load]);

  useRealtimeEvent(['application:updated'], (ev) => {
    if (ev.payload?.id === applicationId) load();
  });

  const handleSaveNotes = async () => {
    if (!application) return;
    setSavingNotes(true);
    try {
      await apiRequest(`/api/admin/applications/${application.id}`, {
        method: 'PATCH',
        body: { adminNotes },
      });
      toast.push('Internal admin notes saved.');
    } catch (err) {
      toast.push(err instanceof ApiError ? err.message : 'Failed to save notes.', 'error');
    } finally {
      setSavingNotes(false);
    }
  };

  const handleStatusChange = async (status: 'under_review' | 'waitlisted') => {
    if (!application) return;
    setActionBusy(true);
    try {
      await apiRequest(`/api/admin/applications/${application.id}`, {
        method: 'PATCH',
        body: { status, adminNotes },
      });
      toast.push(`Application marked ${status.replace('_', ' ')}.`);
      await load();
    } catch (err) {
      toast.push(err instanceof ApiError ? err.message : 'Status update failed.', 'error');
    } finally {
      setActionBusy(false);
    }
  };

  const handleApprove = async () => {
    if (!application) return;
    setActionBusy(true);
    try {
      const res = await apiRequest<{ application: MembershipApplication; student: Student }>(
        `/api/admin/applications/${application.id}/approve`,
        { method: 'POST', body: { admissionDate } }
      );
      setApproveModalOpen(false);
      toast.push(
        `Approved! Created Student ${res.student.libraryId} (${res.student.fullName}).`
      );
      await load();
    } catch (err) {
      toast.push(err instanceof ApiError ? err.message : 'Approval failed.', 'error');
    } finally {
      setActionBusy(false);
    }
  };

  const handleReject = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!application || !rejectionReason.trim()) return;
    setActionBusy(true);
    try {
      await apiRequest(`/api/admin/applications/${application.id}`, {
        method: 'PATCH',
        body: { status: 'rejected', rejectionReason: rejectionReason.trim(), adminNotes },
      });
      setRejectModalOpen(false);
      setRejectionReason('');
      toast.push('Application rejected.');
      await load();
    } catch (err) {
      toast.push(err instanceof ApiError ? err.message : 'Rejection failed.', 'error');
    } finally {
      setActionBusy(false);
    }
  };

  const handleDelete = async () => {
    if (!application) return;
    setActionBusy(true);
    try {
      await apiRequest(`/api/admin/applications/${application.id}`, { method: 'DELETE' });
      toast.push(`Deleted application ${application.applicationNumber}.`);
      navigate('/admin/applications');
    } catch (err) {
      toast.push(err instanceof ApiError ? err.message : 'Delete failed.', 'error');
    } finally {
      setActionBusy(false);
    }
  };

  const handleSendStudentInvitation = async () => {
    if (!linkedStudent) return;
    setActionBusy(true);
    try {
      const res = await apiRequest<{ message: string }>(
        `/api/admin/students/${linkedStudent.id}/resend-invite`,
        { method: 'POST' }
      );
      toast.push(res.message);
    } catch (err) {
      toast.push(err instanceof ApiError ? err.message : 'Failed to send invitation.', 'error');
    } finally {
      setActionBusy(false);
    }
  };

  if (loading) {
    return <div className="h-64 rounded-2xl border border-border bg-white animate-pulse" />;
  }

  if (!application) {
    return (
      <EmptyState
        icon={<AlertTriangle className="w-6 h-6" />}
        title="Application not found"
        description="This membership application may have been deleted."
        action={
          <Link
            to="/admin/applications"
            className="h-9 px-4 rounded-md bg-moss text-white text-sm font-medium inline-flex items-center"
          >
            Back to Applications
          </Link>
        }
      />
    );
  }

  const isApproved = application.status === 'approved';

  return (
    <div className="space-y-6">
      <div className="flex items-center gap-3">
        <Link
          to="/admin/applications"
          className="text-xs font-medium text-muted-foreground hover:text-forest inline-flex items-center gap-1"
        >
          <ArrowLeft className="w-3.5 h-3.5" />
          Back to Membership Applications
        </Link>
      </div>

      <PageHeader
        title={`${application.fullName} · ${application.applicationNumber}`}
        subtitle={`Submitted on ${formatLocalDateTime(application.submittedAt)}`}
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <StatusBadge status={application.status} />
            {canManage && !isApproved && (
              <>
                {application.status === 'pending' && (
                  <button
                    type="button"
                    disabled={actionBusy}
                    onClick={() => handleStatusChange('under_review')}
                    className="h-9 px-3.5 rounded-md border border-border bg-white text-xs font-medium text-forest hover:bg-muted whitespace-nowrap"
                  >
                    Mark Under Review
                  </button>
                )}
                <button
                  type="button"
                  disabled={actionBusy}
                  onClick={() => setApproveModalOpen(true)}
                  className="h-9 px-4 rounded-md bg-moss text-white text-xs font-semibold hover:bg-forest inline-flex items-center gap-1.5 whitespace-nowrap"
                >
                  <UserCheck className="w-4 h-4" />
                  Approve &amp; Create Student
                </button>
                <button
                  type="button"
                  disabled={actionBusy}
                  onClick={() => handleStatusChange('waitlisted')}
                  className="h-9 px-3.5 rounded-md border border-amber-300 bg-amber-50 text-xs font-medium text-amber-900 hover:bg-amber-100 whitespace-nowrap"
                >
                  Waitlist
                </button>
                <button
                  type="button"
                  disabled={actionBusy}
                  onClick={() => setRejectModalOpen(true)}
                  className="h-9 px-3.5 rounded-md border border-red-200 bg-red-50 text-xs font-medium text-red-800 hover:bg-red-100 whitespace-nowrap"
                >
                  Reject
                </button>
              </>
            )}
            {canManage && (
              <button
                type="button"
                disabled={actionBusy}
                onClick={() => setDeleteConfirmOpen(true)}
                aria-label="Delete application"
                className="h-9 px-3 rounded-md border border-border bg-white text-xs font-medium text-red-700 hover:bg-red-50 inline-flex items-center gap-1"
              >
                <Trash2 className="w-3.5 h-3.5" />
                Delete
              </button>
            )}
          </div>
        }
      />

      {/* Linked Student Banner after Approval (with separate Manual Invitation action!) */}
      {isApproved && linkedStudent && (
        <div className="rounded-2xl border border-emerald-200 bg-emerald-50/70 p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <p className="text-sm font-semibold text-emerald-950">
              Converted to Student {linkedStudent.libraryId} ({linkedStudent.fullName})
            </p>
            <p className="text-xs text-emerald-900/80 mt-0.5">
              Status: {linkedStudent.accountStatus} · Membership valid{' '}
              {linkedStudent.membershipStart} to {linkedStudent.membershipExpiry} · Approved by{' '}
              {application.reviewedBy}
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <button
              type="button"
              disabled={actionBusy}
              onClick={handleSendStudentInvitation}
              className="h-9 px-4 rounded-md bg-moss text-white text-xs font-medium hover:bg-forest inline-flex items-center gap-1.5"
            >
              <Mail className="w-3.5 h-3.5" />
              Send Student Invitation
            </button>
            <Link
              to={`/admin/records/${linkedStudent.id}`}
              className="h-9 px-4 rounded-md border border-emerald-300 bg-white text-xs font-medium text-forest hover:bg-muted inline-flex items-center gap-1.5"
            >
              Open Student File
              <ExternalLink className="w-3.5 h-3.5" />
            </Link>
          </div>
        </div>
      )}

      {/* Duplicate Warning Banner */}
      {!isApproved && (duplicateCheck.emailMatch || duplicateCheck.mobileMatch) && (
        <div className="rounded-2xl border border-amber-300 bg-amber-50 p-4 flex items-start gap-3 text-sm text-amber-950">
          <AlertTriangle className="w-5 h-5 text-amber-700 shrink-0 mt-0.5" />
          <div>
            <p className="font-semibold">Potential Duplicate Student Detected</p>
            <p className="text-xs text-amber-900/85 mt-0.5">
              {duplicateCheck.emailMatch &&
                `An existing student (${duplicateCheck.emailMatch}) already uses this email. `}
              {duplicateCheck.mobileMatch &&
                `An existing student (${duplicateCheck.mobileMatch}) already uses this mobile number.`}
            </p>
          </div>
        </div>
      )}

      {/* Rejection Reason Banner */}
      {application.status === 'rejected' && application.rejectionReason && (
        <div className="rounded-2xl border border-red-200 bg-red-50 p-4 text-sm text-red-900">
          <p className="font-semibold">Rejection Reason</p>
          <p className="text-xs mt-1">{application.rejectionReason}</p>
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Left 8 cols: Full Application Sections */}
        <div className="lg:col-span-8 space-y-5">
          <Card>
            <div className="flex items-start justify-between gap-4 pb-4 border-b border-border">
              <div>
                <h2 className="font-heading text-base font-semibold text-forest">
                  Personal &amp; Contact Details
                </h2>
              </div>
              {application.profilePhoto && (
                <img
                  src={application.profilePhoto}
                  alt={application.fullName}
                  className="w-16 h-16 rounded-xl object-cover border border-border shrink-0"
                />
              )}
            </div>
            <dl className="grid grid-cols-1 sm:grid-cols-2 gap-x-6 gap-y-3.5 mt-4 text-sm">
              <DetailRow label="Full Name" value={application.fullName} />
              <DetailRow label="Date of Birth" value={application.dob} />
              <DetailRow label="Gender" value={application.gender} />
              <DetailRow label="Blood Group" value={application.bloodGroup} />
              <DetailRow label="Mobile Number" value={application.mobile} mono />
              <DetailRow label="WhatsApp Number" value={application.whatsapp} mono />
              <DetailRow label="Email Address" value={application.email} />
              <DetailRow label="Father's Name" value={application.fatherName} />
              <DetailRow label="Mother's Name" value={application.motherName} />
            </dl>
          </Card>

          {(application.guardianName || application.guardianMobile) && (
            <Card>
              <h2 className="font-heading text-base font-semibold text-forest pb-3 border-b border-border">
                Parent / Guardian Information (Under 18)
              </h2>
              <dl className="grid grid-cols-1 sm:grid-cols-3 gap-4 mt-4 text-sm">
                <DetailRow label="Guardian Name" value={application.guardianName} />
                <DetailRow label="Guardian Contact" value={application.guardianMobile} mono />
                <DetailRow
                  label="Guardian Consent"
                  value={application.guardianConsent ? 'Confirmed' : 'Not confirmed'}
                />
              </dl>
            </Card>
          )}

          <Card>
            <h2 className="font-heading text-base font-semibold text-forest pb-3 border-b border-border">
              Address &amp; Emergency Contact
            </h2>
            <dl className="grid grid-cols-1 sm:grid-cols-2 gap-x-6 gap-y-3.5 mt-4 text-sm">
              <div className="sm:col-span-2">
                <DetailRow label="Residential Address" value={application.address} />
              </div>
              <DetailRow label="City" value={application.city} />
              <DetailRow label="State" value={application.state} />
              <DetailRow label="PIN Code" value={application.pincode} mono />
              <DetailRow label="Emergency Contact Name" value={application.emergencyContactName} />
              <DetailRow label="Emergency Contact Number" value={application.emergencyContact} mono />
            </dl>
          </Card>

          <Card>
            <h2 className="font-heading text-base font-semibold text-forest pb-3 border-b border-border">
              Educational &amp; Additional Details
            </h2>
            <dl className="grid grid-cols-1 sm:grid-cols-2 gap-x-6 gap-y-3.5 mt-4 text-sm">
              <DetailRow label="Institution" value={application.institution} />
              <DetailRow label="Course / Class" value={application.course} />
              <DetailRow label="Exam Preparation" value={application.examPrep} />
              <DetailRow label="Occupation" value={application.occupation} />
              <DetailRow
                label="Preferred Admission Date"
                value={application.preferredAdmissionDate}
                mono
              />
              <DetailRow label="Preferred Shift" value={application.preferredShift} />
              <div className="sm:col-span-2">
                <DetailRow label="Additional Message" value={application.additionalMessage} />
              </div>
            </dl>
          </Card>

          <Card>
            <h2 className="font-heading text-base font-semibold text-forest pb-3 border-b border-border">
              Supporting Documents &amp; Declaration
            </h2>
            <div className="mt-4 space-y-4">
              {application.documents && application.documents.length > 0 ? (
                <ul className="space-y-2">
                  {application.documents.map((doc, idx) => (
                    <li
                      key={`${doc.name}-${idx}`}
                      className="flex items-center justify-between gap-3 rounded-xl border border-border bg-cream/60 px-4 py-2.5 text-xs"
                    >
                      <span className="flex items-center gap-2 min-w-0">
                        <FileText className="w-4 h-4 text-moss shrink-0" />
                        <span className="font-medium text-forest truncate">{doc.name}</span>
                        <span className="text-muted-foreground tabular-nums">
                          ({Math.round(doc.size / 1024)} KB)
                        </span>
                      </span>
                      <div className="flex items-center gap-2 shrink-0">
                        {doc.dataUrl && (
                          <button
                            type="button"
                            onClick={() => setPreviewDoc(doc)}
                            className="text-moss hover:text-forest font-medium"
                          >
                            Preview
                          </button>
                        )}
                        {doc.dataUrl && (
                          <a
                            href={doc.dataUrl}
                            download={doc.name}
                            className="text-forest hover:underline font-medium"
                          >
                            Download
                          </a>
                        )}
                      </div>
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="text-xs text-muted-foreground">No supporting documents uploaded.</p>
              )}

              <div className="pt-3 border-t border-border text-xs text-forest flex items-center gap-2">
                <CheckCircle2 className="w-4 h-4 text-moss shrink-0" />
                <span>
                  Applicant accepted all accuracy, library rules, approval, and membership terms
                  declarations.
                </span>
              </div>
            </div>
          </Card>
        </div>

        {/* Right 4 cols: Fee Breakdown & Internal Admin Notes */}
        <div className="lg:col-span-4 space-y-5">
          <Card>
            <h2 className="font-heading text-base font-semibold text-forest">
              Selected Membership Plan
            </h2>
            <p className="text-sm font-medium text-moss mt-1">{application.planName}</p>
            <div className="mt-4 space-y-2 text-sm">
              <div className="flex justify-between">
                <span className="text-muted-foreground">Plan Price</span>
                <span className="font-medium text-forest tabular-nums">
                  {formatRupees(application.planPrice)}
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-muted-foreground">Admission Fee</span>
                <span className="font-medium text-forest tabular-nums">
                  {formatRupees(application.admissionFee)}
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-muted-foreground">Deposit</span>
                <span className="font-medium text-forest tabular-nums">
                  {formatRupees(application.deposit)}
                </span>
              </div>
              <div className="pt-3 border-t border-border flex justify-between font-semibold text-forest">
                <span>Total Amount</span>
                <span className="tabular-nums text-base">
                  {formatRupees(application.totalAmount)}
                </span>
              </div>
            </div>
          </Card>

          <Card>
            <h2 className="font-heading text-base font-semibold text-forest">
              Internal Admin Notes
            </h2>
            <p className="text-xs text-muted-foreground mt-0.5">
              Visible only to authorized staff — never exposed to applicants.
            </p>
            <textarea
              rows={4}
              value={adminNotes}
              onChange={(e) => setAdminNotes(e.target.value)}
              disabled={!canManage}
              placeholder="Verification notes, seat assignment preference, desk remarks..."
              className={`${TEXTAREA_CLS} mt-3`}
            />
            {canManage && (
              <button
                type="button"
                disabled={savingNotes}
                onClick={handleSaveNotes}
                className="mt-3 h-9 px-4 rounded-md bg-forest text-white text-xs font-medium hover:bg-moss transition-colors disabled:opacity-60"
              >
                {savingNotes ? 'Saving...' : 'Save Notes'}
              </button>
            )}
          </Card>
        </div>
      </div>

      {/* Approve & Create Student Confirmation Modal */}
      <Modal
        open={approveModalOpen}
        onClose={() => setApproveModalOpen(false)}
        title="Approve & Create Student"
        subtitle={`Convert ${application.applicationNumber} into an official LibroFlow student record.`}
      >
        <div className="space-y-4 text-sm text-ink">
          <p>
            Approving <strong>{application.fullName}</strong> will assign the next consecutive
            Library ID, set their status to <strong>invited</strong>, apply{' '}
            <strong>{application.planName}</strong>, and link this application to the new student.
          </p>
          <p className="text-xs text-muted-foreground">
            No invitation email is sent automatically — you can send the invitation manually after
            approval.
          </p>
          <Field label="Approved Admission / Membership Start Date" htmlFor="approve-date" required>
            <input
              id="approve-date"
              type="date"
              value={admissionDate}
              onChange={(e) => setAdmissionDate(e.target.value)}
              className={INPUT_CLS}
            />
          </Field>
          <div className="pt-2 flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setApproveModalOpen(false)}
              className="h-9 px-4 rounded-md border border-border bg-white text-xs font-medium text-forest hover:bg-muted"
            >
              Cancel
            </button>
            <button
              type="button"
              disabled={actionBusy}
              onClick={handleApprove}
              className="h-9 px-4 rounded-md bg-moss text-white text-xs font-semibold hover:bg-forest disabled:opacity-60"
            >
              {actionBusy ? 'Creating Student...' : 'Confirm Approval & Create Student'}
            </button>
          </div>
        </div>
      </Modal>

      {/* Reject Modal */}
      <Modal
        open={rejectModalOpen}
        onClose={() => setRejectModalOpen(false)}
        title="Reject Application"
        subtitle="Provide a clear reason for rejecting this application."
      >
        <form onSubmit={handleReject} className="space-y-4">
          <Field label="Rejection Reason" htmlFor="reject-reason" required>
            <textarea
              id="reject-reason"
              rows={3}
              required
              value={rejectionReason}
              onChange={(e) => setRejectionReason(e.target.value)}
              placeholder="e.g. Seat capacity full for selected shift / Incomplete ID verification"
              className={TEXTAREA_CLS}
            />
          </Field>
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setRejectModalOpen(false)}
              className="h-9 px-4 rounded-md border border-border bg-white text-xs font-medium text-forest"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={actionBusy || !rejectionReason.trim()}
              className="h-9 px-4 rounded-md bg-destructive text-white text-xs font-semibold hover:bg-red-700 disabled:opacity-60"
            >
              Confirm Rejection
            </button>
          </div>
        </form>
      </Modal>

      {/* Delete Confirm Dialog */}
      <ConfirmDialog
        open={deleteConfirmOpen}
        title="Delete Application?"
        description={`Are you sure you want to permanently delete ${application.applicationNumber} (${application.fullName})? This cannot be undone.`}
        confirmLabel="Delete Application"
        destructive
        loading={actionBusy}
        onConfirm={handleDelete}
        onCancel={() => setDeleteConfirmOpen(false)}
      />

      {/* Document Preview Modal */}
      <Modal
        open={Boolean(previewDoc)}
        onClose={() => setPreviewDoc(null)}
        title={previewDoc?.name || 'Document Preview'}
        maxWidth="max-w-2xl"
      >
        {previewDoc &&
          (previewDoc.mimeType.startsWith('image/') ? (
            <img
              src={previewDoc.dataUrl}
              alt={previewDoc.name}
              className="max-h-[70vh] mx-auto rounded-lg border border-border"
            />
          ) : (
            <iframe
              src={previewDoc.dataUrl}
              title={previewDoc.name}
              className="w-full h-[65vh] rounded-lg border border-border"
            />
          ))}
      </Modal>
    </div>
  );
}

function DetailRow({
  label,
  value,
  mono = false,
}: {
  label: string;
  value?: string | null;
  mono?: boolean;
}) {
  return (
    <div>
      <dt className="text-xs text-muted-foreground">{label}</dt>
      <dd className={`mt-0.5 text-forest font-medium ${mono ? 'font-mono tabular-nums' : ''}`}>
        {value && String(value).trim() ? value : '—'}
      </dd>
    </div>
  );
}
