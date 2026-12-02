import JSZip from 'jszip';
import { toCsv } from './library-utils';
import type {
  AttendanceSession,
  AuditEvent,
  LibrarySettings,
  MembershipApplication,
  MembershipPlan,
  Notice,
  Payment,
  StaffMember,
  Student,
} from './types';

export interface ExportPayload {
  exportedAt: string;
  settings: LibrarySettings;
  students: Student[];
  sessions: AttendanceSession[];
  payments: Payment[];
  balances: Array<{
    libraryId: string;
    fullName: string;
    totalFee: number;
    discount: number;
    totalPaid: number;
    totalRefunded: number;
    dueAmount: number;
  }>;
  plans: MembershipPlan[];
  notices: Notice[];
  staff: StaffMember[];
  auditEvents: AuditEvent[];
  qrHistory: Array<{
    id: string;
    dateKey: string;
    expiresAt: string;
    status: string;
    created_date: string;
  }>;
  applications: MembershipApplication[];
}

export function triggerFileDownload(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export async function buildAndDownloadLibraryZip(data: ExportPayload): Promise<void> {
  const zip = new JSZip();

  // 1. Students/
  const studentsFolder = zip.folder('Students')!;
  const studentsCsv = toCsv(
    [
      'Library ID',
      'Full Name',
      'Email',
      'Mobile',
      'Plan',
      'Daily Hours',
      'Admission Date',
      'Membership Start',
      'Membership Expiry',
      'Total Fee',
      'Discount',
      'Account Status',
    ],
    data.students.map((s) => [
      s.libraryId,
      s.fullName,
      s.email,
      s.mobile,
      s.planName || '',
      s.dailyHours,
      s.admissionDate,
      s.membershipStart || '',
      s.membershipExpiry || '',
      s.totalFee,
      s.discount,
      s.accountStatus,
    ])
  );
  studentsFolder.file('students.csv', studentsCsv);
  studentsFolder.file('students.json', JSON.stringify(data.students, null, 2));

  // 2. Applications/ (Section 12 requirement: applications.csv & applications.json)
  const appsFolder = zip.folder('Applications')!;
  const applicationsCsv = toCsv(
    [
      'Application ID',
      'Full Name',
      'DOB',
      'Mobile',
      'Email',
      'Selected Plan',
      'Plan Price',
      'Admission Fee',
      'Deposit',
      'Total Amount',
      'Preferred Admission Date',
      'Status',
      'Linked Student ID',
      'Reviewed By',
      'Reviewed At',
      'Rejection Reason',
      'Submitted At',
    ],
    data.applications.map((a) => [
      a.applicationNumber,
      a.fullName,
      a.dob,
      a.mobile,
      a.email,
      a.planName,
      a.planPrice,
      a.admissionFee,
      a.deposit,
      a.totalAmount,
      a.preferredAdmissionDate || '',
      a.status,
      a.studentId || '',
      a.reviewedBy || '',
      a.reviewedAt || '',
      a.rejectionReason || '',
      a.submittedAt,
    ])
  );
  appsFolder.file('applications.csv', applicationsCsv);
  appsFolder.file('applications.json', JSON.stringify(data.applications, null, 2));

  // 3. Attendance/
  const attFolder = zip.folder('Attendance')!;
  attFolder.file(
    'sessions.csv',
    toCsv(
      ['Date', 'Library ID', 'Student Name', 'Check In (UTC)', 'Check Out (UTC)', 'Duration (min)', 'Status', 'Resolved By', 'Note'],
      data.sessions.map((s) => [
        s.dateKey,
        s.libraryId,
        s.studentName,
        s.checkIn,
        s.checkOut || '',
        s.durationMinutes ?? '',
        s.status,
        s.resolvedBy || '',
        s.note || '',
      ])
    )
  );
  const dailyMap = new Map<string, { sessions: number; minutes: number }>();
  for (const s of data.sessions) {
    const cur = dailyMap.get(s.dateKey) || { sessions: 0, minutes: 0 };
    cur.sessions += 1;
    cur.minutes += s.durationMinutes || 0;
    dailyMap.set(s.dateKey, cur);
  }
  attFolder.file(
    'daily-summary.csv',
    toCsv(
      ['Date', 'Total Sessions', 'Total Minutes'],
      Array.from(dailyMap.entries())
        .sort((a, b) => a[0].localeCompare(b[0]))
        .map(([dateKey, stats]) => [dateKey, stats.sessions, stats.minutes])
    )
  );

  // 4. Finance/
  const finFolder = zip.folder('Finance')!;
  const onlyPayments = data.payments.filter((p) => p.type === 'payment');
  const onlyRefunds = data.payments.filter((p) => p.type === 'refund');
  finFolder.file(
    'payments.csv',
    toCsv(
      ['Receipt No', 'Library ID', 'Student', 'Amount', 'Method', 'Reference', 'Paid On', 'Recorded By', 'Note'],
      onlyPayments.map((p) => [
        p.receiptNo,
        p.libraryId,
        p.studentName,
        p.amount,
        p.method,
        p.reference || '',
        p.paidOn,
        p.recordedBy,
        p.note || '',
      ])
    )
  );
  finFolder.file(
    'refunds.csv',
    toCsv(
      ['Receipt No', 'Library ID', 'Student', 'Amount', 'Method', 'Reference', 'Paid On', 'Recorded By', 'Note'],
      onlyRefunds.map((p) => [
        p.receiptNo,
        p.libraryId,
        p.studentName,
        p.amount,
        p.method,
        p.reference || '',
        p.paidOn,
        p.recordedBy,
        p.note || '',
      ])
    )
  );
  finFolder.file(
    'balances.csv',
    toCsv(
      ['Library ID', 'Full Name', 'Total Fee', 'Discount', 'Paid', 'Refunded', 'Due Amount'],
      data.balances.map((b) => [
        b.libraryId,
        b.fullName,
        b.totalFee,
        b.discount,
        b.totalPaid,
        b.totalRefunded,
        b.dueAmount,
      ])
    )
  );

  // 5. Academic/
  const acadFolder = zip.folder('Academic')!;
  acadFolder.file(
    'plans.csv',
    toCsv(
      ['Name', 'Price', 'Validity Days', 'Daily Hours', 'Admission Fee', 'Deposit', 'Overtime Rate', 'Active'],
      data.plans.map((p) => [
        p.name,
        p.price,
        p.validityDays,
        p.dailyHours,
        p.admissionFee,
        p.deposit,
        p.overtimeRate,
        p.active ? 'Yes' : 'No',
      ])
    )
  );
  acadFolder.file(
    'notices.csv',
    toCsv(
      ['Title', 'Status', 'Pinned', 'Show On Website', 'Audience', 'Publish At', 'Expires At', 'Body'],
      data.notices.map((n) => [
        n.title,
        n.status,
        n.pinned ? 'Yes' : 'No',
        n.showOnWebsite ? 'Yes' : 'No',
        n.audience,
        n.publishAt || '',
        n.expiresAt || '',
        n.body,
      ])
    )
  );

  // 6. Analytics/
  const analyticsFolder = zip.folder('Analytics')!;
  const summaryObj = {
    exportedAt: data.exportedAt,
    libraryName: data.settings.libraryName,
    totalStudents: data.students.length,
    totalApplications: data.applications.length,
    approvedApplications: data.applications.filter((a) => a.status === 'approved').length,
    totalSessions: data.sessions.length,
    totalCollected: onlyPayments.reduce((s, p) => s + p.amount, 0),
    totalRefunded: onlyRefunds.reduce((s, p) => s + p.amount, 0),
    totalPendingDues: data.balances.reduce((s, b) => s + b.dueAmount, 0),
  };
  analyticsFolder.file('summary.json', JSON.stringify(summaryObj, null, 2));
  analyticsFolder.file(
    'trends.csv',
    toCsv(
      ['Date', 'Sessions', 'Minutes'],
      Array.from(dailyMap.entries()).map(([d, v]) => [d, v.sessions, v.minutes])
    )
  );

  // 7. Reports/
  const reportsFolder = zip.folder('Reports')!;
  const reportText = [
    `${data.settings.libraryName} — Export Summary Report`,
    `Exported at: ${data.exportedAt}`,
    `--------------------------------------------------`,
    `Students: ${summaryObj.totalStudents}`,
    `Membership Applications: ${summaryObj.totalApplications} (Approved: ${summaryObj.approvedApplications})`,
    `Attendance Sessions: ${summaryObj.totalSessions}`,
    `Total Collected: INR ${summaryObj.totalCollected}`,
    `Total Refunded: INR ${summaryObj.totalRefunded}`,
    `Pending Dues: INR ${summaryObj.totalPendingDues}`,
  ].join('\n');
  reportsFolder.file('library-report.txt', reportText);

  // 8. Settings/
  const settingsFolder = zip.folder('Settings')!;
  settingsFolder.file('library-settings.json', JSON.stringify(data.settings, null, 2));
  settingsFolder.file(
    'staff.csv',
    toCsv(
      ['Full Name', 'Email', 'Mobile', 'Role Title', 'Status', 'Permissions'],
      data.staff.map((st) => [
        st.fullName,
        st.email,
        st.mobile || '',
        st.roleTitle || '',
        st.status,
        st.permissions.join('; '),
      ])
    )
  );
  settingsFolder.file(
    'roles.csv',
    toCsv(
      ['Tier', 'Description'],
      [
        ['Owner', 'Full administrative access including user account management'],
        ['Admin', 'Active staff member with all permissions granted'],
        ['Staff', 'Custom permission-scoped administrative access'],
        ['User', 'Student portal access only'],
      ]
    )
  );

  // 9. Other_Data/ (QR history strictly without token values!)
  const otherFolder = zip.folder('Other_Data')!;
  otherFolder.file(
    'audit-log.csv',
    toCsv(
      ['Timestamp (UTC)', 'Actor', 'Action', 'Entity Type', 'Entity ID', 'Details'],
      data.auditEvents.map((e) => [
        e.created_date,
        e.actor,
        e.action,
        e.entityType || '',
        e.entityId || '',
        e.details || '',
      ])
    )
  );
  otherFolder.file(
    'qr-history.csv',
    toCsv(
      ['ID', 'Date Key', 'Expires At', 'Status', 'Created At'],
      data.qrHistory.map((q) => [q.id, q.dateKey, q.expiresAt, q.status, q.created_date])
    )
  );
  otherFolder.file(
    'manifest.json',
    JSON.stringify(
      {
        generator: 'LibroFlow',
        exportedAt: data.exportedAt,
        includesSecrets: false,
        folders: [
          'Students',
          'Applications',
          'Attendance',
          'Finance',
          'Academic',
          'Analytics',
          'Reports',
          'Settings',
          'Other_Data',
        ],
      },
      null,
      2
    )
  );

  const blob = await zip.generateAsync({ type: 'blob' });
  const datePart = data.exportedAt.slice(0, 10);
  triggerFileDownload(blob, `libroflow-export-${datePart}.zip`);
}
