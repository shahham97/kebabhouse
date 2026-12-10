'use client';

import React, { useEffect, useMemo, useState, useTransition } from 'react';
import { useRouter } from 'next/navigation';
import {
  Search,
  Send,
  Plus,
  CheckCircle2,
  RotateCcw,
  Eye,
  Mail,
  MessageSquare,
  Loader2,
  X,
} from 'lucide-react';
import {
  markThreadReadAction,
  replyToMailThreadAction,
  startMailThreadAction,
  updateMailThreadStatusAction,
} from '@/modules/mail/actions';
import type {
  AdminMailTemplateDto,
  AdminMailThreadDto,
} from '@/modules/mail/queries';
import {
  applyTemplateTokens,
  renderInquiryReplyEmail,
  type ReplyTemplateDesign,
  type StoreEmailContext,
} from '@/lib/email/templates';
import { formatStoreDateTime } from '@/lib/time';

interface InquiriesTabProps {
  threads: AdminMailThreadDto[];
  replyTemplates: AdminMailTemplateDto[];
  store: StoreEmailContext;
  siteUrl: string;
  supportEmail: string;
  teamFromEmail: string;
  initialThreadId?: string;
  onFeedback: (fb: { type: 'ok' | 'err'; text: string } | null) => void;
}

export function InquiriesTab({
  threads,
  replyTemplates,
  store,
  siteUrl,
  supportEmail,
  teamFromEmail,
  initialThreadId,
  onFeedback,
}: InquiriesTabProps) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();

  const [search, setSearch] = useState('');
  const [filter, setFilter] = useState<'ALL' | 'UNREAD' | 'OPEN' | 'RESOLVED'>('ALL');
  const [selectedThreadId, setSelectedThreadId] = useState<string>(
    initialThreadId && threads.some((t) => t.id === initialThreadId)
      ? initialThreadId
      : threads[0]?.id ?? ''
  );

  // Composer state
  const [selectedTemplateId, setSelectedTemplateId] = useState<string>('');
  const [subject, setSubject] = useState('');
  const [bodyText, setBodyText] = useState('');
  const [calloutTitle, setCalloutTitle] = useState('');
  const [calloutText, setCalloutText] = useState('');
  const [signOff, setSignOff] = useState(`Warm regards,\n${store.name} Team`);
  const [showLogo, setShowLogo] = useState(true);
  const [showPreview, setShowPreview] = useState(false);
  const [showTemplateOptions, setShowTemplateOptions] = useState(false);

  // New outbound thread composer modal
  const [newThreadOpen, setNewThreadOpen] = useState(false);
  const [newEmail, setNewEmail] = useState('');
  const [newName, setNewName] = useState('');
  const [newSubject, setNewSubject] = useState('');
  const [newBody, setNewBody] = useState('');

  const filteredThreads = useMemo(() => {
    const q = search.trim().toLowerCase();
    return threads.filter((t) => {
      if (filter === 'UNREAD' && t.unreadCount <= 0) return false;
      if (filter === 'OPEN' && t.status !== 'OPEN') return false;
      if (filter === 'RESOLVED' && t.status !== 'RESOLVED') return false;
      if (!q) return true;
      return (
        t.customerEmail.toLowerCase().includes(q) ||
        t.customerName.toLowerCase().includes(q) ||
        t.lastSubject.toLowerCase().includes(q) ||
        t.lastSnippet.toLowerCase().includes(q)
      );
    });
  }, [threads, search, filter]);

  const activeThread = useMemo(
    () => threads.find((t) => t.id === selectedThreadId) ?? filteredThreads[0] ?? null,
    [threads, selectedThreadId, filteredThreads]
  );

  useEffect(() => {
    if (activeThread) {
      const baseSubject = activeThread.lastSubject || 'Customer Inquiry';
      setSubject(baseSubject.startsWith('Re:') ? baseSubject : `Re: ${baseSubject}`);
    }
  }, [activeThread]);

  const handleSelectThread = (thread: AdminMailThreadDto) => {
    setSelectedThreadId(thread.id);
    if (thread.unreadCount > 0) {
      startTransition(async () => {
        await markThreadReadAction({ threadId: thread.id });
        router.refresh();
      });
    }
  };

  const handleApplyReplyTemplate = (tplId: string) => {
    setSelectedTemplateId(tplId);
    const tpl = replyTemplates.find((t) => t.id === tplId);
    if (!tpl) return;
    const design = tpl.designJson as ReplyTemplateDesign;
    const customerName = activeThread?.customerName || 'Valued Guest';
    const fullText = [design.greeting, design.body].filter(Boolean).join('\n\n');
    setBodyText(
      applyTemplateTokens(fullText, {
        customerName,
        storeName: store.name,
      })
    );
    if (tpl.subject) {
      setSubject(
        activeThread?.lastSubject
          ? activeThread.lastSubject.startsWith('Re:')
            ? activeThread.lastSubject
            : `Re: ${activeThread.lastSubject}`
          : tpl.subject
      );
    }
    setCalloutTitle(design.calloutTitle || '');
    setCalloutText(design.calloutText || '');
    setSignOff(design.signOff || `Warm regards,\n${store.name} Team`);
    setShowLogo(design.showLogo ?? true);
  };

  const previewHtml = useMemo(() => {
    if (!showPreview) return '';
    return renderInquiryReplyEmail({
      subject: subject || 'Reply from Star Kebab House',
      bodyText: bodyText || '(Write your message above to preview)',
      customerName: activeThread?.customerName || 'Valued Guest',
      store,
      siteUrl,
      calloutTitle,
      calloutText,
      signOff,
      showLogo,
    }).html;
  }, [showPreview, subject, bodyText, activeThread?.customerName, store, siteUrl, calloutTitle, calloutText, signOff, showLogo]);

  const handleSendReply = (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeThread) return;
    onFeedback(null);

    startTransition(async () => {
      const res = await replyToMailThreadAction({
        threadId: activeThread.id,
        subject: subject.trim() || `Re: ${activeThread.lastSubject}`,
        bodyText,
        templateId: selectedTemplateId || null,
        calloutTitle,
        calloutText,
        signOff,
        showLogo,
      });

      if (res.ok) {
        setBodyText('');
        setSelectedTemplateId('');
        onFeedback({
          type: 'ok',
          text:
            res.data.status === 'SENT'
              ? `Reply sent from ${teamFromEmail} to ${activeThread.customerEmail}.`
              : `Reply saved to conversation (${res.data.errorDetail || res.data.status}).`,
        });
        router.refresh();
      } else {
        onFeedback({ type: 'err', text: res.error.message });
      }
    });
  };

  const handleToggleThreadStatus = (thread: AdminMailThreadDto) => {
    const next = thread.status === 'RESOLVED' ? 'OPEN' : 'RESOLVED';
    onFeedback(null);
    startTransition(async () => {
      const res = await updateMailThreadStatusAction({
        threadId: thread.id,
        status: next,
      });
      if (res.ok) {
        onFeedback({
          type: 'ok',
          text: `Conversation marked ${next.toLowerCase()}.`,
        });
        router.refresh();
      } else {
        onFeedback({ type: 'err', text: res.error.message });
      }
    });
  };

  const handleStartNewThread = (e: React.FormEvent) => {
    e.preventDefault();
    onFeedback(null);
    startTransition(async () => {
      const res = await startMailThreadAction({
        customerEmail: newEmail,
        customerName: newName,
        subject: newSubject,
        bodyText: newBody,
        showLogo: true,
      });
      if (res.ok) {
        setNewThreadOpen(false);
        setSelectedThreadId(res.data.threadId);
        setNewEmail('');
        setNewName('');
        setNewSubject('');
        setNewBody('');
        onFeedback({
          type: 'ok',
          text:
            res.data.status === 'SENT'
              ? `Message sent from ${teamFromEmail}.`
              : `Conversation created (${res.data.errorDetail || res.data.status}).`,
        });
        router.refresh();
      } else {
        onFeedback({ type: 'err', text: res.error.message });
      }
    });
  };

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
        {/* Left pane: Thread list grouped by customer email */}
        <div className="lg:col-span-4 rounded-2xl border border-border-warm bg-white shadow-xs flex flex-col max-h-[760px]">
          <div className="border-b border-border-warm p-3.5 space-y-2.5">
            <div className="flex items-center justify-between gap-2">
              <div className="text-xs font-bold uppercase tracking-wider text-smoke">
                Support Inbox ({supportEmail})
              </div>
              <button
                type="button"
                onClick={() => setNewThreadOpen(true)}
                className="inline-flex items-center gap-1 rounded-lg bg-ember px-2.5 py-1.5 text-xs font-semibold text-cream hover:bg-ember-dark transition"
              >
                <Plus className="h-3.5 w-3.5" /> New Mail
              </button>
            </div>

            <div className="relative">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-smoke" />
              <input
                type="search"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search customer email, name, subject…"
                className="w-full rounded-xl border border-border-warm bg-cream py-2 pl-8 pr-3 text-xs text-char placeholder:text-smoke/70 focus:border-ember focus:outline-none"
              />
            </div>

            <div className="flex flex-wrap gap-1.5">
              {(['ALL', 'UNREAD', 'OPEN', 'RESOLVED'] as const).map((f) => (
                <button
                  key={f}
                  type="button"
                  onClick={() => setFilter(f)}
                  className={`rounded-lg px-2.5 py-1 text-[11px] font-semibold transition ${
                    filter === f
                      ? 'bg-char text-cream'
                      : 'bg-cream text-smoke hover:text-char'
                  }`}
                >
                  {f === 'ALL' ? 'All' : f === 'UNREAD' ? 'Unread' : f === 'OPEN' ? 'Open' : 'Resolved'}
                </button>
              ))}
            </div>
          </div>

          <div className="flex-1 overflow-y-auto divide-y divide-border-warm/60">
            {filteredThreads.length === 0 ? (
              <div className="p-8 text-center text-sm text-smoke">
                <Mail className="mx-auto mb-2 h-8 w-8 text-smoke/40" />
                No inquiry threads yet. Messages sent to <span className="font-mono">{supportEmail}</span> or via{' '}
                <span className="font-mono">/contact</span> appear here grouped per customer email.
              </div>
            ) : (
              filteredThreads.map((thread) => {
                const isSelected = activeThread?.id === thread.id;
                return (
                  <button
                    key={thread.id}
                    type="button"
                    onClick={() => handleSelectThread(thread)}
                    className={`w-full text-left px-4 py-3.5 transition ${
                      isSelected ? 'bg-ember/8 border-l-4 border-l-ember' : 'hover:bg-cream/60'
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <div className="truncate text-sm font-bold text-char">
                          {thread.customerName || thread.customerEmail}
                        </div>
                        <div className="truncate font-mono text-[11px] text-smoke">
                          {thread.customerEmail}
                        </div>
                      </div>
                      <div className="flex shrink-0 items-center gap-1.5">
                        {thread.unreadCount > 0 && (
                          <span className="rounded-full bg-ember px-1.5 py-0.5 font-mono text-[10px] font-bold text-cream">
                            {thread.unreadCount}
                          </span>
                        )}
                        <span className="rounded-md bg-cream-deep px-1.5 py-0.5 font-mono text-[10px] text-smoke">
                          {thread.messageCount}
                        </span>
                      </div>
                    </div>
                    <div className="mt-1 truncate text-xs font-semibold text-char/85">
                      {thread.lastSubject}
                    </div>
                    <div className="mt-0.5 line-clamp-1 text-xs text-smoke">
                      {thread.lastSnippet}
                    </div>
                    <div className="mt-1.5 flex items-center justify-between text-[10px] text-smoke/80">
                      <span>{formatStoreDateTime(thread.lastMessageAt, store.timezone)}</span>
                      <span
                        className={`rounded px-1.5 py-0.5 font-semibold uppercase ${
                          thread.status === 'RESOLVED'
                            ? 'bg-herb/15 text-herb'
                            : 'bg-saffron/20 text-char'
                        }`}
                      >
                        {thread.status}
                      </span>
                    </div>
                  </button>
                );
              })
            )}
          </div>
        </div>

        {/* Right pane: Chat-like thread history + Reply Composer */}
        <div className="lg:col-span-8 rounded-2xl border border-border-warm bg-white shadow-xs flex flex-col min-h-[600px] max-h-[760px]">
          {!activeThread ? (
            <div className="flex flex-1 flex-col items-center justify-center p-10 text-center text-smoke">
              <MessageSquare className="mb-3 h-10 w-10 text-smoke/35" />
              <p className="font-display text-lg font-bold text-char">Select a Conversation</p>
              <p className="mt-1 max-w-sm text-sm">
                Every inquiry from the same customer email address is grouped automatically into a single chat-like timeline.
              </p>
            </div>
          ) : (
            <>
              {/* Thread header */}
              <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border-warm px-5 py-3.5">
                <div className="min-w-0">
                  <div className="flex items-center gap-2">
                    <h2 className="truncate font-display text-xl font-bold text-char">
                      {activeThread.customerName || activeThread.customerEmail}
                    </h2>
                    <span
                      className={`rounded-full px-2 py-0.5 font-mono text-[10px] font-bold uppercase ${
                        activeThread.status === 'RESOLVED'
                          ? 'bg-herb/15 text-herb'
                          : 'bg-saffron/25 text-char'
                      }`}
                    >
                      {activeThread.status}
                    </span>
                  </div>
                  <p className="font-mono text-xs text-smoke">
                    {activeThread.customerEmail} · {activeThread.messages.length} message
                    {activeThread.messages.length === 1 ? '' : 's'}
                  </p>
                </div>
                <button
                  type="button"
                  disabled={isPending}
                  onClick={() => handleToggleThreadStatus(activeThread)}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-border-warm bg-cream px-3 py-1.5 text-xs font-semibold text-char hover:bg-cream-deep transition"
                >
                  {activeThread.status === 'RESOLVED' ? (
                    <>
                      <RotateCcw className="h-3.5 w-3.5" /> Reopen
                    </>
                  ) : (
                    <>
                      <CheckCircle2 className="h-3.5 w-3.5 text-herb" /> Mark Resolved
                    </>
                  )}
                </button>
              </div>

              {/* Chat-like messages timeline */}
              <div className="flex-1 space-y-4 overflow-y-auto bg-cream/35 p-5">
                {activeThread.messages.map((msg) => {
                  const isOutbound = msg.direction === 'OUTBOUND';
                  return (
                    <div
                      key={msg.id}
                      className={`flex flex-col ${isOutbound ? 'items-end' : 'items-start'}`}
                    >
                      <div
                        className={`max-w-[88%] rounded-2xl border px-4 py-3 shadow-xs ${
                          isOutbound
                            ? 'border-char/15 bg-char text-cream rounded-br-sm'
                            : 'border-border-warm bg-white text-char rounded-bl-sm'
                        }`}
                      >
                        <div className="mb-1.5 flex flex-wrap items-center gap-2 text-[11px]">
                          <span
                            className={`font-bold ${
                              isOutbound ? 'text-saffron' : 'text-ember'
                            }`}
                          >
                            {isOutbound
                              ? `${msg.sentByStaffName || 'Team'} (${msg.fromEmail})`
                              : `${msg.fromName || msg.fromEmail}`}
                          </span>
                          <span
                            className={`rounded px-1.5 py-0.5 font-mono text-[10px] ${
                              isOutbound
                                ? 'bg-char-soft text-cream/80'
                                : 'bg-cream text-smoke'
                            }`}
                          >
                            {msg.channel === 'CONTACT_FORM'
                              ? 'Contact Form'
                              : isOutbound
                                ? msg.status
                                : `To ${msg.toEmail}`}
                          </span>
                          <span
                            className={`ml-auto font-mono text-[10px] ${
                              isOutbound ? 'text-cream/65' : 'text-smoke'
                            }`}
                          >
                            {formatStoreDateTime(msg.createdAt, store.timezone)}
                          </span>
                        </div>

                        <div
                          className={`mb-1.5 text-xs font-bold ${
                            isOutbound ? 'text-cream/90' : 'text-char'
                          }`}
                        >
                          {msg.subject}
                        </div>

                        <div
                          className={`whitespace-pre-wrap text-sm leading-relaxed ${
                            isOutbound ? 'text-cream/90' : 'text-char/90'
                          }`}
                        >
                          {msg.textBody}
                        </div>

                        {msg.errorDetail && (
                          <div className="mt-2 rounded-lg bg-saffron/15 px-2.5 py-1 text-[11px] text-saffron">
                            {msg.errorDetail}
                          </div>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>

              {/* Bottom Reply Composer */}
              <form
                onSubmit={handleSendReply}
                className="border-t border-border-warm bg-white p-4 space-y-3"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-2">
                    <label htmlFor="reply-template-select" className="text-xs font-bold text-smoke">
                      Pre-selected Template:
                    </label>
                    <select
                      id="reply-template-select"
                      value={selectedTemplateId}
                      onChange={(e) => handleApplyReplyTemplate(e.target.value)}
                      className="rounded-xl border border-border-warm bg-cream px-3 py-1.5 text-xs font-semibold text-char focus:border-ember focus:outline-none"
                    >
                      <option value="">— Choose a reply template —</option>
                      {replyTemplates.map((tpl) => (
                        <option key={tpl.id} value={tpl.id}>
                          {tpl.name}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => setShowTemplateOptions((v) => !v)}
                      className="rounded-lg border border-border-warm px-2.5 py-1 text-xs font-semibold text-smoke hover:text-char"
                    >
                      {showTemplateOptions ? 'Hide Footer/Callout' : 'Callout & Sign-off'}
                    </button>
                    <button
                      type="button"
                      onClick={() => setShowPreview((v) => !v)}
                      className="inline-flex items-center gap-1 rounded-lg border border-border-warm px-2.5 py-1 text-xs font-semibold text-char hover:bg-cream"
                    >
                      <Eye className="h-3.5 w-3.5" />
                      {showPreview ? 'Hide Preview' : 'Preview HTML'}
                    </button>
                  </div>
                </div>

                <input
                  type="text"
                  required
                  value={subject}
                  onChange={(e) => setSubject(e.target.value)}
                  placeholder="Email subject"
                  className="w-full rounded-xl border border-border-warm bg-cream px-3 py-2 text-xs font-semibold text-char focus:border-ember focus:outline-none"
                />

                {showTemplateOptions && (
                  <div className="grid gap-2.5 rounded-xl border border-border-warm bg-cream/50 p-3 sm:grid-cols-2">
                    <div>
                      <label className="block text-[11px] font-semibold text-smoke">
                        Callout Box Title (optional)
                      </label>
                      <input
                        type="text"
                        value={calloutTitle}
                        onChange={(e) => setCalloutTitle(e.target.value)}
                        className="mt-1 w-full rounded-lg border border-border-warm bg-white px-2.5 py-1.5 text-xs text-char"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] font-semibold text-smoke">
                        Callout Box Text (optional)
                      </label>
                      <input
                        type="text"
                        value={calloutText}
                        onChange={(e) => setCalloutText(e.target.value)}
                        className="mt-1 w-full rounded-lg border border-border-warm bg-white px-2.5 py-1.5 text-xs text-char"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] font-semibold text-smoke">
                        Sign-off
                      </label>
                      <textarea
                        rows={2}
                        value={signOff}
                        onChange={(e) => setSignOff(e.target.value)}
                        className="mt-1 w-full rounded-lg border border-border-warm bg-white px-2.5 py-1.5 text-xs text-char"
                      />
                    </div>
                    <div className="flex items-center">
                      <label className="flex items-center gap-2 text-xs font-semibold text-char">
                        <input
                          type="checkbox"
                          checked={showLogo}
                          onChange={(e) => setShowLogo(e.target.checked)}
                          className="h-4 w-4 accent-ember"
                        />
                        Include Star Kebab Logo in Email Header
                      </label>
                    </div>
                  </div>
                )}

                {showPreview && (
                  <div className="overflow-hidden rounded-xl border border-border-warm bg-cream">
                    <iframe
                      title="Branded reply email preview"
                      srcDoc={previewHtml}
                      sandbox="allow-same-origin"
                      className="h-64 w-full border-0 bg-white"
                    />
                  </div>
                )}

                <textarea
                  required
                  rows={3}
                  value={bodyText}
                  onChange={(e) => setBodyText(e.target.value)}
                  placeholder={`Write your reply to ${activeThread.customerEmail}… (sent from ${teamFromEmail}, replies route back to ${supportEmail})`}
                  className="w-full rounded-xl border border-border-warm bg-cream px-3 py-2 text-sm text-char placeholder:text-smoke/70 focus:border-ember focus:outline-none"
                />

                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="font-mono text-[11px] text-smoke">
                    From: <strong className="text-char">{teamFromEmail}</strong> · Reply-To:{' '}
                    <strong className="text-char">{supportEmail}</strong>
                  </span>
                  <button
                    type="submit"
                    disabled={isPending}
                    className="inline-flex items-center gap-2 rounded-xl bg-ember px-4 py-2 text-xs font-bold text-cream hover:bg-ember-dark disabled:opacity-60 transition"
                  >
                    {isPending ? (
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    ) : (
                      <Send className="h-3.5 w-3.5" />
                    )}
                    {isPending ? 'Sending…' : 'Send Reply via team@'}
                  </button>
                </div>
              </form>
            </>
          )}
        </div>
      </div>

      {/* New Outbound Thread Modal */}
      {newThreadOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-char/60 p-4 backdrop-blur-xs">
          <div className="w-full max-w-lg rounded-2xl border border-border-warm bg-white p-6 shadow-2xl space-y-4">
            <div className="flex items-center justify-between">
              <div>
                <h3 className="font-display text-xl font-bold text-char">
                  Start Customer Conversation
                </h3>
                <p className="text-xs text-smoke">
                  Sent from <span className="font-mono">{teamFromEmail}</span> · replies thread back to{' '}
                  <span className="font-mono">{supportEmail}</span>
                </p>
              </div>
              <button
                type="button"
                onClick={() => setNewThreadOpen(false)}
                className="rounded-lg p-1 text-smoke hover:bg-cream hover:text-char"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <form onSubmit={handleStartNewThread} className="space-y-3">
              <div className="grid gap-3 sm:grid-cols-2">
                <div>
                  <label className="block text-xs font-semibold text-smoke">Customer Email</label>
                  <input
                    type="email"
                    required
                    value={newEmail}
                    onChange={(e) => setNewEmail(e.target.value)}
                    placeholder="customer@example.com"
                    className="mt-1 w-full rounded-xl border border-border-warm bg-cream px-3 py-2 text-sm text-char"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-smoke">Customer Name</label>
                  <input
                    type="text"
                    value={newName}
                    onChange={(e) => setNewName(e.target.value)}
                    placeholder="Optional"
                    className="mt-1 w-full rounded-xl border border-border-warm bg-cream px-3 py-2 text-sm text-char"
                  />
                </div>
              </div>
              <div>
                <label className="block text-xs font-semibold text-smoke">Subject</label>
                <input
                  type="text"
                  required
                  value={newSubject}
                  onChange={(e) => setNewSubject(e.target.value)}
                  placeholder="Regarding your Star Kebab House order"
                  className="mt-1 w-full rounded-xl border border-border-warm bg-cream px-3 py-2 text-sm text-char"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-smoke">Message</label>
                <textarea
                  required
                  rows={4}
                  value={newBody}
                  onChange={(e) => setNewBody(e.target.value)}
                  placeholder="Write your message…"
                  className="mt-1 w-full rounded-xl border border-border-warm bg-cream px-3 py-2 text-sm text-char"
                />
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setNewThreadOpen(false)}
                  className="rounded-xl border border-border-warm px-4 py-2 text-xs font-semibold text-char"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isPending}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-ember px-4 py-2 text-xs font-bold text-cream hover:bg-ember-dark disabled:opacity-60"
                >
                  <Send className="h-3.5 w-3.5" />
                  Send Message
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
