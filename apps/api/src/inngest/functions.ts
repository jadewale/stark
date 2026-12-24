import { processJoinRequest } from '../games/process-join-request';
import { newGamesDigest } from '../notifications/new-games-digest';
import { welcomeEmail } from './welcome-email';

// Every Inngest function the API serves at /api/inngest.
export const functions = [welcomeEmail, processJoinRequest, newGamesDigest];
