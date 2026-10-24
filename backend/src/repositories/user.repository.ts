import type { User } from '@prisma/client';
import { prisma } from '../db/client';

export interface GoogleProfile {
  googleId: string;
  email: string;
  name: string;
  avatarUrl: string | null;
}

export const userRepository = {
  // upsert google id, so if user changes like name/avatar/email, it will update the row instead of creating new one
  upsertByGoogleId(profile: GoogleProfile): Promise<User> {
    const { googleId, ...fields } = profile;
    return prisma.user.upsert({
      where: { googleId },
      create: { googleId, ...fields },
      update: fields,
    });
  },

  findById(id: string): Promise<User | null> {
    return prisma.user.findUnique({ where: { id } });
  },
};
