'use client';

import React, { useState, useTransition } from 'react';
import { Send, CheckCircle2, AlertCircle, Loader2 } from 'lucide-react';
import { submitContactInquiryAction } from '@/modules/storefront/actions';

export function ContactInquiryForm({ supportEmail }: { supportEmail: string }) {
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [subject, setSubject] = useState('');
  const [message, setMessage] = useState('');
  const [subscribeToOffers, setSubscribeToOffers] = useState(true);
  const [isPending, startTransition] = useTransition();
  const [status, setStatus] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setStatus(null);
    startTransition(async () => {
      const res = await submitContactInquiryAction({
        name,
        email,
        subject,
        message,
        subscribeToOffers,
      });
      if (res.ok) {
        setStatus({
          type: 'ok',
          text: `Message received! Our team will reply to ${email.trim().toLowerCase()} shortly.`,
        });
        setSubject('');
        setMessage('');
      } else {
        setStatus({ type: 'err', text: res.error.message });
      }
    });
  };

  return (
    <div className="rounded-3xl border border-border-warm bg-white p-7 sm:p-9 shadow-xs space-y-5">
      <div>
        <p className="text-xs font-bold uppercase tracking-[0.18em] text-ember">Direct Message</p>
        <h2 className="mt-1 font-display text-3xl font-bold uppercase text-char">
          Send Us an Inquiry
        </h2>
        <p className="mt-1 text-sm text-smoke">
          Catering request, allergen question, or feedback? Write to us below or email{' '}
          <a href={`mailto:${supportEmail}`} className="font-semibold text-ember hover:underline">
            {supportEmail}
          </a>
          .
        </p>
      </div>

      {status && (
        <div
          className={`flex items-start gap-2.5 rounded-2xl border px-4 py-3 text-sm font-medium ${
            status.type === 'ok'
              ? 'border-herb/30 bg-herb/10 text-herb'
              : 'border-chilli/30 bg-chilli/10 text-chilli'
          }`}
        >
          {status.type === 'ok' ? (
            <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" />
          ) : (
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
          )}
          <span>{status.text}</span>
        </div>
      )}

      <form onSubmit={handleSubmit} className="space-y-4">
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div>
            <label htmlFor="contact-name" className="block text-xs font-bold uppercase tracking-wider text-smoke">
              Your Name
            </label>
            <input
              id="contact-name"
              type="text"
              required
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="e.g. Sarah Patel"
              className="mt-1.5 w-full rounded-xl border border-border-warm bg-cream/60 px-3.5 py-2.5 text-sm text-char placeholder:text-smoke/60 focus:border-ember focus:outline-none"
            />
          </div>
          <div>
            <label htmlFor="contact-email" className="block text-xs font-bold uppercase tracking-wider text-smoke">
              Email Address
            </label>
            <input
              id="contact-email"
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="you@example.com"
              className="mt-1.5 w-full rounded-xl border border-border-warm bg-cream/60 px-3.5 py-2.5 text-sm text-char placeholder:text-smoke/60 focus:border-ember focus:outline-none"
            />
          </div>
        </div>

        <div>
          <label htmlFor="contact-subject" className="block text-xs font-bold uppercase tracking-wider text-smoke">
            Subject
          </label>
          <input
            id="contact-subject"
            type="text"
            required
            value={subject}
            onChange={(e) => setSubject(e.target.value)}
            placeholder="e.g. Catering enquiry for 15 guests this Friday"
            className="mt-1.5 w-full rounded-xl border border-border-warm bg-cream/60 px-3.5 py-2.5 text-sm text-char placeholder:text-smoke/60 focus:border-ember focus:outline-none"
          />
        </div>

        <div>
          <label htmlFor="contact-message" className="block text-xs font-bold uppercase tracking-wider text-smoke">
            Message
          </label>
          <textarea
            id="contact-message"
            required
            rows={4}
            value={message}
            onChange={(e) => setMessage(e.target.value)}
            placeholder="How can our Gungahlin kitchen team help?"
            className="mt-1.5 w-full rounded-xl border border-border-warm bg-cream/60 px-3.5 py-2.5 text-sm text-char placeholder:text-smoke/60 focus:border-ember focus:outline-none"
          />
        </div>

        <label className="flex items-center gap-2.5 text-xs text-smoke cursor-pointer select-none">
          <input
            type="checkbox"
            checked={subscribeToOffers}
            onChange={(e) => setSubscribeToOffers(e.target.checked)}
            className="h-4 w-4 rounded accent-ember"
          />
          Keep me updated with occasional Star Kebab House specials &amp; promo codes
        </label>

        <div className="flex justify-end">
          <button
            type="submit"
            disabled={isPending}
            className="inline-flex items-center gap-2 rounded-full bg-ember px-6 py-3 text-sm font-bold text-cream shadow-xs transition hover:bg-ember-dark disabled:opacity-60"
          >
            {isPending ? <Loader2 className="h-4 w-4 animate-spin" /> : <Send className="h-4 w-4" />}
            {isPending ? 'Sending…' : 'Send Message'}
          </button>
        </div>
      </form>
    </div>
  );
}
