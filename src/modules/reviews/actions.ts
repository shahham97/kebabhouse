'use server';

import { z } from 'zod';
import { defineAction } from '@/lib/action';
import { ValidationError } from '@/lib/errors';
import { safeRevalidateTag, CACHE_TAGS } from '@/lib/cache';
import { submitReviewWithToken } from './service';

const submitReviewSchema = z.object({
  token: z.string().trim().min(16, 'Invalid review link'),
  rating: z.number().int().min(1, 'Please select a star rating').max(5),
  customerName: z.string().trim().min(2, 'Please enter your display name').max(100),
  title: z.string().trim().max(200).optional().default(''),
  comment: z.string().trim().min(5, 'Please share a few words about your experience').max(2000),
});

export const submitOrderReviewAction = defineAction({
  name: 'reviews.submit',
  permission: 'public',
  rateLimit: 'contact',
  schema: submitReviewSchema,
  audit: false,
  handler: async (input) => {
    try {
      const res = await submitReviewWithToken(input);
      return { submitted: true, reviewId: res.reviewId, orderNumber: res.orderNumber };
    } catch (err) {
      const code = err instanceof Error ? err.message : '';
      if (code === 'ALREADY_USED') {
        throw new ValidationError('A review has already been submitted for this order.');
      }
      if (code === 'EXPIRED_TOKEN') {
        throw new ValidationError('This review link has expired (review links are valid for 7 days).');
      }
      throw new ValidationError('This review link is invalid or no longer available.');
    }
  },
});

const moderateReviewSchema = z.object({
  reviewId: z.string().min(1),
  status: z.enum(['APPROVED', 'REJECTED', 'PENDING']),
  moderationNote: z.string().trim().max(500).optional().default(''),
});

export const moderateReviewAction = defineAction({
  name: 'admin.reviews.moderate',
  permission: 'cms.manage',
  schema: moderateReviewSchema,
  audit: true,
  handler: async (input, { actor, db }) => {
    const updated = await db.customerReview.update({
      where: { id: input.reviewId },
      data: {
        status: input.status,
        moderatedById: actor.type === 'staff' ? actor.id : null,
        moderatedAt: new Date(),
        moderationNote: input.moderationNote || null,
      },
      select: { id: true, status: true, orderNumber: true },
    });
    safeRevalidateTag(CACHE_TAGS.cms);
    return updated;
  },
});
