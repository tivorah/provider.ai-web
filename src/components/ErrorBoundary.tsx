import { Component, type ErrorInfo, type ReactNode } from "react";
import { reportCrash } from "../ops/crashReports";

/**
 * Keeps a fault on one screen from blanking the whole app. The rest of the workspace (sidebar, top bar)
 * stays usable, and the person can retry or go somewhere else.
 */
export class ErrorBoundary extends Component<{ children: ReactNode; resetKey?: string }, { failed: boolean }> {
  state = { failed: false };
  static getDerivedStateFromError() { return { failed: true }; }
  componentDidCatch(error: Error, info: ErrorInfo) { console.error("Screen failed to render", error, info.componentStack); reportCrash(error); }
  // Moving to another screen clears the fault.
  componentDidUpdate(previous: { resetKey?: string }) { if (this.state.failed && previous.resetKey !== this.props.resetKey) this.setState({ failed: false }); }
  render() {
    if (!this.state.failed) return this.props.children;
    return (
      <section className="page grid w-full place-items-center px-6 py-24 text-center" role="alert">
        <div className="grid max-w-[460px] justify-items-center gap-3">
          <strong className="text-[20px] font-semibold text-ink">This screen ran into a problem</strong>
          <p className="m-0 text-[14.5px] leading-6 text-muted">Nothing you entered elsewhere has been lost. Try again, or open another screen from the menu.</p>
          <div className="mt-2 flex gap-2"><button className="primary-button" onClick={() => this.setState({ failed: false })}>Try again</button><button className="secondary-button" onClick={() => window.location.reload()}>Reload the app</button></div>
        </div>
      </section>
    );
  }
}
