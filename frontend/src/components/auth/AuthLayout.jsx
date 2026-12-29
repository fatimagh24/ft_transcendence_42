import React from 'react';
import { ArrowLeft } from 'lucide-react';
import useMediaQuery from '../../utils/useMediaQuery';

/**
 * Formats a headline string across up to 3 lines.
 */
function renderHeadline(headline) {
  if (!headline) return null;

  if (typeof headline !== 'string') return headline;

  if (headline.includes('\n')) {
    const lines = headline.split('\n');
    return lines.map((line, idx) => (
      <React.Fragment key={idx}>
        {line.toUpperCase()}
        {idx < lines.length - 1 && <br />}
      </React.Fragment>
    ));
  }

  const normalized = headline.trim().toUpperCase();
  if (normalized === 'GET EVERYTHING YOU WANT') {
    return (
      <>
        GET <br />
        EVERYTHING <br />
        YOU WANT
      </>
    );
  }

  if (normalized === 'JOIN THE NEXT GENERATION') {
    return (
      <>
        JOIN <br />
        THE NEXT <br />
        GENERATION
      </>
    );
  }

  // General fallback for up to 3 lines
  const words = normalized.split(/\s+/);
  if (words.length <= 3) {
    return words.map((w, idx) => (
      <React.Fragment key={idx}>
        {w}
        {idx < words.length - 1 && <br />}
      </React.Fragment>
    ));
  }

  // Split into 3 chunks
  const chunk1 = words[0];
  const chunk2 = words.slice(1, -1).join(' ');
  const chunk3 = words[words.length - 1];
  return (
    <>
      {chunk1} <br />
      {chunk2} <br />
      {chunk3}
    </>
  );
}

// The right half is `hidden` below lg, but an `<img>` inside display:none
// still downloads, so it mounts only on a wide viewport. The panel's token
// background shows until the image lands.
const WIDE = '(min-width: 1024px)';
const HeroBackground = React.memo(function HeroBackground() {
  const wide = useMediaQuery(WIDE);
  if (!wide) return null;
  return (
    <div className="absolute inset-0 z-0 overflow-hidden pointer-events-none">
      <img
        src="/assets/auth-banner.webp"
        alt=""
        className="w-full h-full object-cover object-center"
      />
    </div>
  );
});

/**
 * Shared AuthLayout component matching existing design language.
 */
export default function AuthLayout({
  heroHeadline,
  title,
  subtitle,
  children,
  footer,
  onBack,
}) {
  return (
    <div className="min-h-[100dvh] w-full flex flex-col lg:flex-row bg-[var(--bg-page)] font-sans selection:bg-[var(--accent)] selection:text-[var(--btn-primary-text)]">
      {/* ========================================================================= */}
      {/* LEFT HALF: FORM PANEL ON CREAM BACKGROUND */}
      {/* ========================================================================= */}
      {/* dvh, not vh: the phone URL bar shrinks the viewport, and with `vh` the
          last rows ("Don't have an account?", the legal line) sat underneath the
          browser chrome with no way to scroll to them. The extra bottom padding
          clears the gesture bar. */}
      <div className="w-full lg:w-1/2 min-h-[100dvh] lg:h-screen bg-[var(--bg-card)] text-[var(--text-primary)] border-r border-[var(--border)] px-6 sm:px-10 lg:px-12 py-5 sm:py-6 pb-[max(2rem,calc(env(safe-area-inset-bottom)+2rem))] lg:pb-6 flex flex-col justify-between relative overflow-y-auto font-sans">
        {/* Optional Back Arrow */}
        {onBack && (
          <button
            type="button"
            onClick={onBack}
            aria-label="Go back"
            className="absolute top-5 left-5 sm:top-6 sm:left-8 p-1.5 rounded-lg text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-hover)] transition-all focus:outline-none focus:ring-2 focus:ring-[var(--accent)] cursor-pointer"
          >
            <ArrowLeft size={20} />
          </button>
        )}

        {/* Halaqa Logo centered at top */}
        <div className="flex items-center justify-center gap-3 mb-3 sm:mb-5 shrink-0">
          <img
            src="/assets/logo-blue.webp"
            alt="Halaqa Logo"
            className="w-10 h-10 sm:w-11 sm:h-11 object-contain drop-shadow-sm"
            onError={(e) => {
              e.currentTarget.style.display = 'none';
              if (e.currentTarget.nextSibling) {
                e.currentTarget.nextSibling.style.display = 'flex';
              }
            }}
          />
          <div className="w-8 h-8 sm:w-9 sm:h-9 rounded-xl bg-gradient-to-tr from-[var(--brand-logo-start)] to-[var(--brand-logo-end)] items-center justify-center text-[var(--btn-primary-text)] hidden text-sm font-bold">
            H
          </div>
          <span className="font-bricolage font-extrabold text-xl sm:text-2xl text-[var(--text-primary)] tracking-tight">
            Halaqa
          </span>
        </div>

        {/* Form Body with Title & Subtitle */}
        <div className="space-y-4 sm:space-y-5 max-w-sm sm:max-w-md mx-auto w-full my-auto animate-in fade-in py-2">
          {(title || subtitle) && (
            <div className="text-center space-y-1 mb-5 sm:mb-6">
              {title && (
                <h3 className="font-bricolage text-3xl sm:text-4xl font-extrabold text-[var(--text-primary)] tracking-tight">
                  {title}
                </h3>
              )}
              {/* break-words: an email address has no spaces to wrap at, so
                  without it the subtitle runs off the panel. */}
              {subtitle && (
                <p className="text-xs sm:text-sm text-[var(--text-muted)] font-normal break-words">
                  {subtitle}
                </p>
              )}
            </div>
          )}

          {children}
        </div>

        {/* Footer / hairline rule */}
        {footer ? (
          <div className="pt-3 sm:pt-4 border-t border-[var(--border)] text-center text-xs text-[var(--text-muted)] font-sans shrink-0">
            {footer}
          </div>
        ) : (
          <div className="h-6 shrink-0" />
        )}
      </div>

      {/* ========================================================================= */}
      {/* RIGHT HALF: FULL-BLEED VIDEO WITH HERO HEADLINE */}
      {/* ========================================================================= */}
      <div className="hidden lg:flex lg:w-1/2 min-h-[100dvh] relative flex-col justify-end p-8 sm:p-12 lg:p-16 xl:p-20 pb-12 sm:pb-16 lg:pb-20 overflow-hidden select-none bg-[var(--media-bg)]">
        {/* Full-bleed Responsive Media Container */}
        <HeroBackground />

        {/* Large uppercase white headline at bottom-left */}
        <div className="relative z-10">
          <h2 className="font-bricolage text-4xl sm:text-5xl lg:text-[58px] font-black uppercase leading-[1.08] text-[var(--media-text)] tracking-tight drop-shadow-[0_4px_18px_rgba(13,12,10,0.85)]">
            {renderHeadline(heroHeadline)}
          </h2>
        </div>
      </div>
    </div>
  );
}
