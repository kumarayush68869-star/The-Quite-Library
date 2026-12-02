import React, { useCallback, useEffect, useState } from 'react';
import {
  CheckCircle2,
  Clock,
  ExternalLink,
  Mail,
  RefreshCw,
  Search,
  Send,
  XCircle,
} from 'lucide-react';
import { ApiError, apiRequest } from '../../lib/api';
import { formatLocalDateTime } from '../../lib/library-utils';
import type { EmailLog } from '../../lib/types';
import {
  Card,
  EmptyState,
  Field,
  INPUT_CLS,
  Modal,
  PageHeader,
  StatusBadge,
  TEXTAREA_CLS,
  useToast,
} from '../../components/shared/Bits';

export function AdminEmailsPage() {
  const toast = useToast();
  const [emails, setEmails] = useState<EmailLog[]>([]);
  const [resendConfigured, setResendConfigured] = useState(false);
  const [search, setSearch] = useState('');
  const [loading, setLoading] = useState(true);

  // Send test email modal state
  const [modalOpen, setModalOpen] = useState(false);
  const [recipient, setRecipient] = useState('');
  const [subject, setSubject] = useState('');
  const [body, setBody] = useState('');
  const [sending, setSending] = useState(false);

  // Selected email detail modal
  const [selectedEmail, setSelectedEmail] = useState<EmailLog | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await apiRequest<{ emails: EmailLog[]; resendConfigured: boolean }>('/api/admin/emails');
      setEmails(res.emails || []);
      setResendConfigured(res.resendConfigured);
    } catch (err) {
      toast.push('Failed to load email outbox logs.', 'error');
    } finally {
      setLoading(false);
    }
  }, [toast]);

  useEffect(() => {
    load();
  }, [load]);

  const handleSendTestEmail = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!recipient.trim() || !subject.trim() || !body.trim()) {
      toast.push('Please fill in all recipient, subject, and message fields.', 'error');
      return;
    }
    setSending(true);
    try {
      await apiRequest('/api/admin/emails/send', {
        method: 'POST',
        body: { to: recipient, subject, body },
      });
      toast.push(`Email dispatched successfully to ${recipient}!`);
      setModalOpen(false);
      setRecipient('');
      setSubject('');
      setBody('');
      load();
    } catch (err) {
      toast.push(err instanceof ApiError ? err.message : 'Failed to dispatch email.', 'error');
    } finally {
      setSending(false);
    }
  };

  const filteredEmails = emails.filter(
    (em) =>
      em.to.toLowerCase().includes(search.toLowerCase()) ||
      em.subject.toLowerCase().includes(search.toLowerCase()) ||
      em.sentBy.toLowerCase().includes(search.toLowerCase())
  );

  return (
    <div className="space-y-6">
      <PageHeader
        title="Email Outbox & Notifications"
        subtitle="Track all dispatched notifications, simulated emails, and configure delivery API."
        actions={
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={load}
              className="h-9 px-3 rounded-md bg-white border border-border text-forest text-xs font-medium hover:bg-beige inline-flex items-center gap-1.5"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
              Refresh
            </button>
            <button
              type="button"
              onClick={() => setModalOpen(true)}
              className="h-9 px-4 rounded-md bg-moss text-white text-xs font-semibold hover:bg-forest inline-flex items-center gap-1.5"
            >
              <Send className="w-4 h-4" />
              Send Email
            </button>
          </div>
        }
      />

      {/* API Status Card */}
      <Card className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 bg-accent/40 border-moss/30">
        <div className="space-y-1">
          <div className="flex items-center gap-2">
            <Mail className="w-5 h-5 text-moss" />
            <h2 className="font-heading text-sm font-semibold text-forest">
              {resendConfigured ? 'Resend API Connected' : 'Simulated Email Outbox Mode'}
            </h2>
          </div>
          <p className="text-xs text-muted-foreground">
            {resendConfigured
              ? 'Live emails are being dispatched via Resend API (`RESEND_API_KEY` configured in server environment).'
              : 'No external email API key (Resend/SendGrid/SMTP) detected. Emails are recorded in the secure Outbox log below for testing and review. To enable live delivery, set RESEND_API_KEY in environment variables.'}
          </p>
        </div>
        <div className="shrink-0">
          <span
            className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-semibold ${
              resendConfigured ? 'bg-emerald-100 text-emerald-900' : 'bg-amber-100 text-amber-900'
            }`}
          >
            <span className={`w-2 h-2 rounded-full ${resendConfigured ? 'bg-emerald-600' : 'bg-amber-600'}`} />
            {resendConfigured ? 'Live API Delivery' : 'Outbox Simulation'}
          </span>
        </div>
      </Card>

      {/* Search Bar */}
      <div className="flex flex-col sm:flex-row items-center justify-between gap-4">
        <div className="relative w-full sm:w-80">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
          <input
            type="text"
            placeholder="Search by recipient, subject, or sender..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className={`${INPUT_CLS} pl-9`}
          />
        </div>
        <p className="text-xs text-muted-foreground">
          Showing {filteredEmails.length} of {emails.length} total notifications
        </p>
      </div>

      {/* Emails Table */}
      {filteredEmails.length === 0 ? (
        <EmptyState
          icon={<Mail className="w-6 h-6" />}
          title="No email logs found"
          description={
            search ? 'No emails match your search query.' : 'Dispatched notifications will appear here.'
          }
        />
      ) : (
        <Card className="p-0 overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-sm">
              <thead>
                <tr className="border-b border-border bg-cream/70 text-[11px] uppercase tracking-wider text-muted-foreground">
                  <th className="py-3 px-4">Recipient</th>
                  <th className="py-3 px-4">Subject</th>
                  <th className="py-3 px-4">Status</th>
                  <th className="py-3 px-4">Dispatched At</th>
                  <th className="py-3 px-4">Sender</th>
                  <th className="py-3 px-4 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {filteredEmails.map((em) => (
                  <tr key={em.id} className="hover:bg-cream/40 transition-colors">
                    <td className="py-3 px-4 font-medium text-forest">{em.to}</td>
                    <td className="py-3 px-4 text-muted-foreground max-w-xs truncate">{em.subject}</td>
                    <td className="py-3 px-4">
                      <span
                        className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-semibold ${
                          em.status === 'sent'
                            ? 'bg-emerald-100 text-emerald-900'
                            : em.status === 'simulated'
                              ? 'bg-blue-100 text-blue-900'
                              : 'bg-red-100 text-red-900'
                        }`}
                      >
                        {em.status === 'sent' ? (
                          <CheckCircle2 className="w-3 h-3 text-emerald-700" />
                        ) : em.status === 'simulated' ? (
                          <Clock className="w-3 h-3 text-blue-700" />
                        ) : (
                          <XCircle className="w-3 h-3 text-red-700" />
                        )}
                        {em.status}
                      </span>
                    </td>
                    <td className="py-3 px-4 text-xs text-muted-foreground">
                      {formatLocalDateTime(em.sentAt)}
                    </td>
                    <td className="py-3 px-4 text-xs text-muted-foreground">{em.sentBy}</td>
                    <td className="py-3 px-4 text-right">
                      <button
                        type="button"
                        onClick={() => setSelectedEmail(em)}
                        className="text-xs font-medium text-moss hover:text-forest underline"
                      >
                        View Body
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Card>
      )}

      {/* Send Email Modal */}
      <Modal open={modalOpen} onClose={() => setModalOpen(false)} title="Send Email Notification">
        <form onSubmit={handleSendTestEmail} className="space-y-4">
          <Field label="Recipient Email Address" htmlFor="em-to">
            <input
              id="em-to"
              type="email"
              required
              placeholder="student@example.com"
              value={recipient}
              onChange={(e) => setRecipient(e.target.value)}
              className={INPUT_CLS}
            />
          </Field>
          <Field label="Subject Line" htmlFor="em-subject">
            <input
              id="em-subject"
              type="text"
              required
              placeholder="Important notice regarding your library membership"
              value={subject}
              onChange={(e) => setSubject(e.target.value)}
              className={INPUT_CLS}
            />
          </Field>
          <Field label="Message Body" htmlFor="em-body">
            <textarea
              id="em-body"
              rows={5}
              required
              placeholder="Type your email notification message here..."
              value={body}
              onChange={(e) => setBody(e.target.value)}
              className={TEXTAREA_CLS}
            />
          </Field>
          <div className="flex justify-end gap-3 pt-2">
            <button
              type="button"
              onClick={() => setModalOpen(false)}
              className="h-9 px-4 rounded-md border border-border text-forest text-xs font-medium hover:bg-beige"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={sending}
              className="h-9 px-4 rounded-md bg-moss text-white text-xs font-semibold hover:bg-forest inline-flex items-center gap-1.5 disabled:opacity-50"
            >
              <Send className={`w-4 h-4 ${sending ? 'animate-spin' : ''}`} />
              {sending ? 'Sending...' : 'Send Email'}
            </button>
          </div>
        </form>
      </Modal>

      {/* View Email Detail Modal */}
      {selectedEmail && (
        <Modal open={Boolean(selectedEmail)} onClose={() => setSelectedEmail(null)} title="Email Details">
          <div className="space-y-4 text-sm">
            <div className="grid grid-cols-2 gap-2 text-xs bg-cream/60 p-3 rounded-lg border border-border">
              <div>
                <span className="text-muted-foreground block">Recipient:</span>
                <strong className="text-forest">{selectedEmail.to}</strong>
              </div>
              <div>
                <span className="text-muted-foreground block">Status:</span>
                <span className="font-semibold text-forest">{selectedEmail.status}</span>
              </div>
              <div>
                <span className="text-muted-foreground block">Dispatched At:</span>
                <span className="text-forest">{formatLocalDateTime(selectedEmail.sentAt)}</span>
              </div>
              <div>
                <span className="text-muted-foreground block">Sender:</span>
                <span className="text-forest">{selectedEmail.sentBy}</span>
              </div>
            </div>

            <div>
              <p className="text-xs font-semibold text-muted-foreground uppercase tracking-wider mb-1">Subject</p>
              <p className="font-medium text-forest text-base">{selectedEmail.subject}</p>
            </div>

            <div>
              <p className="text-xs font-semibold text-muted-foreground uppercase tracking-wider mb-1">Message Content</p>
              <div className="p-4 rounded-xl bg-white border border-border whitespace-pre-wrap text-sm text-forest leading-relaxed">
                {selectedEmail.body}
              </div>
            </div>

            {selectedEmail.error && (
              <div>
                <p className="text-xs font-semibold text-red-700 uppercase tracking-wider mb-1">Error Details</p>
                <div className="p-3 rounded-lg bg-red-50 border border-red-200 text-xs text-red-900 font-mono">
                  {selectedEmail.error}
                </div>
              </div>
            )}

            <div className="flex justify-end pt-2">
              <button
                type="button"
                onClick={() => setSelectedEmail(null)}
                className="h-9 px-4 rounded-md bg-moss text-white text-xs font-semibold hover:bg-forest"
              >
                Close
              </button>
            </div>
          </div>
        </Modal>
      )}
    </div>
  );
}
