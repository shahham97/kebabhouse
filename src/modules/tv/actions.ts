'use server';

import { revalidatePath } from 'next/cache';
import { z } from 'zod';
import { defineAction } from '@/lib/action';
import { generateToken, hashToken, type StaffActor } from '@/lib/auth';
import { ForbiddenError, NotFoundError } from '@/lib/errors';

function requireStaffActor(actor: { type: string }): StaffActor {
  if (actor.type !== 'staff') {
    throw new ForbiddenError('Staff session required');
  }
  return actor as StaffActor;
}

const createTvDisplayLinkSchema = z.object({
  name: z
    .string()
    .trim()
    .min(1, 'Display name is required')
    .max(80, 'Display name must be 80 characters or fewer'),
});

export const createTvDisplayLinkAction = defineAction({
  name: 'tv.createDisplayLink',
  permission: 'kitchen.configure',
  schema: createTvDisplayLinkSchema,
  handler: async (input, { actor, db }) => {
    const staff = requireStaffActor(actor);
    const rawToken = generateToken();
    const tokenHash = hashToken(rawToken);

    const device = await db.device.create({
      data: {
        storeId: staff.storeId,
        name: input.name,
        kind: 'TV_BOARD',
        tokenHash,
        active: true,
      },
      select: {
        id: true,
        name: true,
        createdAt: true,
      },
    });

    revalidatePath('/admin/stations');

    return {
      id: device.id,
      name: device.name,
      token: rawToken,
      path: `/tv/orders/${rawToken}`,
      createdAt: device.createdAt.toISOString(),
    };
  },
});

const revokeTvDisplayLinkSchema = z.object({
  id: z.string().trim().min(1, 'Device ID is required'),
});

export const revokeTvDisplayLinkAction = defineAction({
  name: 'tv.revokeDisplayLink',
  permission: 'kitchen.configure',
  schema: revokeTvDisplayLinkSchema,
  handler: async (input, { actor, db }) => {
    const staff = requireStaffActor(actor);

    const existing = await db.device.findFirst({
      where: {
        id: input.id,
        storeId: staff.storeId,
        kind: 'TV_BOARD',
      },
      select: { id: true, name: true, active: true },
    });

    if (!existing) {
      throw new NotFoundError('TV display link not found');
    }

    await db.device.update({
      where: { id: existing.id },
      data: { active: false },
    });

    revalidatePath('/admin/stations');

    return {
      id: existing.id,
      name: existing.name,
      revoked: true,
    };
  },
});
