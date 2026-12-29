import { useState, useEffect, useCallback, useMemo } from 'react';
import { ArrowLeft, Settings as SettingsIcon, UserCircle, ShieldCheck, Bell, Shield, LifeBuoy, AlertTriangle, Check, Copy, Download, Sun, Moon, Monitor, Loader2, X, Send, Clock, ChevronRight } from 'lucide-react';
import Sidebar from '../common/Sidebar';
import Toast from '../common/Toast';
import Modal from '../common/Modal';
import { goTo } from '../../utils/navigate';
import ConfirmDialog from '../common/ConfirmDialog';
import DangerConfirmDialog, { availableDangerChallenges } from '../common/DangerConfirmDialog';
import Select from '../common/Select';
import CharCount from '../common/CharCount';
import ImageUpload from '../common/ImageUpload';
import { LIMITS } from '../../data/limits';
import TimeField from '../common/TimeField';
import PasswordField from '../common/PasswordField';
import { getTimeFormat, setTimeFormat, formatClockString, formatMonthYear } from '../../utils/formatTime';
import { getPersistedThemePreference, setThemePreference } from '../../utils/theme';
import { DEFAULT_NOTIFICATION_SETTINGS, NOTIFICATION_ROWS } from '../../data/notificationSettings';
import Switch from '../common/Switch';
import PresenceDot from '../common/PresenceDot';
import { PRESENCE, PRESENCE_OPTIONS, subscribeMyPresence } from '../../data/presence';
import OtpInput from '../auth/OtpInput';
import QRCode from 'qrcode';
import { version } from '../../../package.json';
import { calculatePasswordStrength } from '../common/PasswordStrengthMeter';
import SaveBar from '../common/SaveBar';
import ErrorState from '../common/ErrorState';
import Skeleton from '../common/Skeleton';
import useUnsavedChanges from '../common/useUnsavedChanges';
import GroupHeaderBar from '../groups/GroupHeaderBar';
import focusFirstError from '../common/focusFirstError';
import {
  getCurrentUser,
  getSettings,
  updateSettings,
  changePassword,
  getConnectedAccounts,
  linkGoogle,
  unlinkAccount,
  enableTwoFactor,
  verifyTwoFactor,
  requestEmailChange,
  disableTwoFactor,
  exportUserData,
  submitSupportRequest,
  deleteAccount,
  sendProofCode,
  setPassword,
} from '../../services/profile';

const REPORT_CATEGORIES = ['Bug', 'Account', 'Something else'];

const MESSAGE_MODES = [
  { key: 'all', label: 'All' },
  { key: 'mentions', label: 'Mentions only' },
  { key: 'off', label: 'Off' }
];

export default function SettingsView({
  currentUser: initialUser,
  initialSection = null,
  onOpenHome,
  onOpenGroups,
  onOpenProfile,
  onOpenSettings,
  onSignOut,
}) {
  const [user, setUser] = useState(initialUser || {});
  // `user` is a local copy, so the sidebar avatar here would keep the old dot
  // after a save until the page remounted.
  useEffect(() => subscribeMyPresence((presence) => setUser((prev) => ({ ...prev, presence }))), []);
  const [activeSection, setActiveSection] = useState(initialSection || 'general');
  // Phone/tablet only: Discord-style drill-down. false = section list, true = one
  // section. The route always names a section, General included, so arriving at
  // one — including by refreshing on it — opens it rather than the section list.
  // The list has no URL of its own; the header's Back button steps out to it.
  const [mobileDetailOpen, setMobileDetailOpen] = useState(Boolean(initialSection));

  useEffect(() => {
    if (initialSection) {
      setActiveSection(initialSection);
      setMobileDetailOpen(true);
    }
  }, [initialSection]);

  // The address bar names the open section so a refresh comes back to it
  // (SET-03); the section list itself is bare /settings, so a refresh there
  // stays on the list rather than dropping into General.
  useEffect(() => {
    if (typeof window === 'undefined') return;
    const canonical = mobileDetailOpen ? `/settings/${activeSection || 'general'}` : '/settings';
    if (window.location.pathname !== canonical) {
      window.history.replaceState(window.history.state, '', canonical);
    }
  }, [activeSection, mobileDetailOpen]);

  // A section, or the list, always starts at the top — the phone drill-down
  // otherwise kept the scroll offset of whatever was open before.
  useEffect(() => {
    window.scrollTo(0, 0);
  }, [activeSection, mobileDetailOpen]);

  // Baseline saved settings & Working draft settings
  const [savedSettings, setSavedSettings] = useState({
    ...DEFAULT_NOTIFICATION_SETTINGS,
    theme: 'light',
    timeFormat: '12h',
    presence: PRESENCE.ONLINE,
    showEmail: false,
    twoFactorEnabled: false,
  });

  const [settings, setSettings] = useState({ ...savedSettings });
  const [isSaving, setIsSaving] = useState(false);
  const [isLoading, setIsLoading] = useState(true);
  // A failed initial load (GEN-16): ErrorState + Retry instead of a blank form.
  const [loadError, setLoadError] = useState(null);
  const [loadAttempt, setLoadAttempt] = useState(0);
  // Back from linking Google: what happened rides in the history state (GoogleCallbackView).
  const [toastMessage, setToastMessage] = useState(() => window.history.state?.toast || null);
  useEffect(() => {
    // Once: a refresh does not bring it back.
    if (window.history.state?.toast) window.history.replaceState({ app: true }, '');
  }, []);

  // Derived dirty flag: exactly true if draft settings differ from saved settings
  const isDirty = useMemo(() => {
    if (isLoading) return false;
    const allKeys = Array.from(new Set([...Object.keys(settings), ...Object.keys(savedSettings)]));
    return allKeys.some((k) => settings[k] !== savedSettings[k]);
  }, [settings, savedSettings, isLoading]);



  // Account State
  const [emailModalOpen, setEmailModalOpen] = useState(false);
  const [newEmailInput, setNewEmailInput] = useState('');
  const [emailSentSuccess, setEmailSentSuccess] = useState(false);
  const [emailError, setEmailError] = useState('');
  const [copiedId, setCopiedId] = useState(false);
  const [connectedAccountsList, setConnectedAccountsList] = useState([]);
  const [unlinkConfirmProvider, setUnlinkConfirmProvider] = useState(null);

  // Security & Password State
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [passwordError, setPasswordError] = useState('');
  // Setting a first password wants a fresh sign-in (403).
  const [needsSignIn, setNeedsSignIn] = useState(false);
  // Per-field errors, shown only after Update/Set password is pressed (SET-11).
  const [passwordFieldErrors, setPasswordFieldErrors] = useState({});
  const [isUpdatingPassword, setIsUpdatingPassword] = useState(false);

  // 2FA State
  const [twoFactorModalOpen, setTwoFactorModalOpen] = useState(false);
  const [twoFactorStep, setTwoFactorStep] = useState('verify');
  const [twoFactorCode, setTwoFactorCode] = useState('');
  // What the server made for this setup: { secret, recoveryCodes, qr }. Null while it is on its way.
  const [twoFactorSetup, setTwoFactorSetup] = useState(null);
  const [isStartingTwoFactor, setIsStartingTwoFactor] = useState(false);
  const [twoFactorError, setTwoFactorError] = useState(null);
  const [isVerifyingTwoFactor, setIsVerifyingTwoFactor] = useState(false);
  const [copiedSecret, setCopiedSecret] = useState(false);
  const [disableTwoFactorConfirmOpen, setDisableTwoFactorConfirmOpen] = useState(false);
  const [disableTwoFactorCode, setDisableTwoFactorCode] = useState('');
  const [disableTwoFactorError, setDisableTwoFactorError] = useState(null);
  // Lost-phone path: the same dialog accepts an 8-character recovery code.
  const [useRecoveryCode, setUseRecoveryCode] = useState(false);
  const [recoveryCodeInput, setRecoveryCodeInput] = useState('');
  const [isDisablingTwoFactor, setIsDisablingTwoFactor] = useState(false);

  // The theme segment reflects the draft; utils/theme.js paints it.
  const themePreference = settings.theme || getPersistedThemePreference();

  // Support State
  const [reportFormExpanded, setReportFormExpanded] = useState(false);
  const [reportCategory, setReportCategory] = useState('Bug');
  const [reportMessage, setReportMessage] = useState('');
  const [reportFiles, setReportFiles] = useState([]); // { name, blob }
  const [isSubmittingReport, setIsSubmittingReport] = useState(false);
  const [reportSuccessTicket, setReportSuccessTicket] = useState(null);

  // Danger Zone State
  const [isExportingData, setIsExportingData] = useState(false);
  // Export asks who is asking, like deletion (SET-14): same dialog, same ladder.
  const [exportModalOpen, setExportModalOpen] = useState(false);
  const [exportError, setExportError] = useState(null);
  const [deleteModalOpen, setDeleteModalOpen] = useState(false);
  const [deleteError, setDeleteError] = useState(null);
  const [isDeleting, setIsDeleting] = useState(false);

  // Load initial data
  useEffect(() => {
    let active = true;
    async function loadData() {
      setIsLoading(true);
      setLoadError(null);
      try {
        const [u, s, ca] = await Promise.all([
          getCurrentUser(),
          getSettings(),
          getConnectedAccounts(),
        ]);
        if (active) {
          setUser(u);
          const merged = { ...savedSettings, ...s };
          setSavedSettings(merged);
          setSettings(merged);
          setTimeFormatState(merged.timeFormat || '12h');
          setConnectedAccountsList(ca);
          setIsLoading(false);
        }
      } catch (err) {
        if (active) {
          setLoadError(err);
          setIsLoading(false);
        }
      }
    }
    loadData();
    return () => {
      active = false;
    };
  }, [loadAttempt]);

  const showToast = useCallback((msg, variant = 'success') => {
    setToastMessage({ text: msg, variant });
  }, []);

  // Reverts the live previews (theme, 12h/24h) a draft has already applied.
  // Shared by Cancel and by discarding on the way out.
  const revertDraft = useCallback(() => {
    setSettings({ ...savedSettings });
    const revertFormat = savedSettings.timeFormat || '12h';
    setTimeFormat(revertFormat, { persist: false });
    setTimeFormatState(revertFormat);
    setThemePreference(savedSettings.theme || 'light', { persist: false });
  }, [savedSettings]);

  // Covers the browser leaving the page as well as every in-app exit (GSET-06).
  const { isPromptOpen, confirmNavigation, cancelNavigation, guardNavigation } =
    useUnsavedChanges(isDirty, { onDiscard: revertDraft });

  // Shared Sidebar navigation
  const handleSidebarNavigate = (nav) => {
    if (nav === 'Home' && onOpenHome) {
      guardNavigation(onOpenHome);
    } else if (nav === 'Groups' && onOpenGroups) {
      guardNavigation(onOpenGroups);
    } else if (nav === 'Explore') {
      guardNavigation(() => goTo('/explore'));
    } else if (nav === 'Connections') {
      guardNavigation(() => goTo('/connections'));
    }
  };

  // Modify local settings
  const handleSettingChange = (key, val) => {
    setSettings((prev) => ({ ...prev, [key]: val }));
  };

  // Save changes via bottom floating component
  const handleSaveChanges = async () => {
    if (isSaving) return;
    setIsSaving(true);
    const changes = Object.fromEntries(
      Object.entries(settings).filter(([key, value]) => value !== savedSettings[key])
    );
    try {
      await updateSettings(changes);
      setSavedSettings((prev) => ({ ...prev, ...changes }));
      showToast('Changes saved successfully');
    } catch (err) {
      showToast(err.message || 'Failed to save settings', 'danger');
    } finally {
      setIsSaving(false);
    }
  };

  // Cancel changes via bottom floating component
  const handleCancelChanges = () => {
    revertDraft();
    showToast('Changes discarded', 'neutral');
  };

  // Copy Account ID
  const handleCopyAccountId = () => {
    if (user.id && typeof navigator !== 'undefined' && navigator.clipboard) {
      navigator.clipboard.writeText(user.id).catch(() => {});
      setCopiedId(true);
      setTimeout(() => setCopiedId(false), 2000);
      showToast('Account ID copied', 'neutral');
    }
  };

  // Handle Email Change Request: the pending address lives on the user
  // payload (contract §4.1 pendingEmail), so it survives leaving the page.
  // The account actions below had no busy state: a double click sent twice (F-24).
  const [accountAction, setAccountAction] = useState(null); // 'email' | 'unlink'
  const handleSubmitEmailChange = async (e) => {
    e.preventDefault();
    if (!newEmailInput.trim() || accountAction) return;
    setAccountAction('email');
    setEmailError('');
    try {
      const pendingEmail = await requestEmailChange(newEmailInput.trim());
      setUser((prev) => ({ ...prev, pendingEmail }));
      setEmailSentSuccess(true);
    } catch (err) {
      setEmailError(err.message || 'Could not send the confirmation link');
    } finally {
      setAccountAction(null);
    }
  };

  // Handle Connected Accounts
  const handleConfirmUnlink = async () => {
    if (!unlinkConfirmProvider || accountAction) return;
    setAccountAction('unlink');
    try {
      const updated = await unlinkAccount(unlinkConfirmProvider);
      setConnectedAccountsList(updated);
      setUnlinkConfirmProvider(null);
      showToast('Account unlinked', 'danger');
    } catch (err) {
      setUnlinkConfirmProvider(null);
      showToast(err.message || 'Failed to unlink account', 'danger');
    } finally {
      setAccountAction(null);
    }
  };

  // Password Change Form
  // OAuth-only accounts have no password to verify, so they set one instead.
  const hasPassword = user.hasPassword !== false;
  const [passwordSuccess, setPasswordSuccess] = useState('');

  // 12h/24h is a display preference: the formatter module owns it, this is the
  // control that writes it. Every timestamp in the app re-renders in the new
  // format as its screen next renders.
  const [timeFormat, setTimeFormatState] = useState(getTimeFormat);
  const handleTimeFormatChange = (next) => {
    // Preview without persisting: the draft is not saved until Save changes
    // runs, and a refresh in between has to come back with the old format.
    setTimeFormat(next, { persist: false });
    setTimeFormatState(next);
    handleSettingChange('timeFormat', next);
  };

  // True once any provider is linked; drives the copy above the accounts list.
  const hasLinkedProvider = connectedAccountsList.some((acc) => acc.connected);

  // The server ended every session of the account, this one too: the sign-in
  // page says why (AuthView reads `notice` once).
  const leaveWithNotice = (text) => {
    revertDraft();
    onSignOut();
    window.history.replaceState({ app: true, notice: { text, variant: 'success' } }, '');
  };

  const handlePasswordSubmit = async (e) => {
    e.preventDefault();
    setPasswordError('');
    setNeedsSignIn(false);
    setPasswordSuccess('');

    // Validate every field before returning, like login: all errors at once.
    // Same rule set the checklist under the field shows, so the form can
    // never succeed on a password the checklist calls invalid.
    const errors = {};
    if (hasPassword && !currentPassword) errors.currentPassword = 'Enter your current password.';
    if (!calculatePasswordStrength(newPassword).isValid) errors.newPassword = 'Password requirements not met.';
    else if (hasPassword && newPassword === currentPassword) errors.newPassword = 'New password must differ from your current password.';
    // Empty confirm counts as a mismatch, so an all-empty submit flags every field (SET-11).
    if (!confirmPassword || newPassword !== confirmPassword) errors.confirmPassword = 'Passwords do not match.';
    setPasswordFieldErrors(errors);
    if (Object.keys(errors).length) {
      focusFirstError(errors);
      return;
    }

    setIsUpdatingPassword(true);
    try {
      if (hasPassword) {
        await changePassword({ currentPassword, newPassword, confirmPassword });
        leaveWithNotice('Password changed. Sign in with your new password.');
        return;
      } else {
        await setPassword({ newPassword, confirmPassword });
        setUser((prev) => ({ ...prev, hasPassword: true }));
        setPasswordSuccess('Password created. You can now sign in with your email and password.');
        showToast('Password created successfully');
      }
      setCurrentPassword('');
      setNewPassword('');
      setConfirmPassword('');
    } catch (err) {
      // A field error lands under its field (SET-10); anything else above the form.
      if (err.status === 403) {
        setPasswordError(err.message);
        setNeedsSignIn(true);
      } else if (err.field) {
        setPasswordFieldErrors({ [err.field]: err.message });
        focusFirstError({ [err.field]: err.message });
      } else setPasswordError(err.message || 'Failed to save password.');
    } finally {
      setIsUpdatingPassword(false);
    }
  };

  // 2FA Setup Flow
  const handleStartEnableTwoFactor = async () => {
    setTwoFactorStep('verify');
    setTwoFactorCode('');
    setTwoFactorError(null);
    setTwoFactorModalOpen(true);
    // Closed and opened again before the answer: that answer is still the newest secret.
    if (isStartingTwoFactor) return;
    setTwoFactorSetup(null);
    setIsStartingTwoFactor(true);
    try {
      const { secret, otpauthUrl, recoveryCodes } = await enableTwoFactor();
      // Dark-on-light in both themes so it scans: the fixed media pair.
      const tokens = getComputedStyle(document.documentElement);
      const qr = await QRCode.toDataURL(otpauthUrl, {
        width: 240,
        margin: 1,
        color: {
          dark: tokens.getPropertyValue('--media-bg').trim(),
          light: tokens.getPropertyValue('--media-text').trim(),
        },
      }).catch(() => null); // the key under it still works
      setTwoFactorSetup({ secret, recoveryCodes, qr });
    } catch (err) {
      setTwoFactorModalOpen(false);
      showToast(err.message || 'Could not start the setup', 'danger');
    } finally {
      setIsStartingTwoFactor(false);
    }
  };

  const executeVerifyTwoFactor = async (codeToVerify) => {
    if (!twoFactorSetup || isVerifyingTwoFactor) return;
    const code = codeToVerify || twoFactorCode;
    if (code.length < 6) {
      setTwoFactorError('Please enter all 6 digits.');
      return;
    }
    setIsVerifyingTwoFactor(true);
    setTwoFactorError(null);
    try {
      await verifyTwoFactor(code);
      setSettings((s) => ({ ...s, twoFactorEnabled: true }));
      setSavedSettings((s) => ({ ...s, twoFactorEnabled: true }));
      setTwoFactorStep('recovery');
      showToast('Two-factor authentication enabled');
    } catch (err) {
      setTwoFactorError(err.message || 'Verification failed. Please try again.');
    } finally {
      setIsVerifyingTwoFactor(false);
    }
  };

  const handleVerifyTwoFactor = (e) => {
    if (e) e.preventDefault();
    executeVerifyTwoFactor(twoFactorCode);
  };

  const handleDownloadRecoveryCodes = () => {
    const text =
      `Halaqa 2FA Recovery Codes\nGenerated: ${new Date().toLocaleDateString()}\n\n` +
      twoFactorSetup.recoveryCodes.map((code, i) => `${i + 1}. ${code}`).join('\n');
    const blob = new Blob([text], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = 'halaqa-recovery-codes.txt';
    link.click();
    URL.revokeObjectURL(url);
    showToast('Recovery codes downloaded', 'neutral');
  };

  // 2FA Disable Flow (Requires 6-digit code confirmation)
  const handleStartDisableTwoFactor = () => {
    setDisableTwoFactorCode('');
    setRecoveryCodeInput('');
    setUseRecoveryCode(false);
    setDisableTwoFactorError(null);
    setDisableTwoFactorConfirmOpen(true);
  };

  const executeDisableTwoFactor = async (codeToVerify) => {
    if (isDisablingTwoFactor) return;
    const code = codeToVerify || (useRecoveryCode ? recoveryCodeInput : disableTwoFactorCode);
    if (useRecoveryCode) {
      if (code.replace(/[\s-]/g, '').length < LIMITS.RECOVERY_CODE_LENGTH) {
        setDisableTwoFactorError(`A recovery code is ${LIMITS.RECOVERY_CODE_LENGTH} characters.`);
        return;
      }
    } else if (code.length < 6) {
      setDisableTwoFactorError('Please enter all 6 digits.');
      return;
    }
    setIsDisablingTwoFactor(true);
    setDisableTwoFactorError(null);
    try {
      await disableTwoFactor(code);
      leaveWithNotice('Two-factor authentication is off. Sign in again.');
    } catch (err) {
      setDisableTwoFactorError(err.message || 'Invalid code. Try again.');
    } finally {
      setIsDisablingTwoFactor(false);
    }
  };

  const handleConfirmDisableTwoFactor = (e) => {
    if (e) e.preventDefault();
    executeDisableTwoFactor(useRecoveryCode ? recoveryCodeInput : disableTwoFactorCode);
  };

  // Theme Segments
  // Picking a theme previews it immediately but does NOT save it: it stages the
  // change like every other setting, so the floating Save bar appears and
  // Cancel puts the old theme back.
  const handleThemeSelect = (mode) => {
    setSettings((prev) => ({ ...prev, theme: mode }));
    setThemePreference(mode, { persist: false });
  };

  // Pause Notifications Logic
  //
  // The duration is passed in, never read back out of `settings`: the select
  // calls handleSettingChange and this in the same tick, and state has not
  // updated yet, so reading settings.pauseDuration here used the PREVIOUS
  // duration and the "Paused until" time was always one step behind.
  //
  // `pauseDuration` is one of '30m' | '1h' | '4h' | 'tomorrow' | 'custom',
  // and when it is 'custom' the length lives in `pauseCustom` as "HH:MM",
  // capped at 23:59 by the picker itself.
  const durationToMinutes = (dur, custom) => {
    if (dur === 'custom') {
      const [h, m] = String(custom || '01:00').split(':');
      const minutes = (Number(h) || 0) * 60 + (Number(m) || 0);
      return Math.min(23 * 60 + 59, Math.max(1, minutes));
    }
    return { '30m': 30, '1h': 60, '4h': 240 }[dur] ?? 30;
  };

  const handleTogglePause = (enabled, duration, custom) => {
    if (!enabled) {
      handleSettingChange('pauseUntil', null);
      return;
    }
    const dur = duration || settings.pauseDuration || '30m';
    const now = new Date();
    let pauseDate;
    if (dur === 'tomorrow') {
      pauseDate = new Date(now);
      pauseDate.setDate(pauseDate.getDate() + 1);
      pauseDate.setHours(9, 0, 0, 0);
    } else {
      pauseDate = new Date(now.getTime() + durationToMinutes(dur, custom ?? settings.pauseCustom) * 60000);
    }
    handleSettingChange('pauseUntil', pauseDate.toISOString());
  };

  // 'all' | 'mentions' | 'off' — what a chat message has to be before it
  // notifies at all. The two channel switches below decide where it lands.
  const messagesMode = settings.messagesMode || 'mentions';

  const isPaused = settings.pauseUntil && new Date(settings.pauseUntil) > new Date();
  // "9 h · ends next day" for the quiet-hours range. An end at or before the
  // start rolls into the next day; the same time both ends means all day.
  const quietHoursSummary = (start, end) => {
    const toMinutes = (t) => {
      const [h, m] = String(t).split(':');
      return (Number(h) || 0) * 60 + (Number(m) || 0);
    };
    const s = toMinutes(start);
    const e = toMinutes(end);
    const span = ((e - s) % 1440 + 1440) % 1440 || 1440;
    const h = Math.floor(span / 60);
    const m = span % 60;
    const length = `${h ? `${h} h` : ''}${h && m ? ' ' : ''}${m ? `${m} min` : ''}`;
    return e <= s ? `${length} · ends next day` : length;
  };

  const formatPauseUntilTime = () => {
    if (!settings.pauseUntil) return '';
    const d = new Date(settings.pauseUntil);
    const time = formatClockString(`${d.getHours()}:${d.getMinutes()}`);
    const isToday = d.toDateString() === new Date().toDateString();
    return isToday ? time : `${d.toLocaleDateString([], { weekday: 'short' })} ${time}`;
  };

  // Support Form
  const handleAddScreenshot = (file, previewUrl, blob) => {
    URL.revokeObjectURL(previewUrl); // the list shows names only
    setReportFiles((prev) =>
      prev.length >= LIMITS.SUPPORT_FILES_MAX ? prev : [...prev, { name: file.name, blob }]
    );
  };

  const handleSubmitReport = async (e) => {
    e.preventDefault();
    if (!reportMessage.trim() || isSubmittingReport) return;
    setIsSubmittingReport(true);
    try {
      const res = await submitSupportRequest({
        category: reportCategory,
        message: reportMessage,
        screenshots: reportFiles,
      });
      setReportSuccessTicket(res.ticketId);
      setReportMessage('');
      setReportFiles([]);
    } catch (err) {
      showToast(err.message || 'Failed to submit report', 'danger');
    } finally {
      setIsSubmittingReport(false);
    }
  };

  // Export Data JSON — runs after the challenge dialog confirms.
  const handleExportData = async (challenge) => {
    setIsExportingData(true);
    setExportError(null);
    try {
      const data = await exportUserData(challenge);
      setExportModalOpen(false);
      const jsonStr = JSON.stringify(data, null, 2);
      const blob = new Blob([jsonStr], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = `halaqa_export_${(user.name || 'user').toLowerCase().replace(/\s+/g, '_')}.json`;
      link.click();
      URL.revokeObjectURL(url);
      showToast('User data exported successfully');
    } catch (err) {
      setExportError(err.message || 'Failed to export data');
    } finally {
      setIsExportingData(false);
    }
  };

  // Delete Account
  const handleDeleteAccount = async (challenge) => {
    setIsDeleting(true);
    setDeleteError(null);
    try {
      await deleteAccount(challenge);
      leaveWithNotice('Your account is deleted. We sent you an email to confirm it.');
    } catch (err) {
      setIsDeleting(false);
      setDeleteError(err.message || 'Failed to delete account');
    }
  };

  // Navigation sections list matching Image 1 reference
  const navSections = [
    {
      id: 'general',
      name: 'General',
      description: 'Theme and display',
      icon: SettingsIcon,
    },
    {
      id: 'notifications',
      name: 'Notifications',
      description: 'Manage your notifications',
      icon: Bell,
    },
    {
      id: 'privacy',
      name: 'Privacy',
      description: 'Control your privacy',
      icon: Shield,
    },
    {
      id: 'security',
      name: 'Security',
      description: 'Password and authentication',
      icon: ShieldCheck,
    },
    {
      id: 'account',
      name: 'Account',
      description: 'Profile and account settings',
      icon: UserCircle,
    },
    {
      id: 'support',
      name: 'Help & Support',
      description: 'Get help or give feedback',
      icon: LifeBuoy,
    },
  ];

  return (
    <div className="min-h-screen bg-[var(--bg-page)] text-[var(--text-primary)] font-sans flex flex-col md:flex-row transition-colors duration-200">
      {/* Toast Notification */}
      <Toast message={toastMessage} onClose={() => setToastMessage(null)} />

      {/* Shared Persistent Sidebar */}
      <Sidebar
        activeNav=""
        onNavigate={handleSidebarNavigate}
        currentUser={user}
        onOpenProfile={() => guardNavigation(onOpenProfile)}
        onOpenSettings={() => guardNavigation(onOpenSettings)}
        onSignOut={() => guardNavigation(onSignOut)}
      />

      {/* Main Content Area */}
      <main className="flex-1 min-w-0 md:ml-[var(--sidebar-w,16rem)] transition-[margin] duration-300 ease-[cubic-bezier(0.16,1,0.3,1)] min-h-screen bg-[var(--bg-page)] transition-colors duration-200 flex flex-col">
        {/* ========================================================================= */}
        {/* 1. HERO BANNER - Exact placement & font size matching EditProfileView & Image 2 */}
        {/* ========================================================================= */}
        {/* Sticky bell, same bar as every other page (run 30); Back stays in the hero. */}
        <GroupHeaderBar overlapCover onOpenSettings={() => guardNavigation(onOpenSettings)} />
        <div
          className="relative w-full bg-cover bg-center h-[240px] sm:h-[250px] md:h-[256px] border-0 outline-none select-none"
          style={{ backgroundImage: "url('/assets/banner-settings.webp')" }} // the settings banner, never the profile cover (N-39)
        >
          {/* Subtle gradient scrim for text readability */}
          <div className="absolute inset-0 bg-gradient-to-t from-black/70 via-black/40 to-black/30 pointer-events-none" />

          {/* Back button & Page title positioned side-by-side matching Image 2 */}
          <div className="absolute bottom-10 sm:bottom-12 lg:bottom-14 left-5 sm:left-8 lg:left-10 z-20 flex items-center gap-3.5 sm:gap-5">
            {/* Phone/tablet: inside a section this steps back to the section list. */}
            <button
              type="button"
              onClick={() => {
                if (mobileDetailOpen) setMobileDetailOpen(false);
                else guardNavigation(onOpenProfile);
              }}
              aria-label={mobileDetailOpen ? 'Back to settings' : 'Back to profile'}
              title={mobileDetailOpen ? 'Back to settings' : 'Return to Profile'}
              className="lg:hidden w-10 h-10 sm:w-11 sm:h-11 rounded-xl bg-white/90 hover:bg-white text-[var(--media-bg)] backdrop-blur-md border border-white/40 shadow-md transition-all cursor-pointer flex items-center justify-center hover:scale-105 active:scale-95 shrink-0"
            >
              <ArrowLeft size={18} strokeWidth={2.2} />
            </button>

            {/* Desktop keeps both columns visible, so this always leaves Settings. */}
            <button
              type="button"
              onClick={() => guardNavigation(onOpenProfile)}
              aria-label="Back to profile"
              title="Cancel and return to Profile"
              className="hidden lg:flex w-11 h-11 rounded-xl bg-white/90 hover:bg-white text-[var(--media-bg)] backdrop-blur-md border border-white/40 shadow-md transition-all cursor-pointer items-center justify-center hover:scale-105 active:scale-95 shrink-0"
            >
              <ArrowLeft size={18} strokeWidth={2.2} />
            </button>

            <h1 className="font-bricolage text-2xl sm:text-4xl lg:text-[44px] leading-[1.25] pb-1.5 -mb-1.5 font-extrabold text-white tracking-tight drop-shadow-lg select-none min-w-0 truncate">
              <span className="lg:hidden">
                {mobileDetailOpen
                  ? navSections.find((sec) => sec.id === activeSection)?.name || 'Settings'
                  : 'Settings'}
              </span>
              <span className="hidden lg:inline">Settings</span>
            </h1>
          </div>
        </div>

        {/* ========================================================================= */}
        {/* 2. SPREAD-OUT TWO-COLUMN LAYOUT */}
        {/* ========================================================================= */}
        <div className="w-full px-4 sm:px-8 lg:px-10 py-8 flex-1 pb-32">
          <div className="flex flex-col lg:flex-row gap-8 items-start w-full">
            {/* --------------------------------------------------------------------- */}
            {/* LEFT COLUMN: Section Navigation (Matching Image 1 Reference) */}
            {/* --------------------------------------------------------------------- */}
            <aside
              className={`w-full lg:w-72 xl:w-80 shrink-0 ${
                mobileDetailOpen ? 'hidden lg:block' : 'block'
              }`}
            >
              <nav
                aria-label="Settings sections"
                className="bg-[var(--bg-card)] border border-[var(--border)] rounded-2xl p-2.5 sm:p-3 shadow-sm sticky top-6 space-y-1"
              >
                {navSections.map((sec) => {
                  const Icon = sec.icon;
                  const isActive = activeSection === sec.id;
                  return (
                    <button
                      key={sec.id}
                      type="button"
                      onClick={() => {
                        setActiveSection(sec.id);
                        setMobileDetailOpen(true);
                        // The URL follows activeSection in an effect above, so
                        // refresh and Back (from the legal pages) return here.
                      }}
                      className={`w-full relative flex items-center gap-3.5 px-4 py-3.5 sm:py-3 rounded-xl text-left transition-all cursor-pointer group ${
                        isActive
                          ? 'lg:bg-[var(--accent-tint)] hover:bg-[var(--bg-hover)] lg:hover:bg-[var(--accent-tint)]'
                          : 'hover:bg-[var(--bg-hover)]'
                      }`}
                    >
                      {/* Left blue indicator bar on active item matching reference */}
                      {isActive && (
                        <div className="hidden lg:block absolute left-0 top-2.5 bottom-2.5 w-1 rounded-r-full bg-[var(--accent)]" />
                      )}

                      <div
                        className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 transition-colors ${
                          isActive
                            ? 'text-[var(--text-muted)] lg:text-[var(--accent)] group-hover:text-[var(--text-primary)] lg:group-hover:text-[var(--accent)]'
                            : 'text-[var(--text-muted)] group-hover:text-[var(--text-primary)]'
                        }`}
                      >
                        <Icon size={20} />
                      </div>

                      <div className="min-w-0 flex-1">
                        <p
                          className={`text-sm leading-tight transition-colors ${
                            isActive
                              ? 'font-semibold text-[var(--text-primary)] lg:font-bold lg:text-[var(--accent)]'
                              : 'font-semibold text-[var(--text-primary)]'
                          }`}
                        >
                          {sec.name}
                        </p>
                        <p className="text-xs text-[var(--text-muted)] mt-0.5 truncate">
                          {sec.description}
                        </p>
                      </div>

                      <ChevronRight
                        size={18}
                        className="lg:hidden shrink-0 text-[var(--text-muted)]"
                        aria-hidden="true"
                      />
                    </button>
                  );
                })}
              </nav>
            </aside>

            {/* --------------------------------------------------------------------- */}
            {/* RIGHT COLUMN: Active Section Content (Spacious & Spread Out) */}
            {/* --------------------------------------------------------------------- */}
            <div
              className={`flex-1 min-w-0 w-full space-y-6 ${
                mobileDetailOpen ? 'block' : 'hidden lg:block'
              }`}
            >
              {/* =================================================================== */}
              {/* SECTION: GENERAL */}
              {/* =================================================================== */}
              {isLoading ? (
                <div className="space-y-6" role="status" aria-label="Loading settings">
                  <Skeleton className="h-64 rounded-2xl" />
                  <Skeleton className="h-48 rounded-2xl" />
                </div>
              ) : loadError ? (
                <ErrorState error={loadError} onRetry={() => setLoadAttempt((n) => n + 1)} title="Settings could not be loaded" />
              ) : (
              <>
              {activeSection === 'general' && (
                <section className="bg-[var(--bg-card)] border border-[var(--border)] rounded-2xl p-5 pt-0 sm:p-8 shadow-sm transition-colors space-y-6 animate-in fade-in">
                  <div className="hidden lg:flex items-center gap-3.5 pb-6 border-b border-[var(--border)]">
                    <div className="w-11 h-11 rounded-xl bg-[var(--bg-hover)] border border-[var(--border)] flex items-center justify-center text-[var(--text-muted)] shrink-0">
                      <SettingsIcon size={22} />
                    </div>
                    <div>
                      <h2 className="text-xl sm:text-2xl font-bold text-[var(--text-primary)] font-bricolage tracking-tight">
                        General
                      </h2>
                      <p className="text-xs sm:text-sm text-[var(--text-muted)] mt-0.5">
                        Customize how Halaqa looks on this device.
                      </p>
                    </div>
                  </div>

                  <div className="divide-y divide-[var(--border)]">
                    {/* Time format */}
                    <div className="py-5 sm:py-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4 order-first">
                      <div>
                        <p className="text-base font-semibold text-[var(--text-primary)]">Time format</p>
                        <p className="text-xs sm:text-sm text-[var(--text-muted)] mt-1">
                          Applies everywhere times are shown — chat, task deadlines, quiet hours.
                          Now showing {formatClockString('18:05')}.
                        </p>
                      </div>

                      <div className="inline-flex items-center gap-1 p-0.5 rounded-xl bg-[var(--bg-input)] border border-[var(--border)] self-start sm:self-auto">
                        {[
                          { key: '12h', label: '12-hour' },
                          { key: '24h', label: '24-hour' }
                        ].map((option) => (
                          <button
                            key={option.key}
                            type="button"
                            onClick={() => handleTimeFormatChange(option.key)}
                            aria-pressed={timeFormat === option.key}
                            className={`px-3.5 py-1.5 rounded-[10px] text-xs font-semibold transition-colors cursor-pointer ${
                              timeFormat === option.key
                                ? 'bg-[var(--accent)] text-white shadow-2xs'
                                : 'text-[var(--text-muted)] hover:text-[var(--text-primary)]'
                            }`}
                          >
                            {option.label}
                          </button>
                        ))}
                      </div>
                    </div>

                    {/* Theme Mode */}
                    <div className="py-5 sm:py-6 flex flex-wrap items-center justify-between gap-4">
                      <div className="min-w-[12rem] flex-1">
                        <p className="text-base font-semibold text-[var(--text-primary)]">Interface theme</p>
                        <p className="text-xs sm:text-sm text-[var(--text-muted)] mt-1">
                          Select your preferred display theme or synchronize with system settings.
                        </p>
                      </div>

                      <div className="relative inline-flex p-1 rounded-2xl bg-[var(--bg-input)] border border-[var(--border-strong)] shadow-[var(--shadow-inset)] self-start sm:self-auto select-none">
                        {/* The active button is the pill itself (N-40): a measured,
                            absolutely placed indicator sat under no label on a first
                            visit until fonts and layout settled. */}

                        <button
                          type="button"
                          onClick={() => handleThemeSelect('light')}
                          className={`relative z-10 flex items-center gap-2 px-3.5 py-2 rounded-xl text-xs transition-colors duration-200 cursor-pointer ${
                            themePreference === 'light'
                              ? 'bg-[var(--bg-card)] shadow-[0_2px_6px_rgba(15,23,42,0.15),0_1px_3px_rgba(15,23,42,0.08)] text-[var(--text-primary)]'
                              : 'text-[var(--text-muted)] hover:text-[var(--text-primary)]'
                          }`}
                        >
                          <Sun
                            size={15}
                            className={
                              themePreference === 'light'
                                ? 'text-[var(--warning)] fill-warning/25 stroke-[2.2]'
                                : 'text-[var(--text-muted)] stroke-[1.8]'
                            }
                          />
                          <span className={themePreference === 'light' ? 'font-bold text-[var(--text-primary)]' : 'font-medium'}>Light</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => handleThemeSelect('dark')}
                          className={`relative z-10 flex items-center gap-2 px-3.5 py-2 rounded-xl text-xs transition-colors duration-200 cursor-pointer ${
                            themePreference === 'dark'
                              ? 'bg-[var(--bg-card)] shadow-[0_2px_6px_rgba(15,23,42,0.15),0_1px_3px_rgba(15,23,42,0.08)] text-[var(--text-primary)]'
                              : 'text-[var(--text-muted)] hover:text-[var(--text-primary)]'
                          }`}
                        >
                          <Moon
                            size={15}
                            className={
                              themePreference === 'dark'
                                ? 'text-[var(--category-3-solid)] fill-category-3-solid/25 stroke-[2.2]'
                                : 'text-[var(--text-muted)] stroke-[1.8]'
                            }
                          />
                          <span className={themePreference === 'dark' ? 'font-bold text-[var(--text-primary)]' : 'font-medium'}>Dark</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => handleThemeSelect('system')}
                          className={`relative z-10 flex items-center gap-2 px-3.5 py-2 rounded-xl text-xs transition-colors duration-200 cursor-pointer ${
                            themePreference === 'system'
                              ? 'bg-[var(--bg-card)] shadow-[0_2px_6px_rgba(15,23,42,0.15),0_1px_3px_rgba(15,23,42,0.08)] text-[var(--text-primary)]'
                              : 'text-[var(--text-muted)] hover:text-[var(--text-primary)]'
                          }`}
                        >
                          <Monitor
                            size={15}
                            className={
                              themePreference === 'system'
                                ? 'text-[var(--accent)] stroke-[2.2]'
                                : 'text-[var(--text-muted)] stroke-[1.8]'
                            }
                          />
                          <span className={themePreference === 'system' ? 'font-bold text-[var(--text-primary)]' : 'font-medium'}>System</span>
                        </button>
                      </div>
                    </div>

                  </div>
                </section>
              )}

              {/* =================================================================== */}
              {/* SECTION: NOTIFICATIONS */}
              {/* =================================================================== */}
              {activeSection === 'notifications' && (
                <section className="bg-[var(--bg-card)] border border-[var(--border)] rounded-2xl p-5 pt-0 sm:p-8 shadow-sm transition-colors space-y-6 animate-in fade-in">
                  <div className="hidden lg:flex items-center gap-3.5 pb-6 border-b border-[var(--border)]">
                    <div className="w-11 h-11 rounded-xl bg-[var(--bg-hover)] border border-[var(--border)] flex items-center justify-center text-[var(--text-muted)] shrink-0">
                      <Bell size={22} />
                    </div>
                    <div>
                      <h2 className="text-xl sm:text-2xl font-bold text-[var(--text-primary)] font-bricolage tracking-tight">
                        Notifications
                      </h2>
                      <p className="text-xs sm:text-sm text-[var(--text-muted)] mt-0.5">
                        Manage delivery channels and quiet hours across your study groups.
                      </p>
                    </div>
                  </div>


                  {/* Notification Matrix */}
                  <div className={`transition-opacity duration-200 ${isPaused ? 'opacity-50 pointer-events-none' : ''}`}>
                    <div className="hidden sm:grid sm:grid-cols-12 pb-3.5 border-b border-[var(--border)] text-xs font-semibold text-[var(--text-muted)] uppercase tracking-wider">
                      <div className="sm:col-span-8">Activity</div>
                      <div className="sm:col-span-2 text-center">In-app</div>
                      <div className="sm:col-span-2 text-center">Email</div>
                    </div>

                    <div className="divide-y divide-[var(--border)]">
                      {/* Chat messages — scope (All / Mentions / Off), then channels */}
                      <div className="py-4 sm:grid sm:grid-cols-12 sm:items-center gap-3">
                        <div className="sm:col-span-8">
                          <p className="text-sm sm:text-base font-semibold text-[var(--text-primary)]">Chat messages</p>
                          <p className="text-xs sm:text-sm text-[var(--text-muted)] mt-0.5">
                            {messagesMode === 'all'
                              ? 'One unread count per group, plus mentions and replies.'
                              : messagesMode === 'mentions'
                                ? 'Only when someone @mentions you in a group chat.'
                                : 'No chat notifications at all.'}
                          </p>
                          <div className="inline-flex items-center gap-1 mt-2.5 p-0.5 rounded-xl bg-[var(--bg-input)] border border-[var(--border)]">
                            {MESSAGE_MODES.map((mode) => (
                              <button
                                key={mode.key}
                                type="button"
                                onClick={() => handleSettingChange('messagesMode', mode.key)}
                                aria-pressed={messagesMode === mode.key}
                                className={`px-3 py-1.5 rounded-[10px] text-[11px] font-semibold transition-colors cursor-pointer ${
                                  messagesMode === mode.key
                                    ? 'bg-[var(--accent)] text-white shadow-2xs'
                                    : 'text-[var(--text-muted)] hover:text-[var(--text-primary)]'
                                }`}
                              >
                                {mode.label}
                              </button>
                            ))}
                          </div>
                        </div>
                        <div
                          className={`flex items-center justify-between gap-4 mt-3 sm:mt-0 sm:contents ${
                            messagesMode === 'off' ? 'opacity-40 pointer-events-none' : ''
                          }`}
                        >
                          <div className="flex items-center gap-2.5 sm:justify-center sm:col-span-2">
                            <span className="sm:hidden text-xs font-medium text-[var(--text-muted)]">In-app:</span>
                            <Switch
                              checked={messagesMode !== 'off' && settings.messages_inApp}
                              onChange={(val) => handleSettingChange('messages_inApp', val)}
                              ariaLabel="Toggle In-app for chat messages"
                            />
                          </div>
                          <div className="flex items-center gap-2.5 sm:justify-center sm:col-span-2">
                            <span className="sm:hidden text-xs font-medium text-[var(--text-muted)]">Email:</span>
                            <Switch
                              checked={messagesMode !== 'off' && settings.messages_email}
                              onChange={(val) => handleSettingChange('messages_email', val)}
                              ariaLabel="Toggle Email for chat messages"
                            />
                          </div>
                        </div>
                      </div>

                      {/* Every other event family: one row per NOTIFICATION_ROWS entry (contract §10.3) */}
                      {NOTIFICATION_ROWS.map((row) => (
                        <div key={row.key} className="py-4 sm:grid sm:grid-cols-12 sm:items-center gap-3">
                          <div className="sm:col-span-8">
                            <p className="text-sm sm:text-base font-semibold text-[var(--text-primary)]">{row.title}</p>
                            <p className="text-xs sm:text-sm text-[var(--text-muted)] mt-0.5">{row.description}</p>
                          </div>
                          <div className="flex items-center justify-between gap-4 mt-3 sm:mt-0 sm:contents">
                            <div className="flex items-center gap-2.5 sm:justify-center sm:col-span-2">
                              <span className="sm:hidden text-xs font-medium text-[var(--text-muted)]">In-app:</span>
                              <Switch
                                checked={settings[`${row.key}_inApp`]}
                                onChange={(val) => handleSettingChange(`${row.key}_inApp`, val)}
                                ariaLabel={`Toggle In-app for ${row.title}`}
                              />
                            </div>
                            <div className="flex items-center gap-2.5 sm:justify-center sm:col-span-2">
                              <span className="sm:hidden text-xs font-medium text-[var(--text-muted)]">Email:</span>
                              <Switch
                                checked={settings[`${row.key}_email`]}
                                onChange={(val) => handleSettingChange(`${row.key}_email`, val)}
                                ariaLabel={`Toggle Email for ${row.title}`}
                              />
                            </div>
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>

                  {/* Pause & Quiet Hours */}
                  <div className="border-t border-[var(--border)] pt-6 space-y-6">
                    {/* Pause All */}
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                      <div>
                        <p className="text-base font-semibold text-[var(--text-primary)]">Pause all notifications</p>
                        <p className="text-xs sm:text-sm text-[var(--text-muted)] mt-1">
                          Temporarily silence all desktop and email notifications.
                        </p>
                      </div>
                      <div className="flex flex-row flex-wrap items-center gap-2.5 w-full sm:w-auto sm:justify-end">
                        {isPaused && (
                          <>
                            <div className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl bg-[var(--warning-tint)] border border-warning/20 text-[var(--warning)] text-xs font-medium animate-in fade-in">
                              <Clock size={13} className="shrink-0 text-[var(--warning)]" />
                              <span>Paused until {formatPauseUntilTime()}</span>
                              <button
                                type="button"
                                onClick={() => handleTogglePause(false)}
                                className="ml-1 text-[11px] font-bold text-[var(--warning)] hover:underline cursor-pointer"
                              >
                                Resume
                              </button>
                            </div>

                            <Select
                              size="sm"
                              ariaLabel="Pause duration"
                              value={settings.pauseDuration || '30m'}
                              onChange={(val) => {
                                handleSettingChange('pauseDuration', val);
                                handleTogglePause(true, val);
                              }}
                              options={[
                                { value: '30m', label: '30 minutes' },
                                { value: '1h', label: '1 hour' },
                                { value: '4h', label: '4 hours' },
                                { value: 'tomorrow', label: 'Until tomorrow' },
                                { value: 'custom', label: 'Custom…' }
                              ]}
                            />

                            {settings.pauseDuration === 'custom' && (
                              <TimeField
                                ariaLabel="Custom pause duration"
                                mode="duration"
                                minuteStep={1}
                                value={settings.pauseCustom || '01:00'}
                                onChange={(val) => {
                                  handleSettingChange('pauseCustom', val);
                                  handleTogglePause(true, 'custom', val);
                                }}
                              />
                            )}
                          </>
                        )}
                        <Switch
                          className="order-first sm:order-last"
                          checked={Boolean(isPaused)}
                          onChange={(val) => handleTogglePause(val)}
                          ariaLabel="Toggle Pause all notifications"
                        />
                      </div>
                    </div>

                    {/* Quiet Hours */}
                    <div className="flex flex-wrap items-center justify-between gap-4">
                      <div className="min-w-[12rem] flex-1">
                        <p className="text-base font-semibold text-[var(--text-primary)]">Quiet hours</p>
                        <p className="text-xs sm:text-sm text-[var(--text-muted)] mt-1">
                          You won&apos;t receive notifications during these specified hours.
                        </p>
                      </div>
                      <div className="flex flex-wrap items-center gap-3 justify-end">
                        {settings.quietHoursEnabled && (
                          <div className="flex flex-wrap items-center gap-2 text-xs sm:text-sm">
                            <TimeField
                              ariaLabel="Quiet hours start"
                              value={settings.quietHoursStart || '22:00'}
                              onChange={(val) => handleSettingChange('quietHoursStart', val)}
                            />
                            <span className="text-[var(--text-muted)] font-medium text-center sm:text-left">to</span>
                            <TimeField
                              ariaLabel="Quiet hours end"
                              value={settings.quietHoursEnd || '07:00'}
                              onChange={(val) => handleSettingChange('quietHoursEnd', val)}
                            />
                            <span className="text-[11px] sm:text-xs text-[var(--text-muted)] font-medium sm:ml-1">
                              {quietHoursSummary(settings.quietHoursStart || '22:00', settings.quietHoursEnd || '07:00')}
                            </span>
                          </div>
                        )}
                        <Switch
                          checked={settings.quietHoursEnabled}
                          onChange={(val) => handleSettingChange('quietHoursEnabled', val)}
                          ariaLabel="Toggle quiet hours"
                        />
                      </div>
                    </div>
                  </div>
                </section>
              )}

              {/* =================================================================== */}
              {/* SECTION: PRIVACY */}
              {/* =================================================================== */}
              {activeSection === 'privacy' && (
                <section className="bg-[var(--bg-card)] border border-[var(--border)] rounded-2xl p-5 pt-0 sm:p-8 shadow-sm transition-colors space-y-6 animate-in fade-in">
                  <div className="hidden lg:flex items-center gap-3.5 pb-6 border-b border-[var(--border)]">
                    <div className="w-11 h-11 rounded-xl bg-[var(--bg-hover)] border border-[var(--border)] flex items-center justify-center text-[var(--text-muted)] shrink-0">
                      <Shield size={22} />
                    </div>
                    <div>
                      <h2 className="text-xl sm:text-2xl font-bold text-[var(--text-primary)] font-bricolage tracking-tight">
                        Privacy
                      </h2>
                      <p className="text-xs sm:text-sm text-[var(--text-muted)] mt-0.5">
                        Manage your profile discoverability and presence.
                      </p>
                    </div>
                  </div>

                  <div className="divide-y divide-[var(--border)]">
                    {/* Presence (SET-07): four statuses, shown on every avatar of yours */}
                    <div className="py-5 sm:py-6 flex flex-wrap items-center justify-between gap-4">
                      <div className="min-w-[12rem] flex-1">
                        <p className="text-base font-semibold text-[var(--text-primary)]">Online status</p>
                        <p className="text-xs sm:text-sm text-[var(--text-muted)] mt-1">
                          Shown on your avatar everywhere. Invisible looks offline to everyone else.
                        </p>
                      </div>
                      <div className="flex items-center gap-3 shrink-0">
                        <PresenceDot status={settings.presence} size="md" />
                        <Select
                          value={settings.presence}
                          onChange={(val) => handleSettingChange('presence', val)}
                          options={PRESENCE_OPTIONS}
                          ariaLabel="Online status"
                          className="w-[180px]"
                        />
                      </div>
                    </div>

                    {/* Email Visibility */}
                    <div className="py-5 sm:py-6 flex items-center justify-between gap-4">
                      <div>
                        <p className="text-base font-semibold text-[var(--text-primary)]">Show my email on my profile</p>
                        <p className="text-xs sm:text-sm text-[var(--text-muted)] mt-1">
                          Off: only your connections see it. On: anyone signed in can.
                        </p>
                      </div>
                      <Switch
                        checked={settings.showEmail}
                        onChange={(val) => handleSettingChange('showEmail', val)}
                        ariaLabel="Show email on profile"
                      />
                    </div>

                  </div>
                </section>
              )}

              {/* =================================================================== */}
              {/* SECTION: SECURITY */}
              {/* =================================================================== */}
              {activeSection === 'security' && (
                <section className="bg-[var(--bg-card)] border border-[var(--border)] rounded-2xl p-5 pt-0 sm:p-8 shadow-sm transition-colors space-y-6 animate-in fade-in">
                  <div className="hidden lg:flex items-center gap-3.5 pb-6 border-b border-[var(--border)]">
                    <div className="w-11 h-11 rounded-xl bg-[var(--bg-hover)] border border-[var(--border)] flex items-center justify-center text-[var(--text-muted)] shrink-0">
                      <ShieldCheck size={22} />
                    </div>
                    <div>
                      <h2 className="text-xl sm:text-2xl font-bold text-[var(--text-primary)] font-bricolage tracking-tight">
                        Security
                      </h2>
                      <p className="text-xs sm:text-sm text-[var(--text-muted)] mt-0.5">
                        Manage your password and two-factor authentication.
                      </p>
                    </div>
                  </div>

                  <div className="divide-y divide-[var(--border)]">
                    {/* Password Form */}
                    <div className="py-5 sm:py-6">
                      <p className="text-base font-semibold text-[var(--text-primary)]">
                        {hasPassword ? 'Change password' : 'Set a password'}
                      </p>
                      {hasPassword ? (
                        <p className="text-xs sm:text-sm text-[var(--text-muted)] mt-1 mb-5">
                          Update your login credentials.
                        </p>
                      ) : (
                        <p className="text-xs sm:text-sm text-[var(--text-muted)] mt-1 mb-5">
                          You signed up with a connected account, so you don't have a password yet.
                          Set one to sign in with your email address as well.
                        </p>
                      )}

                      <form onSubmit={handlePasswordSubmit} className="space-y-4 max-w-lg">
                        {passwordError && (
                          <div className="p-3.5 rounded-xl bg-[var(--danger-tint)] border border-danger/20 text-xs sm:text-sm text-[var(--danger)] ">
                            {passwordError}
                            {needsSignIn && (
                              <button
                                type="button"
                                onClick={() => guardNavigation(onSignOut)}
                                className="block mt-2 font-semibold underline hover:no-underline cursor-pointer"
                              >
                                Sign in again
                              </button>
                            )}
                          </div>
                        )}

                        {passwordSuccess && (
                          <div className="p-3.5 rounded-xl bg-[var(--success-tint)] border border-success/20 text-xs sm:text-sm text-[var(--success)] flex items-center gap-2 animate-in fade-in">
                            <Check size={15} strokeWidth={2.5} className="shrink-0" />
                            <span>{passwordSuccess}</span>
                          </div>
                        )}

                        {hasPassword && (
                          <PasswordField
                            id="currentPassword"
                            label="Current password"
                            value={currentPassword}
                            onChange={(val) => {
                              setCurrentPassword(val);
                              if (passwordFieldErrors.currentPassword) setPasswordFieldErrors((prev) => ({ ...prev, currentPassword: undefined }));
                            }}
                            autoComplete="current-password"
                            hasError={Boolean(passwordFieldErrors.currentPassword)}
                            error={passwordFieldErrors.currentPassword}
                          />
                        )}

                        <PasswordField
                          id="newPassword"
                          label={hasPassword ? 'New password' : 'Password'}
                          value={newPassword}
                          onChange={(val) => {
                            setNewPassword(val);
                            if (passwordFieldErrors.newPassword) setPasswordFieldErrors((prev) => ({ ...prev, newPassword: undefined }));
                          }}
                          placeholder="At least 8 characters"
                          autoComplete="new-password"
                          showStrength
                          showRules
                          hasError={Boolean(passwordFieldErrors.newPassword)}
                          error={passwordFieldErrors.newPassword}
                        />

                        <PasswordField
                          id="confirmPassword"
                          label={hasPassword ? 'Confirm new password' : 'Confirm password'}
                          value={confirmPassword}
                          onChange={(val) => {
                            setConfirmPassword(val);
                            if (passwordFieldErrors.confirmPassword) setPasswordFieldErrors((prev) => ({ ...prev, confirmPassword: undefined }));
                          }}
                          placeholder="Re-enter your password"
                          autoComplete="new-password"
                          hasError={Boolean(passwordFieldErrors.confirmPassword)}
                          isMatch={Boolean(confirmPassword) && confirmPassword === newPassword}
                          error={passwordFieldErrors.confirmPassword}
                        />

                        <button
                          type="submit"
                          disabled={isUpdatingPassword}
                          className="px-5 py-2.5 rounded-xl bg-[var(--accent)] hover:bg-[var(--accent-hover)] text-white text-sm font-semibold transition-all shadow-sm flex items-center justify-center gap-2 disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer"
                        >
                          {isUpdatingPassword ? <Loader2 size={16} className="animate-spin" /> : null}
                          <span>{hasPassword ? 'Update password' : 'Set password'}</span>
                        </button>
                      </form>
                    </div>

                    {/* 2FA */}
                    <div className="py-5 sm:py-6 flex flex-wrap items-center justify-between gap-4">
                      <div className="min-w-[12rem] flex-1">
                        <div className="flex items-center gap-2.5">
                          <span className="text-base font-semibold text-[var(--text-primary)]">Two-factor authentication</span>
                          {settings.twoFactorEnabled ? (
                            <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-semibold bg-[var(--success-tint)] text-[var(--success)] border border-success/20">
                              <Check size={12} strokeWidth={2.5} />
                              Enabled
                            </span>
                          ) : (
                            <span className="text-xs text-[var(--text-muted)] font-medium">Disabled</span>
                          )}
                        </div>
                        <p className="text-xs sm:text-sm text-[var(--text-muted)] mt-1">
                          Protect your account credentials with time-based one-time passcodes (TOTP).
                        </p>
                      </div>

                      <div>
                        {settings.twoFactorEnabled ? (
                          <button
                            type="button"
                            onClick={handleStartDisableTwoFactor}
                            className="px-4 py-2 rounded-xl border border-[var(--border)] bg-[var(--bg-hover)] hover:bg-[var(--danger-tint)] hover:border-danger/30 hover:text-[var(--danger)] text-xs sm:text-sm font-medium text-[var(--text-primary)] transition-colors cursor-pointer"
                          >
                            Disable
                          </button>
                        ) : (
                          <button
                            type="button"
                            onClick={handleStartEnableTwoFactor}
                            className="px-4 py-2 rounded-xl border border-[var(--border)] bg-[var(--bg-hover)] hover:bg-[var(--bg-card)] text-xs sm:text-sm font-medium text-[var(--text-primary)] transition-colors cursor-pointer"
                          >
                            Enable 2FA
                          </button>
                        )}
                      </div>
                    </div>

                  </div>
                </section>
              )}

              {/* =================================================================== */}
              {/* SECTION: ACCOUNT */}
              {/* =================================================================== */}
              {activeSection === 'account' && (
                <div className="space-y-6 animate-in fade-in">
                  <section className="bg-[var(--bg-card)] border border-[var(--border)] rounded-2xl p-5 pt-0 sm:p-8 shadow-sm transition-colors space-y-6">
                    <div className="hidden lg:flex items-center gap-3.5 pb-6 border-b border-[var(--border)]">
                      <div className="w-11 h-11 rounded-xl bg-[var(--bg-hover)] border border-[var(--border)] flex items-center justify-center text-[var(--text-muted)] shrink-0">
                        <UserCircle size={22} />
                      </div>
                      <div>
                        <h2 className="text-xl sm:text-2xl font-bold text-[var(--text-primary)] font-bricolage tracking-tight">
                          Account
                        </h2>
                        <p className="text-xs sm:text-sm text-[var(--text-muted)] mt-0.5">
                          Profile identifiers, linked OAuth accounts, and account management.
                        </p>
                      </div>
                    </div>

                    <div className="divide-y divide-[var(--border)]">
                      {/* Email Address */}
                      <div className="py-5 sm:py-6 flex flex-wrap items-center justify-between gap-4">
                        <div className="min-w-[12rem] flex-1">
                          <div className="flex items-center gap-2.5">
                            <span className="text-base font-semibold text-[var(--text-primary)]">Email address</span>
                            <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-semibold bg-[var(--success-tint)] text-[var(--success)] border border-success/20">
                              <Check size={12} strokeWidth={2.5} />
                              Verified
                            </span>
                          </div>
                          <p className="text-xs sm:text-sm text-[var(--text-muted)] mt-1">
                            {user.email}
                          </p>
                          {user.pendingEmail && (
                            <p className="text-xs text-[var(--warning)] mt-1.5">
                              Confirmation pending for {user.pendingEmail}
                            </p>
                          )}
                        </div>
                        <button
                          type="button"
                          onClick={() => {
                            setNewEmailInput('');
                            setEmailSentSuccess(false);
                            setEmailError('');
                            setEmailModalOpen(true);
                          }}
                          className="self-start sm:self-auto px-4 py-2 rounded-xl border border-[var(--border)] bg-[var(--bg-hover)] hover:bg-[var(--bg-card)] text-xs sm:text-sm font-medium text-[var(--text-primary)] transition-all cursor-pointer"
                        >
                          Change
                        </button>
                      </div>

                      {/* Account ID */}
                      <div className="py-5 sm:py-6 flex flex-wrap items-center justify-between gap-4">
                        <div className="min-w-[12rem] flex-1">
                          <p className="text-base font-semibold text-[var(--text-primary)]">Account ID</p>
                          <p className="text-xs sm:text-sm text-[var(--text-muted)] mt-1">
                            Your permanent identifier. This never changes.
                          </p>
                        </div>
                        <div className="flex items-center gap-2.5 self-start sm:self-auto">
                          <div className="font-mono text-xs sm:text-sm bg-[var(--bg-hover)] border border-[var(--border)] px-3.5 py-1.5 rounded-xl text-[var(--text-primary)] select-all">
                            {user.id}
                          </div>
                          <button
                            type="button"
                            onClick={handleCopyAccountId}
                            aria-label="Copy account ID"
                            className="p-2 rounded-xl border border-[var(--border)] bg-[var(--bg-hover)] hover:bg-[var(--bg-card)] text-[var(--text-muted)] hover:text-[var(--text-primary)] transition-colors cursor-pointer"
                          >
                            {copiedId ? <Check size={16} className="text-[var(--success)]" /> : <Copy size={16} />}
                          </button>
                        </div>
                      </div>

                      {/* Member Since */}
                      <div className="py-5 sm:py-6 flex flex-wrap items-center justify-between gap-4">
                        <div className="min-w-[12rem] flex-1">
                          <p className="text-base font-semibold text-[var(--text-primary)]">Member since</p>
                          <p className="text-xs sm:text-sm text-[var(--text-muted)] mt-1">
                            The date your profile was created.
                          </p>
                        </div>
                        <span className="text-xs sm:text-sm font-medium text-[var(--text-primary)]">
                          {formatMonthYear(user.createdAt)}
                        </span>
                      </div>

                      {/* Connected Accounts */}
                      <div className="py-5 sm:py-6 space-y-4">
                        <div>
                          <p className="text-base font-semibold text-[var(--text-primary)]">Connected accounts</p>
                          <p className="text-xs sm:text-sm text-[var(--text-muted)] mt-1">
                            {hasLinkedProvider
                              ? 'Third-party authentication providers linked to your account.'
                              : 'You sign in with your email and password. Linking Google gives you a second way in if you forget it.'}
                          </p>
                        </div>

                        <div className="space-y-2.5 pt-1">
                          {connectedAccountsList.map((acc) => (
                            <div
                              key={acc.provider}
                              className="flex items-center justify-between p-4 rounded-xl bg-[var(--bg-hover)] border border-[var(--border)]"
                            >
                              <div className="flex items-center gap-3.5">
                                <img src={acc.icon} alt={acc.name} className="w-6 h-6 object-contain" />
                                <div>
                                  <div className="flex items-center gap-2">
                                    <span className="text-sm font-semibold text-[var(--text-primary)]">{acc.name}</span>
                                    {acc.connected && (
                                      <span className="w-2 h-2 rounded-full bg-[var(--success)] inline-block" title="Connected" />
                                    )}
                                  </div>
                                  <p className="text-xs text-[var(--text-muted)] mt-0.5">
                                    {acc.connected
                                      ? acc.email || 'Connected'
                                      : `Not linked — sign in with ${acc.name} once linked`}
                                  </p>
                                </div>
                              </div>

                              <div>
                                {acc.connected ? (
                                  <button
                                    type="button"
                                    onClick={() => setUnlinkConfirmProvider(acc.provider)}
                                    className="px-3.5 py-1.5 rounded-lg border border-[var(--border)] bg-[var(--bg-card)] hover:bg-[var(--danger-tint)] hover:border-danger/30 hover:text-[var(--danger)] text-xs font-medium text-[var(--text-primary)] transition-colors cursor-pointer"
                                  >
                                    Unlink
                                  </button>
                                ) : (
                                  <button
                                    type="button"
                                    onClick={linkGoogle}
                                    className="px-3.5 py-1.5 rounded-lg border border-[var(--border)] bg-[var(--bg-card)] hover:bg-[var(--accent)] hover:text-white hover:border-[var(--accent)] text-xs font-medium text-[var(--text-primary)] transition-colors cursor-pointer whitespace-nowrap disabled:opacity-50 disabled:cursor-not-allowed"
                                  >
                                    Link {acc.name} account
                                  </button>
                                )}
                              </div>
                            </div>
                          ))}
                        </div>
                      </div>
                    </div>
                  </section>

                  {/* Danger Zone */}
                  <section className="bg-[var(--danger-tint)] border border-danger/40 rounded-2xl p-5 sm:p-8 shadow-sm transition-colors space-y-6">
                    <div className="flex items-center gap-3.5 pb-6 border-b border-danger/20">
                      <div className="w-11 h-11 rounded-xl bg-[var(--danger-tint)] border border-danger/20 flex items-center justify-center text-[var(--danger)] shrink-0">
                        <AlertTriangle size={22} />
                      </div>
                      <div>
                        <h2 className="text-xl sm:text-2xl font-bold text-[var(--danger)] font-bricolage tracking-tight">
                          Danger zone
                        </h2>
                        <p className="text-xs sm:text-sm text-[var(--text-muted)] mt-0.5">
                          Irreversible actions, data portability, and permanent deletion.
                        </p>
                      </div>
                    </div>

                    <div className="divide-y divide-danger/20">
                      {/* Export */}
                      <div className="py-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                        <div>
                          <p className="text-base font-semibold text-[var(--text-primary)]">Export my data</p>
                          <p className="text-xs sm:text-sm text-[var(--text-muted)] mt-1">
                            Download everything we store about you as JSON.
                          </p>
                        </div>
                        <button
                          type="button"
                          onClick={() => {
                            setExportError(null);
                            setExportModalOpen(true);
                          }}
                          disabled={isExportingData}
                          className="px-4 py-2 rounded-xl border border-[var(--border)] bg-[var(--bg-card)] hover:bg-[var(--bg-hover)] text-xs sm:text-sm font-medium text-[var(--text-primary)] transition-colors flex items-center gap-2 self-start sm:self-auto cursor-pointer"
                        >
                          {isExportingData ? <Loader2 size={16} className="animate-spin" /> : <Download size={16} />}
                          <span>Download</span>
                        </button>
                      </div>

                      {/* Delete */}
                      <div className="py-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                        <div>
                          <p className="text-base font-semibold text-[var(--danger)] ">Delete my account</p>
                          <p className="text-xs sm:text-sm text-[var(--text-muted)] mt-1">
                            Permanently delete your profile, group memberships, and personal data.
                          </p>
                        </div>
                        <button
                          type="button"
                          onClick={() => {
                            setDeleteError(null);
                            setDeleteModalOpen(true);
                          }}
                          className="px-4 py-2 rounded-xl bg-[var(--danger)] hover:brightness-90 text-white text-xs sm:text-sm font-semibold transition-colors shadow-sm self-start sm:self-auto cursor-pointer"
                        >
                          Delete account
                        </button>
                      </div>
                    </div>
                  </section>
                </div>
              )}

              {/* =================================================================== */}
              {/* SECTION: HELP & SUPPORT */}
              {/* =================================================================== */}
              {activeSection === 'support' && (
                <section className="bg-[var(--bg-card)] border border-[var(--border)] rounded-2xl p-5 pt-0 sm:p-8 shadow-sm transition-colors space-y-6 animate-in fade-in">
                  <div className="hidden lg:flex items-center gap-3.5 pb-6 border-b border-[var(--border)]">
                    <div className="w-11 h-11 rounded-xl bg-[var(--bg-hover)] border border-[var(--border)] flex items-center justify-center text-[var(--text-muted)] shrink-0">
                      <LifeBuoy size={22} />
                    </div>
                    <div>
                      <h2 className="text-xl sm:text-2xl font-bold text-[var(--text-primary)] font-bricolage tracking-tight">
                        Help & Support
                      </h2>
                      <p className="text-xs sm:text-sm text-[var(--text-muted)] mt-0.5">
                        Report a problem and find version and legal information.
                      </p>
                    </div>
                  </div>

                  <div className="divide-y divide-[var(--border)]">
                    {/* Report a Problem */}
                    <div className="py-5 sm:py-6 space-y-4">
                      <div className="flex items-center justify-between">
                        <div>
                          <p className="text-base font-semibold text-[var(--text-primary)]">Report a problem</p>
                          <p className="text-xs sm:text-sm text-[var(--text-muted)] mt-1">
                            Submit bug reports or suggest new feature improvements.
                          </p>
                        </div>
                        <button
                          type="button"
                          onClick={() => {
                            setReportFormExpanded(!reportFormExpanded);
                            setReportSuccessTicket(null);
                          }}
                          className="px-4 py-2 rounded-xl border border-[var(--border)] bg-[var(--bg-hover)] hover:bg-[var(--bg-card)] text-xs sm:text-sm font-medium text-[var(--text-primary)] transition-colors cursor-pointer"
                        >
                          {reportFormExpanded ? 'Cancel' : 'New report'}
                        </button>
                      </div>

                      {reportFormExpanded && (
                        <div className="p-5 rounded-xl bg-[var(--bg-hover)] border border-[var(--border)] animate-in fade-in">
                          {reportSuccessTicket ? (
                            <div className="text-center py-4 space-y-3">
                              <div className="w-12 h-12 rounded-full bg-[var(--success-tint)] text-[var(--success)] flex items-center justify-center mx-auto border border-success/20">
                                <Check size={24} strokeWidth={2.5} />
                              </div>
                              <h4 className="text-base font-bold text-[var(--text-primary)]">
                                Thanks — we&apos;ve logged this as {reportSuccessTicket}
                              </h4>
                              <p className="text-xs sm:text-sm text-[var(--text-muted)] max-w-sm mx-auto">
                                Our support engineers have received your inquiry and will investigate shortly.
                              </p>
                              <button
                                type="button"
                                onClick={() => setReportSuccessTicket(null)}
                                className="mt-2 px-4 py-2 rounded-xl bg-[var(--accent)] text-white text-xs font-semibold hover:bg-[var(--accent-hover)] transition-colors cursor-pointer"
                              >
                                Submit another report
                              </button>
                            </div>
                          ) : (
                            <form onSubmit={handleSubmitReport} className="space-y-4">
                              <div>
                                <span className="block text-xs font-medium text-[var(--text-secondary)] mb-1.5">
                                  Category
                                </span>
                                <Select
                                  value={reportCategory}
                                  onChange={setReportCategory}
                                  options={REPORT_CATEGORIES}
                                  ariaLabel="Report category"
                                  align="left"
                                  className="[&>button]:px-3.5 [&>button]:py-2.5"
                                />
                              </div>

                              <div>
                                <div className="flex items-center justify-between mb-1.5">
                                  <label htmlFor="reportMessage" className="text-xs font-medium text-[var(--text-secondary)]">
                                    Message
                                  </label>
                                  <CharCount value={reportMessage} max={LIMITS.SUPPORT_MESSAGE_MAX} />
                                </div>
                                <textarea
                                  id="reportMessage"
                                  rows={3}
                                  maxLength={LIMITS.SUPPORT_MESSAGE_MAX}
                                  value={reportMessage}
                                  onChange={(e) => setReportMessage(e.target.value)}
                                  placeholder="Describe the problem or suggestion"
                                  className="w-full px-3.5 py-2.5 rounded-xl bg-[var(--bg-card)] border border-[var(--border)] text-xs sm:text-sm text-[var(--text-primary)] focus:outline-none focus:border-[var(--accent)] resize-none"
                                />
                              </div>

                              <div>
                                <div className="flex items-center justify-between mb-1.5">
                                  <span className="block text-xs font-medium text-[var(--text-secondary)]">
                                    Optional screenshots
                                  </span>
                                  <span
                                    className={`text-[11px] font-mono tabular-nums ${
                                      reportFiles.length >= LIMITS.SUPPORT_FILES_MAX
                                        ? 'text-[var(--danger)] font-bold'
                                        : 'text-[var(--text-muted)]'
                                    }`}
                                  >
                                    {reportFiles.length} / {LIMITS.SUPPORT_FILES_MAX}
                                  </span>
                                </div>

                                {reportFiles.length > 0 && (
                                  <ul className="space-y-1.5 mb-2">
                                    {reportFiles.map((file, index) => (
                                      <li
                                        key={`${file.name}-${index}`}
                                        className="flex items-center justify-between p-2.5 rounded-xl bg-[var(--bg-card)] border border-[var(--border)] text-xs"
                                      >
                                        <span className="truncate font-mono">{file.name}</span>
                                        <button
                                          type="button"
                                          aria-label={`Remove ${file.name}`}
                                          onClick={() =>
                                            setReportFiles((prev) => prev.filter((_, i) => i !== index))
                                          }
                                          className="text-[var(--danger)] hover:opacity-80 p-1 cursor-pointer"
                                        >
                                          <X size={14} />
                                        </button>
                                      </li>
                                    ))}
                                  </ul>
                                )}

                                {reportFiles.length < LIMITS.SUPPORT_FILES_MAX ? (
                                  <ImageUpload
                                    label={reportFiles.length === 0 ? 'Choose images' : 'Add another'}
                                    multiple
                                    maxMb={LIMITS.SUPPORT_FILE_MAX_MB}
                                    gif={false}
                                    onSelect={handleAddScreenshot}
                                    buttonClassName="inline-flex items-center gap-2 px-3 py-1.5 rounded-lg border border-[var(--border)] bg-[var(--bg-card)] hover:bg-[var(--bg-hover)] text-xs font-semibold text-[var(--text-primary)] transition-colors cursor-pointer"
                                  />
                                ) : (
                                  <p className="text-[11px] text-[var(--text-muted)]">
                                    Five screenshots is the limit. Remove one to add another.
                                  </p>
                                )}
                              </div>

                              <div className="flex justify-end pt-1">
                                <button
                                  type="submit"
                                  disabled={isSubmittingReport || !reportMessage.trim()}
                                  className="px-4 py-2 rounded-xl bg-[var(--accent)] hover:bg-[var(--accent-hover)] text-white text-xs sm:text-sm font-semibold transition-colors flex items-center gap-2 disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer"
                                >
                                  {isSubmittingReport ? <Loader2 size={16} className="animate-spin" /> : <Send size={14} />}
                                  <span>Send report</span>
                                </button>
                              </div>
                            </form>
                          )}
                        </div>
                      )}
                    </div>

                    {/* About */}
                    <div className="py-5 sm:py-6 flex flex-wrap items-center justify-between gap-4">
                      <div className="min-w-[12rem] flex-1">
                        <p className="text-base font-semibold text-[var(--text-primary)]">About Halaqa</p>
                        <p className="text-xs sm:text-sm text-[var(--text-muted)] mt-1">
                          Version {version} · Built for peer-learning and collaborative milestones.
                        </p>
                      </div>
                      <div className="flex items-center gap-4 text-xs sm:text-sm font-medium self-start sm:self-auto">
                        <a
                          href="/terms"
                          onClick={(e) => {
                            e.preventDefault();
                            goTo('/terms');
                          }}
                          className="text-[var(--accent)] hover:underline"
                        >
                          Terms of Service
                        </a>
                        <span className="text-[var(--border)]">·</span>
                        <a
                          href="/privacy"
                          onClick={(e) => {
                            e.preventDefault();
                            goTo('/privacy');
                          }}
                          className="text-[var(--accent)] hover:underline"
                        >
                          Privacy Policy
                        </a>
                      </div>
                    </div>
                  </div>
                </section>
              )}
              </>
              )}
            </div>
          </div>
        </div>

        {/* ========================================================================= */}
        {/* 3. FLOATING SAVE / CANCEL BAR — shared with Edit profile and group settings */}
        {/* ========================================================================= */}
        <SaveBar
          isDirty={isDirty}
          isSaving={isSaving}
          onCancel={handleCancelChanges}
          onSave={handleSaveChanges}
        />
      </main>

      {/* ========================================================================= */}
      {/* 4. DISCARD CHANGES CONFIRMATION — in-app exits only; a browser refresh */}
      {/*    gets the native prompt, which cannot be restyled.                    */}
      {/* ========================================================================= */}
      <ConfirmDialog
        isOpen={isPromptOpen}
        onClose={cancelNavigation}
        title="Discard your changes?"
        body="You have unsaved changes. If you leave this page, your edits will be discarded."
        confirmLabel="Discard"
        cancelLabel="Keep editing"
        destructive
        onConfirm={confirmNavigation}
      />

      {/* ========================================================================= */}
      {/* 5. OTHER FUNCTIONAL DIALOGS */}
      {/* ========================================================================= */}

      {/* Change Email Modal */}
      <Modal
        isOpen={emailModalOpen}
        onClose={() => setEmailModalOpen(false)}
        title="Change email address"
      >
        {emailSentSuccess ? (
          <div className="space-y-4 text-center py-2">
            <div className="w-12 h-12 rounded-full bg-[var(--success-tint)] text-[var(--success)] flex items-center justify-center mx-auto border border-success/20">
              <Check size={24} strokeWidth={2.5} />
            </div>
            <h4 className="text-base font-bold text-[var(--text-primary)]">Confirmation link sent</h4>
            <p className="text-xs sm:text-sm text-[var(--text-muted)]">
              We sent a confirmation link to <span className="font-semibold text-[var(--text-primary)]">{user.pendingEmail}</span>. Your email will be updated once verified.
            </p>
            <button
              type="button"
              onClick={() => setEmailModalOpen(false)}
              className="w-full py-2.5 rounded-xl bg-[var(--accent)] text-white text-xs sm:text-sm font-semibold hover:bg-[var(--accent-hover)] transition-colors cursor-pointer"
            >
              Got it
            </button>
          </div>
        ) : (
          <form onSubmit={handleSubmitEmailChange} className="space-y-4">
            <p className="text-xs text-[var(--text-muted)]">
              Enter your new email address below. We will dispatch a verification link before updating your primary sign-in address.
            </p>
            <div>
              <label htmlFor="newEmail" className="block text-xs font-medium text-[var(--text-secondary)] mb-1">
                New email
              </label>
              <input
                id="newEmail"
                type="email"
                required
                value={newEmailInput}
                maxLength={LIMITS.EMAIL_MAX}
                onChange={(e) => {
                  setNewEmailInput(e.target.value);
                  setEmailError('');
                }}
                placeholder="you@university.edu"
                className="w-full px-3.5 py-2 rounded-xl bg-[var(--bg-hover)] border border-[var(--border)] text-sm text-[var(--text-primary)] focus:outline-none focus:border-[var(--accent)]"
              />
              {emailError && <p className="text-[11px] text-[var(--danger)] font-semibold mt-1.5">{emailError}</p>}
            </div>
            <div className="flex items-center justify-end gap-3 pt-2">
              <button
                type="button"
                onClick={() => setEmailModalOpen(false)}
                className="px-4 py-2 rounded-xl border border-[var(--border)] text-xs font-medium text-[var(--text-muted)] hover:text-[var(--text-primary)] transition-colors cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={accountAction === 'email'}
                className="px-4 py-2 rounded-xl bg-[var(--accent)] text-white text-xs font-semibold hover:bg-[var(--accent-hover)] transition-colors cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
              >
                Send confirmation link
              </button>
            </div>
          </form>
        )}
      </Modal>

      {/* Unlink Account Confirm Modal */}
      <Modal
        isOpen={Boolean(unlinkConfirmProvider)}
        onClose={() => setUnlinkConfirmProvider(null)}
        title="Unlink account"
      >
        <div className="space-y-4">
          <p className="text-xs sm:text-sm text-[var(--text-muted)] leading-relaxed">
            Are you sure you want to disconnect your{' '}
            <span className="font-semibold text-[var(--text-primary)] capitalize">
              {unlinkConfirmProvider}
            </span>{' '}
            account? You won&apos;t be able to log in using this provider until re-linked.
          </p>
          <div className="flex items-center justify-end gap-3 pt-2">
            <button
              type="button"
              onClick={() => setUnlinkConfirmProvider(null)}
              className="px-4 py-2 rounded-xl border border-[var(--border)] text-xs font-medium text-[var(--text-muted)] hover:text-[var(--text-primary)] transition-colors cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={handleConfirmUnlink}
              disabled={accountAction === 'unlink'}
              className="px-4 py-2 rounded-xl bg-[var(--danger)] hover:brightness-90 text-white text-xs font-semibold transition-colors cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
            >
              Unlink account
            </button>
          </div>
        </div>
      </Modal>

      {/* Two-Factor Authentication Modal */}
      <Modal
        isOpen={twoFactorModalOpen}
        onClose={() => setTwoFactorModalOpen(false)}
        title="Two-factor authentication setup"
        maxWidth="max-w-md"
      >
        {twoFactorStep === 'verify' ? (
          <form onSubmit={handleVerifyTwoFactor} className="space-y-4">
            <p className="text-xs text-[var(--text-muted)] text-center">
              Scan this QR code with your authenticator app, then enter the 6-digit verification code.
            </p>

            {/* Real Scannable QR Code */}
            <div className="flex flex-col items-center justify-center p-3.5 rounded-2xl bg-[var(--media-text)] border border-[var(--border)] shadow-sm w-48 h-48 mx-auto">
              {twoFactorSetup?.qr ? (
                <img
                  src={twoFactorSetup.qr}
                  alt="2FA Authenticator QR Code"
                  className="w-40 h-40 rounded-lg select-none"
                />
              ) : (
                <div className="w-40 h-40 flex items-center justify-center">
                  <Loader2 size={24} className="animate-spin text-[var(--text-muted)]" />
                </div>
              )}
              <span className="text-[10px] font-mono font-bold tracking-widest text-[var(--text-muted)] mt-0.5">
                HALAQA 2FA
              </span>
            </div>

            <div className="p-3 rounded-xl bg-[var(--bg-hover)] border border-[var(--border)] text-center">
              <p className="text-[11px] text-[var(--text-muted)] mb-1">Can&apos;t scan? Enter key manually:</p>
              <div className="flex items-center justify-center gap-2">
                <code className="font-mono text-xs font-bold text-[var(--accent)] tracking-wider select-all">
                  {twoFactorSetup?.secret || '…'}
                </code>
                <button
                  type="button"
                  disabled={!twoFactorSetup}
                  onClick={() => {
                    if (navigator.clipboard) {
                      navigator.clipboard.writeText(twoFactorSetup.secret);
                      setCopiedSecret(true);
                      setTimeout(() => setCopiedSecret(false), 2000);
                    }
                  }}
                  className="p-1 text-[var(--text-muted)] hover:text-[var(--text-primary)] cursor-pointer"
                  title="Copy secret key"
                >
                  {copiedSecret ? <Check size={14} className="text-[var(--success)]" /> : <Copy size={14} />}
                </button>
              </div>
            </div>

            <div className="pt-1">
              <span className="block text-xs font-semibold text-[var(--text-primary)] mb-2.5 text-center">
                Enter 6-digit authenticator code
              </span>
              <OtpInput
                length={6}
                onChange={(code) => {
                  setTwoFactorCode(code);
                  // The boxes empty themselves on an error: that must not erase its text.
                  if (code && twoFactorError) setTwoFactorError(null);
                }}
                onComplete={(code) => {
                  setTwoFactorCode(code);
                  executeVerifyTwoFactor(code);
                }}
                isLoading={isVerifyingTwoFactor}
                error={twoFactorError}
                showResend={false}
              />
            </div>

            <div className="flex items-center justify-end gap-3 pt-2">
              <button
                type="button"
                onClick={() => setTwoFactorModalOpen(false)}
                className="px-4 py-2 rounded-xl border border-[var(--border)] text-xs font-medium text-[var(--text-muted)] hover:text-[var(--text-primary)] transition-colors cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={!twoFactorSetup || twoFactorCode.length < 6 || isVerifyingTwoFactor}
                className="px-4 py-2 rounded-xl bg-[var(--accent)] hover:bg-[var(--accent-hover)] text-white text-xs font-semibold transition-colors disabled:opacity-50 flex items-center gap-1.5 cursor-pointer"
              >
                {isVerifyingTwoFactor && <Loader2 size={14} className="animate-spin" />}
                <span>Verify & activate</span>
              </button>
            </div>
          </form>
        ) : (
          <div className="space-y-4">
            <div className="text-center">
              <div className="w-12 h-12 rounded-full bg-[var(--success-tint)] text-[var(--success)] flex items-center justify-center mx-auto border border-success/20 mb-2">
                <Check size={24} strokeWidth={2.5} />
              </div>
              <h4 className="text-base font-bold text-[var(--text-primary)]">Two-factor enabled</h4>
              <p className="text-xs text-[var(--text-muted)] mt-1">
                Save these 8-character recovery codes in a password manager. Each one works once,
                and they are the only way in if you lose your phone.
              </p>
            </div>

            <div className="grid grid-cols-2 gap-2 p-3.5 rounded-xl bg-[var(--bg-hover)] border border-[var(--border)] font-mono text-xs text-center">
              {twoFactorSetup.recoveryCodes.map((code) => (
                <div key={code} className="py-1 px-2 rounded bg-[var(--bg-card)] border border-[var(--border)]">
                  {code}
                </div>
              ))}
            </div>

            <div className="flex items-center justify-between pt-2">
              <button
                type="button"
                onClick={handleDownloadRecoveryCodes}
                className="flex items-center gap-1.5 px-3 py-2 rounded-xl border border-[var(--border)] bg-[var(--bg-card)] hover:bg-[var(--bg-hover)] text-xs font-medium text-[var(--text-primary)] transition-colors cursor-pointer"
              >
                <Download size={14} />
                <span>Download codes</span>
              </button>
              <button
                type="button"
                onClick={() => setTwoFactorModalOpen(false)}
                className="px-5 py-2 rounded-xl bg-[var(--accent)] hover:bg-[var(--accent-hover)] text-white text-xs font-semibold transition-colors cursor-pointer"
              >
                Done
              </button>
            </div>
          </div>
        )}
      </Modal>

      {/* Disable 2FA Confirm Modal */}
      <Modal
        isOpen={disableTwoFactorConfirmOpen}
        onClose={() => setDisableTwoFactorConfirmOpen(false)}
        title="Disable two-factor authentication"
        maxWidth="max-w-md"
      >
        <form onSubmit={handleConfirmDisableTwoFactor} className="space-y-4">
          <p className="text-xs sm:text-sm text-[var(--text-muted)] leading-relaxed text-center">
            {useRecoveryCode
              ? 'Enter one of the 8-character recovery codes you saved when you turned on two-factor authentication. Each code works once.'
              : 'To protect your account, enter the 6-digit code from your authenticator app to turn off two-factor authentication.'}
          </p>

          <div className="py-2">
            {useRecoveryCode ? (
              <>
                <label
                  htmlFor="recoveryCodeInput"
                  className="block text-xs font-semibold text-[var(--text-primary)] mb-2.5 text-center"
                >
                  Enter a recovery code
                </label>
                <input
                  id="recoveryCodeInput"
                  type="text"
                  autoComplete="one-time-code"
                  autoCapitalize="characters"
                  spellCheck={false}
                  maxLength={9}
                  value={recoveryCodeInput}
                  onChange={(e) => {
                    // Letters and digits only, but letters are the point here —
                    // this is why a numeric-only field could not take a
                    // recovery code.
                    setRecoveryCodeInput(e.target.value.replace(/[^A-Za-z0-9]/g, '').toUpperCase());
                    if (disableTwoFactorError) setDisableTwoFactorError(null);
                  }}
                  placeholder="XXXXXXXX"
                  className="w-full px-3.5 py-2.5 rounded-xl bg-[var(--bg-hover)] border border-[var(--border)] text-center text-base font-mono tracking-[0.35em] text-[var(--text-primary)] focus:outline-none focus:border-[var(--accent)]"
                />
                {disableTwoFactorError && (
                  <p className="text-[11px] text-[var(--danger)] mt-2 text-center">{disableTwoFactorError}</p>
                )}
              </>
            ) : (
              <>
                <span className="block text-xs font-semibold text-[var(--text-primary)] mb-2.5 text-center">
                  Enter 6-digit authenticator code
                </span>
                <OtpInput
                  length={6}
                  onChange={(code) => {
                    setDisableTwoFactorCode(code);
                    if (code && disableTwoFactorError) setDisableTwoFactorError(null);
                  }}
                  onComplete={(code) => {
                    setDisableTwoFactorCode(code);
                    executeDisableTwoFactor(code);
                  }}
                  isLoading={isDisablingTwoFactor}
                  error={disableTwoFactorError}
                  showResend={false}
                />
              </>
            )}

            <button
              type="button"
              onClick={() => {
                setUseRecoveryCode((v) => !v);
                setDisableTwoFactorError(null);
                setDisableTwoFactorCode('');
                setRecoveryCodeInput('');
              }}
              className="block mx-auto mt-3 text-[11px] font-semibold text-[var(--accent)] hover:underline cursor-pointer"
            >
              {useRecoveryCode ? 'Use my authenticator app instead' : 'Use a recovery code instead'}
            </button>
          </div>

          <div className="flex items-center justify-end gap-3 pt-2">
            <button
              type="button"
              onClick={() => setDisableTwoFactorConfirmOpen(false)}
              className="px-4 py-2 rounded-xl border border-[var(--border)] text-xs font-medium text-[var(--text-muted)] hover:text-[var(--text-primary)] transition-colors cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={
                isDisablingTwoFactor
                || (useRecoveryCode
                  ? recoveryCodeInput.length < LIMITS.RECOVERY_CODE_LENGTH
                  : disableTwoFactorCode.length < 6)
              }
              className="px-4 py-2 rounded-xl bg-[var(--danger)] hover:brightness-90 text-white text-xs font-semibold transition-colors disabled:opacity-50 flex items-center gap-1.5 cursor-pointer"
            >
              {isDisablingTwoFactor && <Loader2 size={14} className="animate-spin" />}
              <span>Disable 2FA</span>
            </button>
          </div>
        </form>
      </Modal>

      {/* Export Dialog — same proof as deletion (SET-14): the archive holds everything */}
      <DangerConfirmDialog
        isOpen={exportModalOpen}
        onClose={() => setExportModalOpen(false)}
        title="Export my data"
        body="The archive holds everything we store about you, so we check it is you first."
        confirmLabel="Download"
        tone="neutral"
        challenges={availableDangerChallenges(user, settings)}
        email={user.email || ''}
        onRequestCode={sendProofCode}
        onConfirm={handleExportData}
        isBusy={isExportingData}
        error={exportError}
      />

      {/* Delete Account Dialog — the challenge depends on how this account signs in */}
      <DangerConfirmDialog
        isOpen={deleteModalOpen}
        onClose={() => setDeleteModalOpen(false)}
        title="Delete account permanently"
        body="This will permanently delete your account and remove your membership from all groups. Groups you lead pass to their earliest-joined member, and a group with no one else left is deleted. Messages you already sent stay, attributed to a deleted account."
        confirmLabel="Delete account"
        challenges={availableDangerChallenges(user, settings)}
        email={user.email || ''}
        onRequestCode={sendProofCode}
        onConfirm={handleDeleteAccount}
        isBusy={isDeleting}
        error={deleteError}
      />
    </div>
  );
}
