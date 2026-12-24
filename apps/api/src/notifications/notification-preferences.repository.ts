import { Injectable } from '@nestjs/common';
import { pgError } from '../admin/db-errors';
import { db, schema } from '../db';

const { notificationPreferences } = schema;

export const NOTIFICATION_PREFERENCES_REPOSITORY = Symbol('NotificationPreferencesRepository');

export interface NotificationPreferencesRepository {
  /** Saves the user's new-games email choice. Returns false if the user doesn't exist. */
  setNewGamesEmail(userId: string, enabled: boolean): Promise<boolean>;
}

const FOREIGN_KEY_VIOLATION = '23503';

@Injectable()
export class DrizzleNotificationPreferencesRepository implements NotificationPreferencesRepository {
  async setNewGamesEmail(userId: string, enabled: boolean) {
    try {
      await db
        .insert(notificationPreferences)
        .values({ userId, newGamesEmail: enabled })
        .onConflictDoUpdate({ target: notificationPreferences.userId, set: { newGamesEmail: enabled } });
      return true;
    } catch (e) {
      if (pgError(e)?.code === FOREIGN_KEY_VIOLATION) return false;
      throw e;
    }
  }
}
