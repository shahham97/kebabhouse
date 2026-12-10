'use client';

import React, { useMemo, useState, useTransition } from 'react';
import { useRouter } from 'next/navigation';
import { FileText, Plus, Save, Trash2, Loader2 } from 'lucide-react';
import {
  archiveMailTemplateAction,
  saveMailTemplateAction,
} from '@/modules/mail/actions';
import type { AdminMailTemplateDto } from '@/modules/mail/queries';
import {
  renderInquiryReplyEmail,
  renderOfferEmail,
  type OfferDesignConfig,
  type ReplyTemplateDesign,
  type StoreEmailContext,
} from '@/lib/email/templates';

interface TemplatesTabProps {
  offerTemplates: AdminMailTemplateDto[];
  replyTemplates: AdminMailTemplateDto[];
  store: StoreEmailContext;
  siteUrl: string;
  onFeedback: (fb: { type: 'ok' | 'err'; text: string } | null) => void;
}

export function TemplatesTab({
  offerTemplates,
  replyTemplates,
  store,
  siteUrl,
  onFeedback,
}: TemplatesTabProps) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();

  const [kindFilter, setKindFilter] = useState<'INQUIRY_REPLY' | 'OFFER'>('INQUIRY_REPLY');
  const [editingId, setEditingId] = useState<string>('');
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [subject, setSubject] = useState('');
  const [greeting, setGreeting] = useState('Hi {{customerName}},');
  const [body, setBody] = useState('');
  const [calloutTitle, setCalloutTitle] = useState('');
  const [calloutText, setCalloutText] = useState('');
  const [signOff, setSignOff] = useState(`Warm regards,\n${store.name} Team`);
  const [showLogo, setShowLogo] = useState(true);

  const visibleList = kindFilter === 'OFFER' ? offerTemplates : replyTemplates;

  const handleEdit = (tpl: AdminMailTemplateDto) => {
    setEditingId(tpl.id);
    setKindFilter(tpl.kind);
    setName(tpl.name);
    setDescription(tpl.description);
    setSubject(tpl.subject);
    if (tpl.kind === 'INQUIRY_REPLY') {
      const d = tpl.designJson as ReplyTemplateDesign;
      setGreeting(d.greeting || 'Hi {{customerName}},');
      setBody(d.body || '');
      setCalloutTitle(d.calloutTitle || '');
      setCalloutText(d.calloutText || '');
      setSignOff(d.signOff || `Warm regards,\n${store.name} Team`);
      setShowLogo(d.showLogo ?? true);
    } else {
      const d = tpl.designJson as OfferDesignConfig;
      setBody(d.body || '');
      setCalloutTitle(d.headline || '');
      setCalloutText(d.subheadline || '');
      setShowLogo(d.showLogo ?? true);
    }
  };

  const handleNewReplyTemplate = () => {
    setKindFilter('INQUIRY_REPLY');
    setEditingId('');
    setName('');
    setDescription('');
    setSubject('Re: Your inquiry with Star Kebab House');
    setGreeting('Hi {{customerName}},');
    setBody('Thank you for reaching out to Star Kebab House!\n\n');
    setCalloutTitle('');
    setCalloutText('');
    setSignOff(`Warm regards,\n${store.name} Team`);
    setShowLogo(true);
  };

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    onFeedback(null);

    startTransition(async () => {
      if (kindFilter === 'OFFER' && editingId) {
        const existing = offerTemplates.find((t) => t.id === editingId);
        const existingDesign = (existing?.designJson as OfferDesignConfig) || {
          badgeText: 'SPECIAL OFFER',
          headline: calloutTitle || name,
          subheadline: calloutText || '',
          body,
          couponCode: '',
          couponNote: '',
          ctaLabel: 'Order Online Now',
          ctaHref: '/menu',
          heroImageUrl: '/images/hero-grill.jpg',
          theme: 'charcoal' as const,
          showLogo,
          footerNote: '',
        };
        const res = await saveMailTemplateAction({
          id: editingId,
          kind: 'OFFER',
          name,
          description,
          subject,
          previewText: description,
          designJson: {
            ...existingDesign,
            headline: calloutTitle || existingDesign.headline,
            subheadline: calloutText,
            body,
            showLogo,
          },
        });
        if (res.ok) {
          onFeedback({ type: 'ok', text: `Offer template "${res.data.name}" updated.` });
          router.refresh();
        } else {
          onFeedback({ type: 'err', text: res.error.message });
        }
        return;
      }

      const res = await saveMailTemplateAction({
        id: editingId || undefined,
        kind: 'INQUIRY_REPLY',
        name,
        description,
        subject,
        previewText: description,
        designJson: {
          greeting,
          body,
          calloutTitle,
          calloutText,
          signOff,
          showLogo,
        },
      });
      if (res.ok) {
        setEditingId(res.data.id);
        onFeedback({ type: 'ok', text: `Reply template "${res.data.name}" saved.` });
        router.refresh();
      } else {
        onFeedback({ type: 'err', text: res.error.message });
      }
    });
  };

  const handleArchive = (tpl: AdminMailTemplateDto) => {
    onFeedback(null);
    startTransition(async () => {
      const res = await archiveMailTemplateAction({ id: tpl.id });
      if (res.ok) {
        if (editingId === tpl.id) setEditingId('');
        onFeedback({ type: 'ok', text: `Archived template "${tpl.name}".` });
        router.refresh();
      } else {
        onFeedback({ type: 'err', text: res.error.message });
      }
    });
  };

  const previewHtml = useMemo(() => {
    if (kindFilter === 'OFFER' && editingId) {
      const existing = offerTemplates.find((t) => t.id === editingId);
      if (existing) {
        const d = existing.designJson as OfferDesignConfig;
        return renderOfferEmail({
          design: {
            ...d,
            headline: calloutTitle || d.headline,
            subheadline: calloutText,
            body: body || d.body,
            showLogo,
          },
          store,
          siteUrl,
        }).html;
      }
    }
    return renderInquiryReplyEmail({
      subject: subject || 'Reply Preview',
      bodyText: [greeting, body || 'Write template content to preview…'].filter(Boolean).join('\n\n'),
      customerName: 'Sarah',
      store,
      siteUrl,
      calloutTitle,
      calloutText,
      signOff,
      showLogo,
    }).html;
  }, [kindFilter, editingId, offerTemplates, subject, greeting, body, calloutTitle, calloutText, signOff, showLogo, store, siteUrl]);

  return (
    <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
      {/* Left: Template list */}
      <div className="lg:col-span-5 rounded-2xl border border-border-warm bg-white p-5 shadow-xs space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => setKindFilter('INQUIRY_REPLY')}
              className={`rounded-lg px-3 py-1.5 text-xs font-bold ${
                kindFilter === 'INQUIRY_REPLY'
                  ? 'bg-char text-cream'
                  : 'bg-cream text-smoke hover:text-char'
              }`}
            >
              Reply Templates ({replyTemplates.length})
            </button>
            <button
              type="button"
              onClick={() => setKindFilter('OFFER')}
              className={`rounded-lg px-3 py-1.5 text-xs font-bold ${
                kindFilter === 'OFFER'
                  ? 'bg-char text-cream'
                  : 'bg-cream text-smoke hover:text-char'
              }`}
            >
              Offer Templates ({offerTemplates.length})
            </button>
          </div>
          <button
            type="button"
            onClick={handleNewReplyTemplate}
            className="inline-flex items-center gap-1 rounded-lg bg-ember px-2.5 py-1.5 text-xs font-semibold text-cream hover:bg-ember-dark"
          >
            <Plus className="h-3.5 w-3.5" /> New Reply
          </button>
        </div>

        <div className="space-y-2.5">
          {visibleList.map((tpl) => (
            <div
              key={tpl.id}
              className={`rounded-xl border p-3.5 transition ${
                editingId === tpl.id
                  ? 'border-ember bg-ember/5'
                  : 'border-border-warm bg-cream/40 hover:bg-cream'
              }`}
            >
              <div className="flex items-start justify-between gap-2">
                <button
                  type="button"
                  onClick={() => handleEdit(tpl)}
                  className="text-left min-w-0 flex-1"
                >
                  <div className="flex items-center gap-1.5">
                    <FileText className="h-3.5 w-3.5 text-ember shrink-0" />
                    <span className="truncate font-semibold text-sm text-char">{tpl.name}</span>
                  </div>
                  <div className="mt-1 truncate text-xs text-smoke">{tpl.subject}</div>
                  {tpl.description && (
                    <div className="mt-0.5 line-clamp-2 text-[11px] text-smoke/80">
                      {tpl.description}
                    </div>
                  )}
                </button>
                <button
                  type="button"
                  disabled={isPending}
                  onClick={() => handleArchive(tpl)}
                  title="Archive template"
                  className="rounded-lg p-1.5 text-smoke hover:bg-chilli/10 hover:text-chilli"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </button>
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* Right: Editor & Preview */}
      <div className="lg:col-span-7 space-y-5">
        <form
          onSubmit={handleSave}
          className="rounded-2xl border border-border-warm bg-white p-5 shadow-xs space-y-4"
        >
          <h2 className="font-display text-xl font-bold text-char">
            {editingId ? 'Edit Template' : 'Create Inquiry Reply Template'}
          </h2>

          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <label className="block text-xs font-semibold text-smoke">Template Name</label>
              <input
                type="text"
                required
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="e.g. Catering Quote Reply"
                className="mt-1 w-full rounded-xl border border-border-warm bg-cream px-3 py-2 text-sm text-char"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-smoke">Default Subject</label>
              <input
                type="text"
                required
                value={subject}
                onChange={(e) => setSubject(e.target.value)}
                className="mt-1 w-full rounded-xl border border-border-warm bg-cream px-3 py-2 text-sm text-char"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-smoke">Short Description</label>
            <input
              type="text"
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              className="mt-1 w-full rounded-xl border border-border-warm bg-cream px-3 py-2 text-sm text-char"
            />
          </div>

          {kindFilter === 'INQUIRY_REPLY' && (
            <div>
              <label className="block text-xs font-semibold text-smoke">
                Greeting (supports <code className="font-mono">{'{{customerName}}'}</code>)
              </label>
              <input
                type="text"
                value={greeting}
                onChange={(e) => setGreeting(e.target.value)}
                className="mt-1 w-full rounded-xl border border-border-warm bg-cream px-3 py-2 text-sm text-char"
              />
            </div>
          )}

          <div>
            <label className="block text-xs font-semibold text-smoke">Body Text</label>
            <textarea
              required
              rows={5}
              value={body}
              onChange={(e) => setBody(e.target.value)}
              className="mt-1 w-full rounded-xl border border-border-warm bg-cream px-3 py-2 text-sm text-char"
            />
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <label className="block text-xs font-semibold text-smoke">
                {kindFilter === 'OFFER' ? 'Offer Headline' : 'Callout Title (optional)'}
              </label>
              <input
                type="text"
                value={calloutTitle}
                onChange={(e) => setCalloutTitle(e.target.value)}
                className="mt-1 w-full rounded-xl border border-border-warm bg-cream px-3 py-2 text-sm text-char"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-smoke">
                {kindFilter === 'OFFER' ? 'Offer Subheadline' : 'Callout Text (optional)'}
              </label>
              <input
                type="text"
                value={calloutText}
                onChange={(e) => setCalloutText(e.target.value)}
                className="mt-1 w-full rounded-xl border border-border-warm bg-cream px-3 py-2 text-sm text-char"
              />
            </div>
          </div>

          {kindFilter === 'INQUIRY_REPLY' && (
            <div>
              <label className="block text-xs font-semibold text-smoke">Sign-off</label>
              <textarea
                rows={2}
                value={signOff}
                onChange={(e) => setSignOff(e.target.value)}
                className="mt-1 w-full rounded-xl border border-border-warm bg-cream px-3 py-2 text-sm text-char"
              />
            </div>
          )}

          <div className="flex flex-wrap items-center justify-between gap-3">
            <label className="flex items-center gap-2 text-xs font-semibold text-char">
              <input
                type="checkbox"
                checked={showLogo}
                onChange={(e) => setShowLogo(e.target.checked)}
                className="h-4 w-4 accent-ember"
              />
              Show Star Kebab Logo
            </label>
            <button
              type="submit"
              disabled={isPending}
              className="inline-flex items-center gap-2 rounded-xl bg-ember px-4 py-2 text-xs font-bold text-cream hover:bg-ember-dark disabled:opacity-60"
            >
              {isPending ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Save className="h-3.5 w-3.5" />}
              Save Template
            </button>
          </div>
        </form>

        <div className="rounded-2xl border border-border-warm bg-white p-4 shadow-xs space-y-2">
          <div className="text-xs font-bold uppercase tracking-wider text-smoke">
            Template Preview
          </div>
          <iframe
            title="Template HTML preview"
            srcDoc={previewHtml}
            sandbox="allow-same-origin"
            className="h-80 w-full rounded-xl border border-border-warm bg-white"
          />
        </div>
      </div>
    </div>
  );
}
