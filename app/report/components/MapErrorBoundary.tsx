"use client";

import { Component, type ReactNode } from "react";

type Props = { children: ReactNode };
type State = { hasError: boolean };

/**
 * Catch map render failures so the screening report still shows.
 * Show a short fallback instead of a blank box.
 */
export class MapErrorBoundary extends Component<Props, State> {
  state: State = { hasError: false };

  static getDerivedStateFromError(): State {
    return { hasError: true };
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="flex h-full min-h-[280px] items-center justify-center bg-background/50 px-4 text-center text-xs text-muted">
          Map could not be loaded in this browser. Findings and outcome above
          are unaffected.
        </div>
      );
    }
    return this.props.children;
  }
}
