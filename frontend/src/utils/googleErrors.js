/** What to tell the person when Google sign-in sends back an error code. */
const MESSAGES = {
  CANCELLED: 'You cancelled the Google sign-in.',
  NOT_CONFIGURED: 'Google sign-in is not set up on this server.',
  INVALID_INTENT: 'That sign-in link is not valid. Start again from the sign-in page.',
  NOT_SIGNED_IN: 'You were signed out. Sign in again, then link Google from Settings.',
  EXPIRED_STATE: 'The Google sign-in took too long. Please try again.',
  GOOGLE_FAILED: 'Google did not answer as expected. Please try again in a moment.',
  EMAIL_UNVERIFIED: 'The email of this Google account is not confirmed yet. Confirm it with Google, then try again.',
  ALREADY_LINKED: 'That Google account is linked to another Halaqa account, or yours already has a different one. Use the matching Google account.'
};

const DEFAULT_MESSAGE = 'Google sign-in did not work. Try again.';

export const googleErrorMessage = (code) => MESSAGES[code] || DEFAULT_MESSAGE;
