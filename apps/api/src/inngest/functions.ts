import { processJoinRequest } from '../games/process-join-request';
import { welcomeEmail } from './welcome-email';

// Every Inngest function the API serves at /api/inngest.
export const functions = [welcomeEmail, processJoinRequest];
