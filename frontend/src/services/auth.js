/**
 * Sign-up, sign-in, password reset and sign-out (contract §3.2). One function
 * per endpoint; errors come from `api` with the server's text, `.field` and
 * `.code`. The four that start a session keep its token (`setSession`) and
 * give back the auth response, `{ token, expiresIn, user }`.
 */

import api, { clearSession, setSession } from './api';

const startSession = (session) => {
  setSession(session);
  return session;
};

/** The session, or `{ twoFactorRequired: true, challengeId }`: the code comes next. */
export async function login(email, password, rememberMe = false) {
  const result = await api.post('/api/auth/login', { email: email.trim(), password, rememberMe });
  return result.twoFactorRequired ? result : startSession(result);
}

/** `code` is the authenticator's 6 digits or one unused recovery code. */
export const loginTwoFactor = async (challengeId, code) =>
  startSession(await api.post('/api/auth/login/2fa', { challengeId, code: code.trim() }));

/** Mails a 6-digit code. The account exists once verifyCode() passes. */
export const register = ({ name, email, password }) =>
  api.post('/api/auth/register', { name: name.trim(), email: email.trim(), password });

export const sendVerificationCode = (email) => api.post('/api/auth/verify/send', { email });

export const verifyCode = async (email, code) =>
  startSession(await api.post('/api/auth/verify', { email, code }));

/** Always answers ok, so nobody can find out which emails have an account. */
export const requestPasswordReset = (email) => api.post('/api/auth/password/forgot', { email });

/** Gives back `{ resetToken }` for resetPassword(). */
export const verifyResetCode = (email, code) => api.post('/api/auth/password/verify', { email, code });

/** Ends every session of the account. */
export const resetPassword = (resetToken, newPassword) =>
  api.post('/api/auth/password/reset', { resetToken, newPassword });

/** The token goes at once, the server then clears the refresh cookie. */
export function logout() {
  clearSession();
  return api.post('/api/auth/logout');
}
