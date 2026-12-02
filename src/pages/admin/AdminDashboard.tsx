import React, { useCallback, useEffect, useState } from 'react';
import {
  Activity,
  ArrowRight,
  ClipboardCheck,
  Clock,
  CreditCard,
  IndianRupee,
  QrCode,
  UserCheck,
  UserPlus,
  Users,
} from 'lucide-react';
import { apiRequest } from '../../lib/api';
import { formatLocalDateTime, formatLocalTime, formatRupees } from '../../lib/library-utils';
import { useRealtimeEvent } from '../../lib/realtime';
import { Link } from '../../lib/router';
import type { AttendanceSession, AuditEvent } from '../../lib/types';
import {
  Card,
  EmptyState,
  PageHeader,
  SimpleBarChart,
  StatCard,
  StatusBadge,
} from '../../components/shared/Bits';

interface DashboardData {
  timeZone: string;
  libraryName: string;
  onlineAdmins: number;
  studentsStats?: {
    totalStudents: number;
    activeStudents: number;
    admissionsThisMonth: number;
  };
  attendanceStats?: {
    insideNow: number;
    presentToday: number;
    absentToday: number;
    openSessions: AttendanceSession[];
    trend14d: { dateKey: string; visits: number }[];
  };
  paymentStats?: {
    monthRevenue: number;
    yearRevenue: number;
    pendingDues: number;
  };
  applicationStats?: {
    total: number;
    pending: number;
    under_review: number;
    approved: number;
    recent: Array<{
      id: string;
      applicationNumber: string;
      fullName: string;
      mobile: string;
      email: string;
      planName: string;
      totalAmount: number;
      status: string;
      submittedAt: string;
    }>;
  };
  recentAudit?: AuditEvent[];
}

export default function AdminDashboard() {
  const [data, setData] = useState<DashboardData | null>(null);
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    try {
      const res = await apiRequest<DashboardData>('/api/admin/dashboard');
      setData(res);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  useRealtimeEvent(
    [
      'application:submitted',
      'application:updated',
      'student:updated',
      'attendance:updated',
      'payment:recorded',
      'settings:updated',
      'system:wiped',
    ],
    () => {
      load();
    }
  );

  if (loading && !data) {
    return (
      <div className="space-y-4">
        <div className="h-12 w-64 rounded-xl bg-beige/60 animate-pulse" />
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {[1, 2, 3, 4].map((i) => (
            <div key={i} className="h-28 rounded-2xl bg-white border border-border animate-pulse" />
          ))}
        </div>
      </div>
    );
  }

  const tz = data?.timeZone || 'Asia/Kolkata';

  return (
    <div className="space-y-6">
      <PageHeader
        title="Library Dashboard"
        subtitle="Real-time overview of study hall occupancy, admissions, payments, and recent activity."
        actions={
          <>
            {data?.applicationStats && (
              <Link
                to="/admin/applications"
                className="h-9 px-4 rounded-md border border-border bg-white text-sm font-medium text-forest hover:bg-muted inline-flex items-center gap-2 whitespace-nowrap"
              >
                <ClipboardCheck className="w-4 h-4 text-moss" />
                Applications ({data.applicationStats.pending} pending)
              </Link>
            )}
            {data?.attendanceStats && (
              <Link
                to="/admin/attendance"
                className="h-9 px-4 rounded-md bg-moss text-white text-sm font-medium hover:bg-forest inline-flex items-center gap-2 whitespace-nowrap"
              >
                <QrCode className="w-4 h-4" />
                Attendance &amp; QR
              </Link>
            )}
          </>
        }
      />

      {/* Pending Applications Alert */}
      {data?.applicationStats && data.applicationStats.pending > 0 && (
        <div className="rounded-2xl border border-amber-300/80 bg-amber-50/80 px-5 py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-start gap-3">
            <ClipboardCheck className="w-5 h-5 text-amber-700 mt-0.5 shrink-0" />
            <div>
              <p className="text-sm font-semibold text-amber-950">
                {data.applicationStats.pending} pending membership{' '}
                {data.applicationStats.pending === 1 ? 'application' : 'applications'} awaiting
                review
              </p>
              <p className="text-xs text-amber-900/80 mt-0.5">
                Review applicant details and convert approved applicants into consecutive Library ID
                students.
              </p>
            </div>
          </div>
          <Link
            to="/admin/applications"
            className="h-9 px-4 rounded-md bg-forest text-white text-xs font-medium hover:bg-moss inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 self-start sm:self-auto"
          >
            Review Applications
            <ArrowRight className="w-3.5 h-3.5" />
          </Link>
        </div>
      )}

      {/* Primary KPI Grid */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {data?.studentsStats && (
          <StatCard
            label="Total Students"
            value={data.studentsStats.totalStudents}
            hint={`${data.studentsStats.admissionsThisMonth} admissions this month`}
            icon={<Users className="w-5 h-5" />}
          />
        )}
        {data?.attendanceStats && (
          <>
            <StatCard
              label="Inside Now"
              value={data.attendanceStats.insideNow}
              hint={`${data.attendanceStats.presentToday} present today · ${data.attendanceStats.absentToday} absent`}
              icon={<UserCheck className="w-5 h-5" />}
            />
          </>
        )}
        {data?.applicationStats && (
          <StatCard
            label="Pending Applications"
            value={data.applicationStats.pending}
            hint={`${data.applicationStats.total} total · ${data.applicationStats.approved} approved`}
            icon={<ClipboardCheck className="w-5 h-5" />}
            highlight={data.applicationStats.pending > 0}
          />
        )}
        {data?.paymentStats && (
          <StatCard
            label="Month Revenue"
            value={formatRupees(data.paymentStats.monthRevenue)}
            hint={`Year: ${formatRupees(data.paymentStats.yearRevenue)} · Dues: ${formatRupees(data.paymentStats.pendingDues)}`}
            icon={<IndianRupee className="w-5 h-5" />}
          />
        )}
      </div>

      {/* Charts & Live Occupancy */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {data?.attendanceStats && (
          <Card className="lg:col-span-7">
            <div className="flex items-center justify-between mb-2">
              <div>
                <h2 className="font-heading text-base font-semibold text-forest">
                  14-Day Visit Trend
                </h2>
                <p className="text-xs text-muted-foreground">
                  Unique students checking in each day ({tz})
                </p>
              </div>
              <Link
                to="/admin/reports"
                className="text-xs font-medium text-moss hover:text-forest inline-flex items-center gap-1"
              >
                Full reports
                <ArrowRight className="w-3.5 h-3.5" />
              </Link>
            </div>
            <SimpleBarChart
              data={data.attendanceStats.trend14d.map((d) => ({
                label: d.dateKey.slice(5),
                value: d.visits,
              }))}
            />
          </Card>
        )}

        {data?.attendanceStats && (
          <Card className="lg:col-span-5 flex flex-col">
            <div className="flex items-center justify-between mb-4">
              <div>
                <h2 className="font-heading text-base font-semibold text-forest">Who Is Inside</h2>
                <p className="text-xs text-muted-foreground">
                  Live open sessions right now
                </p>
              </div>
              <Link
                to="/admin/attendance"
                className="text-xs font-medium text-moss hover:text-forest"
              >
                Manage
              </Link>
            </div>
            {data.attendanceStats.openSessions.length === 0 ? (
              <div className="flex-1 flex items-center justify-center py-8 text-center text-xs text-muted-foreground">
                No students are currently checked in.
              </div>
            ) : (
              <ul className="divide-y divide-border">
                {data.attendanceStats.openSessions.slice(0, 6).map((s) => (
                  <li key={s.id} className="py-2.5 flex items-center justify-between gap-3 text-sm">
                    <div className="min-w-0">
                      <p className="font-medium text-forest truncate">{s.studentName}</p>
                      <p className="text-xs text-muted-foreground font-mono tabular-nums">
                        {s.libraryId}
                      </p>
                    </div>
                    <span className="text-xs text-muted-foreground tabular-nums shrink-0 inline-flex items-center gap-1">
                      <Clock className="w-3.5 h-3.5 text-moss" />
                      {formatLocalTime(s.checkIn, tz)}
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </Card>
        )}
      </div>

      {/* Recent Applications + Recent Audit Events */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {data?.applicationStats && (
          <Card className="lg:col-span-6">
            <div className="flex items-center justify-between mb-4">
              <div>
                <h2 className="font-heading text-base font-semibold text-forest">
                  Recent Membership Applications
                </h2>
                <p className="text-xs text-muted-foreground">
                  Latest online applications submitted via /apply
                </p>
              </div>
              <Link
                to="/admin/applications"
                className="text-xs font-medium text-moss hover:text-forest inline-flex items-center gap-1"
              >
                View all
                <ArrowRight className="w-3.5 h-3.5" />
              </Link>
            </div>

            {data.applicationStats.recent.length === 0 ? (
              <EmptyState
                icon={<ClipboardCheck className="w-5 h-5" />}
                title="No online applications yet"
                description="Applications submitted from the public website will appear here in real time."
              />
            ) : (
              <ul className="divide-y divide-border">
                {data.applicationStats.recent.map((app) => (
                  <li key={app.id} className="py-3 flex items-center justify-between gap-3">
                    <div className="min-w-0">
                      <div className="flex items-center gap-2">
                        <Link
                          to={`/admin/applications/${app.id}`}
                          className="font-medium text-sm text-forest hover:text-moss truncate"
                        >
                          {app.fullName}
                        </Link>
                        <span className="font-mono text-xs text-muted-foreground tabular-nums">
                          {app.applicationNumber}
                        </span>
                      </div>
                      <p className="text-xs text-muted-foreground mt-0.5 truncate">
                        {app.planName} · {formatRupees(app.totalAmount)} ·{' '}
                        {formatLocalDateTime(app.submittedAt, tz)}
                      </p>
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      <StatusBadge status={app.status} />
                      <Link
                        to={`/admin/applications/${app.id}`}
                        className="text-xs font-medium text-moss hover:text-forest"
                      >
                        Open
                      </Link>
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </Card>
        )}

        {data?.recentAudit && (
          <Card className="lg:col-span-6">
            <div className="flex items-center justify-between mb-4">
              <div>
                <h2 className="font-heading text-base font-semibold text-forest">
                  Recent Audit Events
                </h2>
                <p className="text-xs text-muted-foreground">
                  Every administrative and attendance state change
                </p>
              </div>
              <Link
                to="/admin/audit"
                className="text-xs font-medium text-moss hover:text-forest inline-flex items-center gap-1"
              >
                Full log
                <ArrowRight className="w-3.5 h-3.5" />
              </Link>
            </div>

            {data.recentAudit.length === 0 ? (
              <EmptyState
                icon={<Activity className="w-5 h-5" />}
                title="No audit events recorded"
                description="Administrative actions will be logged here automatically."
              />
            ) : (
              <ul className="divide-y divide-border">
                {data.recentAudit.map((evt) => (
                  <li key={evt.id} className="py-2.5 text-xs">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-mono font-semibold text-forest">{evt.action}</span>
                      <span className="text-muted-foreground tabular-nums">
                        {formatLocalDateTime(evt.created_date, tz)}
                      </span>
                    </div>
                    <p className="text-muted-foreground mt-0.5">
                      {evt.details || `${evt.entityType || ''} ${evt.entityId || ''}`} —{' '}
                      <span className="text-ink">{evt.actor}</span>
                    </p>
                  </li>
                ))}
              </ul>
            )}
          </Card>
        )}
      </div>

      {/* Quick Actions Strip */}
      <Card>
        <h2 className="font-heading text-sm font-semibold text-forest mb-3">Quick Links</h2>
        <div className="flex flex-wrap gap-2.5">
          {data?.studentsStats && (
            <Link
              to="/admin/students"
              className="h-9 px-3.5 rounded-lg border border-border bg-cream hover:bg-beige text-xs font-medium text-forest inline-flex items-center gap-1.5"
            >
              <UserPlus className="w-3.5 h-3.5 text-moss" />
              Manage Students
            </Link>
          )}
          {data?.paymentStats && (
            <Link
              to="/admin/payments"
              className="h-9 px-3.5 rounded-lg border border-border bg-cream hover:bg-beige text-xs font-medium text-forest inline-flex items-center gap-1.5"
            >
              <CreditCard className="w-3.5 h-3.5 text-moss" />
              Record Payment
            </Link>
          )}
          {data?.applicationStats && (
            <Link
              to="/admin/applications"
              className="h-9 px-3.5 rounded-lg border border-border bg-cream hover:bg-beige text-xs font-medium text-forest inline-flex items-center gap-1.5"
            >
              <ClipboardCheck className="w-3.5 h-3.5 text-moss" />
              Review Applications
            </Link>
          )}
          <Link
            to="/apply"
            className="h-9 px-3.5 rounded-lg border border-border bg-cream hover:bg-beige text-xs font-medium text-forest inline-flex items-center gap-1.5"
          >
            Open Public Application Form
            <ArrowRight className="w-3.5 h-3.5 text-moss" />
          </Link>
        </div>
      </Card>
    </div>
  );
}
