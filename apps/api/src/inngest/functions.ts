import { processJoinRequest } from '../games/process-join-request';
import { newGamesDigest } from '../notifications/new-games-digest';
import { teamOfTheWeekFunction } from '../team-of-the-week/team-of-the-week.function';
import { welcomeEmail } from './welcome-email';

// Every Inngest function the API serves at /api/inngest.
export const functions = [welcomeEmail, processJoinRequest, newGamesDigest, teamOfTheWeekFunction];
