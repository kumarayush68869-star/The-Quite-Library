import React, { useCallback, useEffect, useState } from 'react';
import {
  AlertTriangle,
  Bell,
  Calendar,
  CheckCircle2,
  Clock,
  CreditCard,
  History,
  Home,
  LogOut,
  MapPin,
  QrCode,
  User,
} from 'lucide-react';
import { ApiError, apiRequest } from '../../lib/api';
import { useAuth } from '../../lib/auth';
import {
  formatDurationMinutes,
  formatLocalDateTime,
  formatLocalTime,
  formatRupees,
} from '../../lib/library-utils';
import { triggerFileDownload } from '../../lib/export-zip';
import { useRealtimeEvent } from '../../lib/realtime';
import { Link, useRouter } from '../../lib/router';
import type { AttendanceSession, Notice, Payment, Student } from '../../lib/types';
import {
  Card,
  EmptyState,
  Field,
  INPUT_CLS,
  LibraryIdCard,
  LibraryLogoMark,
  PageHeader,
  StatCard,
  StatusBadge,
  useToast,
} from '../../components/shared/Bits';

interface StudentPortalPayload {
  student: Student | null;
  sessions: AttendanceSession[];
  payments: Payment[];
  notices: Notice[];
  balance: { rawBalance: number; dueAmount: number; totalPaid: number; totalRefunded: number };
  todayMinutes: number;
  openSession: AttendanceSession | null;
  settings: {
    libraryName: string;
    timeZone: string;
    gpsEnabled: boolean;
    geofenceRadius: number;
    minAccuracy: number;
    latitude?: number | null;
    longitude?: number | null;
  };
}

export default function StudentPortal() {
  const { user, logout } = useAuth();
  const { pathname, navigate } = useRouter();
  const toast = useToast();

  const [data, setData] = useState<StudentPortalPayload | null>(null);
  const [loading, setLoading] = useState(true);

  // Attendance verification state
  const [coords, setCoords] = useState<{ lat: number; lng: number; accuracy: number } | null>(null);
  const [geoResult, setGeoResult] = useState<{ ok: boolean; message: string } | null>(null);
  const [verifyingGeo, setVerifyingGeo] = useState(false);
  const [qrInput, setQrInput] = useState('');
  const [marking, setMarking] = useState(false);
  const [scanResult, setScanResult] = useState<{
    action: 'entry' | 'exit';
    durationMinutes: number;
    todayTotalMinutes: number;
    overtimeMinutes: number;
    session: AttendanceSession;
  } | null>(null);
  const [scanError, setScanError] = useState('');

  const [selectedNoticeId, setSelectedNoticeId] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      const res = await apiRequest<StudentPortalPayload>('/api/student/my-data');
      setData(res);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  useRealtimeEvent(['attendance:updated', 'payment:recorded', 'notice:updated', 'student:updated'], () => {
    load();
  });

  const navItems = [
    { to: '/student', label: 'Home', icon: <Home className="w-4 h-4" /> },
    { to: '/student/attendance', label: 'Attendance', icon: <QrCode className="w-4 h-4" /> },
    { to: '/student/history', label: 'History', icon: <History className="w-4 h-4" /> },
    { to: '/student/payments', label: 'Fees', icon: <CreditCard className="w-4 h-4" /> },
    { to: '/student/notices', label: 'Notices', icon: <Bell className="w-4 h-4" /> },
    { to: '/student/profile', label: 'Profile', icon: <User className="w-4 h-4" /> },
  ];

  const isActive = (to: string) =>
    to === '/student' ? pathname === '/student' || pathname === '/student/' : pathname === to;

  const verifyLocation = async (override?: { lat: number; lng: number; accuracy: number }) => {
    setVerifyingGeo(true);
    setGeoResult(null);
    setScanError('');
    try {
      if (override) {
        setCoords(override);
        const res = await apiRequest<{ ok: boolean; message: string }>(
          '/api/student/verify-location',
          { method: 'POST', body: override }
        );
        setGeoResult(res);
        return;
      }

      if (!data?.settings.gpsEnabled) {
        const res = await apiRequest<{ ok: boolean; message: string }>(
          '/api/student/verify-location',
          { method: 'POST', body: {} }
        );
        setGeoResult(res);
        return;
      }

      if (!navigator.geolocation) {
        setGeoResult({ ok: false, message: 'Geolocation is not supported by this browser.' });
        return;
      }

      await new Promise<void>((resolve) => {
        navigator.geolocation.getCurrentPosition(
          async (pos) => {
            const payload = {
              lat: pos.coords.latitude,
              lng: pos.coords.longitude,
              accuracy: pos.coords.accuracy || 15,
            };
            setCoords(payload);
            const res = await apiRequest<{ ok: boolean; message: string }>(
              '/api/student/verify-location',
              { method: 'POST', body: payload }
            );
            setGeoResult(res);
            resolve();
          },
          () => {
            setGeoResult({
              ok: false,
              message: 'Location permission denied or unavailable. Enable GPS or enter coordinates.',
            });
            resolve();
          },
          { enableHighAccuracy: true, timeout: 8000 }
        );
      });
    } finally {
      setVerifyingGeo(false);
    }
  };

  const handleMarkAttendance = async (e: React.FormEvent) => {
    e.preventDefault();
    setScanError('');
    setScanResult(null);
    setMarking(true);
    try {
      const res = await apiRequest<typeof scanResult>('/api/student/mark-attendance', {
        method: 'POST',
        body: {
          lat: coords?.lat ?? null,
          lng: coords?.lng ?? null,
          accuracy: coords?.accuracy ?? null,
          token: qrInput.trim(),
        },
      });
      setScanResult(res);
      setQrInput('');
      toast.push(res?.action === 'entry' ? 'Checked in successfully!' : 'Checked out successfully!');
      load();
    } catch (err) {
      setScanError(err instanceof ApiError ? err.message : 'Unable to mark attendance.');
    } finally {
      setMarking(false);
    }
  };

  const handleOpenNotice = async (notice: Notice) => {
    setSelectedNoticeId(selectedNoticeId === notice.id ? null : notice.id);
    if (data?.student && !notice.readBy.includes(data.student.id)) {
      await apiRequest(`/api/student/notices/${notice.id}/read`, { method: 'POST' });
      load();
    }
  };

  const downloadReceipt = (p: Payment) => {
    const content = [
      `${data?.settings.libraryName || 'LibroFlow'} — Payment Receipt`,
      `Receipt No: ${p.receiptNo}`,
      `Date: ${p.paidOn}`,
      `Student: ${p.studentName} (${p.libraryId})`,
      `Type: ${p.type.toUpperCase()}`,
      `Method: ${p.method}`,
      `Amount: INR ${p.amount}`,
      p.reference ? `Reference: ${p.reference}` : '',
      p.note ? `Note: ${p.note}` : '',
    ]
      .filter(Boolean)
      .join('\n');
    triggerFileDownload(
      new Blob([content], { type: 'text/plain;charset=utf-8' }),
      `${p.receiptNo}.txt`
    );
  };

  const libraryName = data?.settings.libraryName || 'LibroFlow Study Library';
  const student = data?.student || null;
  const tz = data?.settings.timeZone || 'Asia/Kolkata';

  const daysRemaining = (() => {
    if (!student?.membershipExpiry) return 0;
    const diff = new Date(`${student.membershipExpiry}T23:59:59Z`).getTime() - Date.now();
    return Math.max(0, Math.ceil(diff / 86400000));
  })();

  return (
    <div className="min-h-screen bg-cream flex flex-col pb-16 lg:pb-0">
      {/* Top Bar */}
      <header className="sticky top-0 z-30 h-16 bg-white/95 backdrop-blur border-b border-border px-4 sm:px-6 flex items-center justify-between">
        <Link to="/student" className="flex items-center gap-2.5">
          <LibraryLogoMark name={libraryName} size="sm" />
          <span className="font-heading text-sm sm:text-base font-semibold text-forest truncate">
            {libraryName}
          </span>
        </Link>

        <div className="flex items-center gap-3">
          {user?.isStaff && (
            <Link
              to="/admin"
              className="text-xs font-medium text-moss hover:text-forest hidden sm:inline"
            >
              Admin Panel
            </Link>
          )}
          <span className="text-xs font-medium text-forest hidden sm:inline">
            {student?.fullName || user?.full_name}
          </span>
          <button
            type="button"
            onClick={async () => {
              await logout();
              navigate('/login');
            }}
            className="h-8 px-3 rounded-md border border-border bg-white text-xs font-medium text-forest hover:bg-muted inline-flex items-center gap-1.5"
          >
            <LogOut className="w-3.5 h-3.5" />
            Sign out
          </button>
        </div>
      </header>

      <div className="flex-1 flex max-w-6xl w-full mx-auto">
        {/* Desktop Sidebar */}
        <aside className="hidden lg:block w-56 shrink-0 border-r border-border py-6 px-3">
          <nav aria-label="Student navigation" className="space-y-1">
            {navItems.map((item) => (
              <Link
                key={item.to}
                to={item.to}
                className={`flex items-center gap-2.5 rounded-lg px-3 py-2 text-sm font-medium transition-colors ${
                  isActive(item.to)
                    ? 'bg-moss text-white'
                    : 'text-forest/80 hover:bg-beige/70 hover:text-forest'
                }`}
              >
                {item.icon}
                <span>{item.label}</span>
              </Link>
            ))}
          </nav>
        </aside>

        <main className="flex-1 p-4 sm:p-8 min-w-0">
          {loading ? (
            <div className="h-64 rounded-2xl bg-white border border-border animate-pulse" />
          ) : !student ? (
            <EmptyState
              icon={<AlertTriangle className="w-6 h-6" />}
              title="No Student Record Linked"
              description="Your login email does not match an active or invited student record yet. Submit an online membership application or ask the desk to link your email."
              action={
                <Link
                  to="/apply"
                  className="h-9 px-4 rounded-md bg-moss text-white text-sm font-medium inline-flex items-center"
                >
                  Apply for Membership
                </Link>
              }
            />
          ) : (
            <>
              {/* HOME */}
              {(pathname === '/student' || pathname === '/student/') && (
                <div className="space-y-6">
                  <PageHeader
                    title={`Hello, ${student.fullName.split(' ')[0]}`}
                    subtitle={`Library ID ${student.libraryId} · ${student.planName || 'Member'}`}
                    actions={
                      <Link
                        to="/student/attendance"
                        className="h-9 px-4 rounded-md bg-moss text-white text-sm font-medium hover:bg-forest inline-flex items-center gap-1.5"
                      >
                        <QrCode className="w-4 h-4" />
                        {data?.openSession ? 'Check Out' : 'Mark Attendance'}
                      </Link>
                    }
                  />

                  <LibraryIdCard student={student} libraryName={libraryName} />

                  <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
                    <StatCard
                      label="Today's Study"
                      value={formatDurationMinutes(data?.todayMinutes || 0)}
                      hint={`Daily limit: ${student.dailyHours}h`}
                      icon={<Clock className="w-4 h-4" />}
                    />
                    <StatCard
                      label="Sessions Logged"
                      value={data?.sessions.length || 0}
                      icon={<History className="w-4 h-4" />}
                    />
                    <StatCard
                      label="Outstanding Dues"
                      value={formatRupees(data?.balance.dueAmount || 0)}
                      icon={<CreditCard className="w-4 h-4" />}
                    />
                    <StatCard
                      label="Days Left"
                      value={daysRemaining}
                      hint={student.membershipExpiry || '—'}
                      icon={<Calendar className="w-4 h-4" />}
                    />
                  </div>

                  {data?.notices && data.notices.length > 0 && (
                    <Card>
                      <div className="flex items-center justify-between mb-2">
                        <p className="text-xs font-semibold uppercase tracking-wider text-moss">
                          Latest Notice
                        </p>
                        <Link to="/student/notices" className="text-xs font-medium text-moss">
                          All notices
                        </Link>
                      </div>
                      <h3 className="font-heading text-base font-semibold text-forest">
                        {data.notices[0].title}
                      </h3>
                      <p className="text-sm text-ink/85 mt-1">{data.notices[0].body}</p>
                    </Card>
                  )}
                </div>
              )}

              {/* ATTENDANCE */}
              {pathname === '/student/attendance' && (
                <div className="space-y-6 max-w-2xl">
                  <PageHeader
                    title="Mark Attendance"
                    subtitle="Verify your location at the library entrance, then enter or scan the daily QR token."
                  />

                  <Card className="space-y-4">
                    <div className="flex items-center justify-between">
                      <div>
                        <h2 className="font-heading text-base font-semibold text-forest">
                          Step 1 — Verify Location
                        </h2>
                        <p className="text-xs text-muted-foreground mt-0.5">
                          {data?.settings.gpsEnabled
                            ? `Must be within ${data.settings.geofenceRadius}m of the library entrance.`
                            : 'GPS verification is currently disabled by the library.'}
                        </p>
                      </div>
                    </div>

                    <div className="flex flex-wrap gap-2">
                      <button
                        type="button"
                        disabled={verifyingGeo}
                        onClick={() => verifyLocation()}
                        className="h-9 px-4 rounded-md bg-forest text-white text-xs font-semibold hover:bg-moss inline-flex items-center gap-1.5"
                      >
                        <MapPin className="w-3.5 h-3.5" />
                        {verifyingGeo ? 'Checking GPS...' : 'Verify my location'}
                      </button>
                      {data?.settings.latitude != null && data?.settings.longitude != null && (
                        <button
                          type="button"
                          onClick={() =>
                            verifyLocation({
                              lat: Number(data.settings.latitude),
                              lng: Number(data.settings.longitude),
                              accuracy: 12,
                            })
                          }
                          className="h-9 px-3.5 rounded-md border border-border bg-cream text-xs font-medium text-forest hover:bg-beige"
                        >
                          Use Desk Terminal Coordinates
                        </button>
                      )}
                    </div>

                    {geoResult && (
                      <div
                        className={`rounded-xl border px-4 py-3 text-xs font-medium ${
                          geoResult.ok
                            ? 'border-emerald-200 bg-emerald-50 text-emerald-900'
                            : 'border-red-200 bg-red-50 text-red-800'
                        }`}
                      >
                        {geoResult.message}
                      </div>
                    )}
                  </Card>

                  <Card>
                    <h2 className="font-heading text-base font-semibold text-forest mb-1">
                      Step 2 — Scan or Enter Entrance QR Token
                    </h2>
                    <p className="text-xs text-muted-foreground mb-4">
                      {data?.openSession
                        ? 'You are currently checked in. Scanning now will close your session.'
                        : 'Scan the entrance QR code to start your study session.'}
                    </p>

                    <form onSubmit={handleMarkAttendance} className="space-y-4">
                      <Field label="Entrance QR Token" htmlFor="stu-qr-token" required>
                        <input
                          id="stu-qr-token"
                          type="text"
                          required
                          value={qrInput}
                          onChange={(e) => setQrInput(e.target.value)}
                          placeholder="Paste or scan daily QR token..."
                          className={`${INPUT_CLS} font-mono`}
                        />
                      </Field>

                      {scanError && (
                        <p role="alert" className="text-xs text-red-700 bg-red-50 border border-red-200 rounded-lg p-3">
                          {scanError}
                        </p>
                      )}

                      <button
                        type="submit"
                        disabled={marking}
                        className="h-10 px-5 rounded-lg bg-moss text-white text-sm font-semibold hover:bg-forest inline-flex items-center gap-2"
                      >
                        <QrCode className="w-4 h-4" />
                        {marking
                          ? 'Recording...'
                          : data?.openSession
                            ? 'Confirm Exit Check-Out'
                            : 'Confirm Entry Check-In'}
                      </button>
                    </form>

                    {scanResult && (
                      <div className="mt-5 rounded-xl border border-emerald-200 bg-emerald-50/70 p-4 space-y-1 text-sm text-emerald-950">
                        <p className="font-semibold flex items-center gap-1.5">
                          <CheckCircle2 className="w-4 h-4 text-emerald-700" />
                          {scanResult.action === 'entry'
                            ? 'Entry Recorded'
                            : `Exit Recorded (${formatDurationMinutes(scanResult.durationMinutes)})`}
                        </p>
                        {scanResult.action === 'exit' && (
                          <p className="text-xs">
                            Total study today: {formatDurationMinutes(scanResult.todayTotalMinutes)}
                            {scanResult.overtimeMinutes > 0 && (
                              <span className="text-amber-800 font-semibold ml-2">
                                · Overtime: {formatDurationMinutes(scanResult.overtimeMinutes)}
                              </span>
                            )}
                          </p>
                        )}
                      </div>
                    )}
                  </Card>
                </div>
              )}

              {/* HISTORY */}
              {pathname === '/student/history' && (
                <div className="space-y-6">
                  <PageHeader title="Attendance History" subtitle="Your recorded study sessions." />
                  {data?.sessions.length === 0 ? (
                    <EmptyState
                      icon={<History className="w-6 h-6" />}
                      title="No sessions yet"
                      description="Your check-in and check-out history will appear here."
                    />
                  ) : (
                    <Card className="p-0 overflow-hidden">
                      <table className="w-full text-left border-collapse text-sm">
                        <thead>
                          <tr className="border-b border-border bg-cream/70 text-[11px] uppercase tracking-wider text-muted-foreground">
                            <th className="py-3 px-4">Date</th>
                            <th className="py-3 px-4">In</th>
                            <th className="py-3 px-4">Out</th>
                            <th className="py-3 px-4">Duration</th>
                            <th className="py-3 px-4">Status</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-border">
                          {data?.sessions.map((s) => (
                            <tr key={s.id}>
                              <td className="py-3 px-4 tabular-nums text-xs">{s.dateKey}</td>
                              <td className="py-3 px-4 tabular-nums text-xs">
                                {formatLocalTime(s.checkIn, tz)}
                              </td>
                              <td className="py-3 px-4 tabular-nums text-xs">
                                {s.checkOut ? formatLocalTime(s.checkOut, tz) : '—'}
                              </td>
                              <td className="py-3 px-4 tabular-nums text-xs font-medium text-forest">
                                {s.durationMinutes ? formatDurationMinutes(s.durationMinutes) : '—'}
                              </td>
                              <td className="py-3 px-4">
                                <StatusBadge status={s.status} />
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </Card>
                  )}
                </div>
              )}

              {/* FEES / PAYMENTS */}
              {pathname === '/student/payments' && (
                <div className="space-y-6">
                  <PageHeader title="Fees & Receipts" subtitle="Membership fee summary and downloadable receipts." />
                  <Card>
                    <p className="text-xs uppercase tracking-wider text-muted-foreground font-semibold">
                      Outstanding Balance
                    </p>
                    <p className="font-heading text-3xl font-semibold text-forest tabular-nums mt-1">
                      {formatRupees(data?.balance.dueAmount || 0)}
                    </p>
                    <p className="text-xs text-muted-foreground mt-1">
                      Total Fee: {formatRupees(student.totalFee)} · Paid:{' '}
                      {formatRupees(data?.balance.totalPaid || 0)}
                    </p>
                  </Card>

                  {data?.payments.length === 0 ? (
                    <EmptyState
                      icon={<CreditCard className="w-6 h-6" />}
                      title="No payment receipts yet"
                      description="Receipts will appear here once recorded at the library desk."
                    />
                  ) : (
                    <Card className="p-0 overflow-hidden">
                      <table className="w-full text-left border-collapse text-sm">
                        <thead>
                          <tr className="border-b border-border bg-cream/70 text-[11px] uppercase tracking-wider text-muted-foreground">
                            <th className="py-3 px-4">Receipt</th>
                            <th className="py-3 px-4">Date</th>
                            <th className="py-3 px-4">Method</th>
                            <th className="py-3 px-4 text-right">Amount</th>
                            <th className="py-3 px-4 text-right">Receipt</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-border">
                          {data?.payments.map((p) => (
                            <tr key={p.id}>
                              <td className="py-3 px-4 font-mono text-xs font-semibold text-forest">
                                {p.receiptNo}
                              </td>
                              <td className="py-3 px-4 text-xs tabular-nums">{p.paidOn}</td>
                              <td className="py-3 px-4 text-xs">{p.method}</td>
                              <td className="py-3 px-4 text-right font-semibold tabular-nums text-forest">
                                {formatRupees(p.amount)}
                              </td>
                              <td className="py-3 px-4 text-right">
                                <button
                                  type="button"
                                  onClick={() => downloadReceipt(p)}
                                  className="text-xs font-medium text-moss hover:text-forest"
                                >
                                  Download
                                </button>
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </Card>
                  )}
                </div>
              )}

              {/* NOTICES */}
              {pathname === '/student/notices' && (
                <div className="space-y-6">
                  <PageHeader title="Notices" subtitle="Announcements addressed to you. Click to open and mark as read." />
                  {data?.notices.length === 0 ? (
                    <EmptyState
                      icon={<Bell className="w-6 h-6" />}
                      title="No active notices"
                      description="Announcements from library administration will appear here."
                    />
                  ) : (
                    <div className="space-y-3">
                      {data?.notices.map((n) => {
                        const unread = !n.readBy.includes(student.id);
                        const open = selectedNoticeId === n.id;
                        return (
                          <div
                            key={n.id}
                            className="rounded-2xl border border-border bg-white shadow-card overflow-hidden"
                          >
                            <button
                              type="button"
                              onClick={() => handleOpenNotice(n)}
                              className="w-full px-5 py-4 text-left flex items-center justify-between gap-3 hover:bg-cream/50"
                            >
                              <div className="min-w-0">
                                <p className="font-heading text-sm font-semibold text-forest flex items-center gap-2">
                                  <span>{n.title}</span>
                                  {unread && (
                                    <span className="text-[11px] font-semibold text-moss">
                                      · Unread
                                    </span>
                                  )}
                                </p>
                                <p className="text-xs text-muted-foreground mt-0.5 tabular-nums">
                                  {formatLocalDateTime(n.created_date, tz)}
                                </p>
                              </div>
                              <span className="text-xs text-moss shrink-0">
                                {open ? 'Hide' : 'Read'}
                              </span>
                            </button>
                            {open && (
                              <div className="px-5 pb-4 pt-3 border-t border-border text-sm text-ink/90 whitespace-pre-line">
                                {n.body}
                              </div>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              )}

              {/* PROFILE */}
              {pathname === '/student/profile' && (
                <div className="space-y-6 max-w-2xl">
                  <PageHeader title="Student Profile" subtitle="Read-only membership details and Library ID card." />
                  <LibraryIdCard student={student} libraryName={libraryName} />
                  <Card>
                    <dl className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-sm">
                      <div>
                        <dt className="text-xs text-muted-foreground">Full Name</dt>
                        <dd className="font-medium text-forest mt-0.5">{student.fullName}</dd>
                      </div>
                      <div>
                        <dt className="text-xs text-muted-foreground">Email</dt>
                        <dd className="font-medium text-forest mt-0.5">{student.email}</dd>
                      </div>
                      <div>
                        <dt className="text-xs text-muted-foreground">Mobile</dt>
                        <dd className="font-medium text-forest mt-0.5 tabular-nums">
                          {student.mobile || '—'}
                        </dd>
                      </div>
                      <div>
                        <dt className="text-xs text-muted-foreground">Admission Date</dt>
                        <dd className="font-medium text-forest mt-0.5 tabular-nums">
                          {student.admissionDate}
                        </dd>
                      </div>
                      <div>
                        <dt className="text-xs text-muted-foreground">Institution</dt>
                        <dd className="font-medium text-forest mt-0.5">
                          {student.institution || '—'}
                        </dd>
                      </div>
                      <div>
                        <dt className="text-xs text-muted-foreground">Course</dt>
                        <dd className="font-medium text-forest mt-0.5">{student.course || '—'}</dd>
                      </div>
                    </dl>
                  </Card>
                </div>
              )}
            </>
          )}
        </main>
      </div>

      {/* Mobile Bottom Tab Bar */}
      <nav
        aria-label="Mobile student navigation"
        className="lg:hidden fixed bottom-0 inset-x-0 z-30 bg-white border-t border-border grid grid-cols-6 h-14"
      >
        {navItems.map((item) => (
          <Link
            key={item.to}
            to={item.to}
            className={`flex flex-col items-center justify-center gap-0.5 text-[10px] font-medium ${
              isActive(item.to) ? 'text-moss' : 'text-muted-foreground'
            }`}
          >
            {item.icon}
            <span className="truncate">{item.label}</span>
          </Link>
        ))}
      </nav>
    </div>
  );
}
