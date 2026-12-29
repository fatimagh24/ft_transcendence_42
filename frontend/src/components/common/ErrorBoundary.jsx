import { Component } from 'react';
import ErrorState from './ErrorState';

/**
 * Catches a render crash in the view below it and shows ErrorState with a
 * Retry instead of a white page (SH-15). Retry re-mounts the children; the
 * route key App.jsx passes resets it on navigation. Class component because
 * React has no hook for componentDidCatch.
 */
// A page's code that could not be downloaded (no connection, or a new deploy
// removed the old file). React and the browser both keep that failure, so
// only a reload of the page can fetch it again.
const isLoadError = (error) =>
  /dynamically imported module|Importing a module script failed/i.test(error?.message || '');

export default class ErrorBoundary extends Component {
  state = { error: null };

  static getDerivedStateFromError(error) {
    return { error };
  }

  componentDidCatch(error, info) {
    if (isLoadError(error)) return; // the browser already logged the failed download
    console.error('Render crash', error, info?.componentStack);
  }

  componentDidUpdate(prevProps) {
    if (this.state.error && prevProps.resetKey !== this.props.resetKey) {
      this.setState({ error: null });
    }
  }

  render() {
    if (this.state.error) {
      const notLoaded = isLoadError(this.state.error);
      return (
        <div className="min-h-[100dvh] bg-[var(--bg-page)] flex items-center justify-center p-6">
          <div className="w-full max-w-md">
            <ErrorState
              error={notLoaded ? { message: 'Check your connection, then try again.' } : this.state.error}
              title={notLoaded ? 'This page could not load' : 'This page crashed'}
              onRetry={() => (notLoaded ? window.location.reload() : this.setState({ error: null }))}
            />
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}
