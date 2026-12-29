import { goBack, goTo } from '../../utils/navigate';
import { BackButton } from '../groups/GroupHeaderBar';
import { version } from '../../../package.json';

/**
 * The frame of the Privacy Policy and the Terms of Service: a header with Back and a link to
 * the other page, the title and intro, the sections (`children`) and the footer.
 * `other` is { label, path, onNavigate } of the other page.
 */
export default function LegalPage({ title, intro, other, onBack, isAuthenticated = false, children }) {
  // App.jsx always passes onBack; the fallback only serves a bare mount.
  const handleBack = () => (onBack ? onBack() : goBack(isAuthenticated ? '/' : '/login'));
  // "Return to App" is not Back: it always lands on the Settings section that
  // links here, however many legal pages were read in between.
  const handleReturn = () => (isAuthenticated ? goTo('/settings/support') : handleBack());

  const handleGoOther = (e) => {
    e.preventDefault();
    if (other.onNavigate) {
      other.onNavigate();
    } else {
      goTo(other.path);
    }
  };

  return (
    <div className="min-h-screen bg-[var(--bg-page)] text-[var(--text-primary)] transition-colors duration-200">
      {/* Top Header */}
      <header className="sticky top-0 z-40 w-full backdrop-blur-md bg-[rgb(var(--bg-page-rgb)/0.9)] border-b border-[var(--border)] transition-colors">
        <div className="max-w-4xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-4">
          <div className="flex items-center gap-4">
            <BackButton onClick={handleBack} />
            <span className="font-bricolage font-extrabold text-lg tracking-tight text-[var(--text-primary)]">
              Halaqa
            </span>
          </div>

          <div>
            <a
              href={other.path}
              onClick={handleGoOther}
              className="text-xs font-semibold text-[var(--accent)] hover:underline transition-colors px-2 py-1"
            >
              {other.label}
            </a>
          </div>
        </div>
      </header>

      {/* Main Content: Unified Clean Container */}
      <main className="max-w-4xl mx-auto px-4 sm:px-6 py-8 sm:py-12">
        <div className="bg-[var(--bg-card)] border border-[var(--border)] rounded-2xl sm:rounded-3xl p-6 sm:p-12 shadow-xs">
          {/* Document Header */}
          <div className="mb-8">
            <h1 className="font-bricolage text-3xl sm:text-4xl font-extrabold tracking-tight text-[var(--text-primary)] mb-3">
              {title}
            </h1>
            <p className="text-sm sm:text-base text-[var(--text-muted)] leading-relaxed max-w-2xl">{intro}</p>
            <div className="mt-4 flex items-center gap-3 text-xs text-[var(--text-muted)]">
              <span>Effective: December 2026</span>
              <span>·</span>
              <span>Version {version}</span>
            </div>
          </div>

          <div className="border-t border-[var(--border)] pt-8 space-y-10">{children}</div>

          {/* Container Footer */}
          <div className="mt-12 pt-8 border-t border-[var(--border)] flex flex-col sm:flex-row items-center justify-between gap-4 text-xs text-[var(--text-muted)]">
            <p>© 2026 Halaqa · a 42 Amman student project</p>
            <div className="flex items-center gap-4">
              <a
                href={other.path}
                onClick={handleGoOther}
                className="text-[var(--accent)] font-medium hover:underline transition-colors"
              >
                {other.label}
              </a>
              <span className="text-[var(--border-strong)]">·</span>
              <button
                type="button"
                onClick={handleReturn}
                className="text-[var(--accent)] font-medium hover:underline transition-colors cursor-pointer"
              >
                {isAuthenticated ? 'Return to App' : 'Return to Login'}
              </button>
            </div>
          </div>
        </div>
      </main>
    </div>
  );
}

/** One numbered section of a legal page. */
export function Section({ title, children }) {
  return (
    <section className="space-y-3">
      <h2 className="font-bricolage text-lg sm:text-xl font-bold text-[var(--text-primary)]">{title}</h2>
      {children}
    </section>
  );
}

export const Text = ({ children }) => <p className="text-sm text-[var(--text-muted)] leading-relaxed">{children}</p>;

export const Points = ({ children }) => (
  <ul className="space-y-2.5 list-disc list-outside pl-5 text-sm text-[var(--text-muted)] leading-relaxed">{children}</ul>
);
