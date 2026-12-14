import * as React from 'react';
import { MessageBar, MessageBarBody, MessageBarTitle } from '@fluentui/react-components';

/** Shows a message instead of a blank frame if rendering fails. */
export class ErrorBoundary extends React.Component<{ title: string; message: string; children?: React.ReactNode }, { failed: boolean }> {
  public state: { failed: boolean } = { failed: false };

  public static getDerivedStateFromError(): { failed: boolean } {
    return { failed: true };
  }

  public componentDidCatch(error: unknown): void {
    console.error('[Copilot Site Health]', error);
  }

  public render(): React.ReactNode {
    if (this.state.failed) {
      return (
        <MessageBar intent="error" layout="multiline">
          <MessageBarBody>
            <MessageBarTitle>{this.props.title}</MessageBarTitle>
            {this.props.message}
          </MessageBarBody>
        </MessageBar>
      );
    }
    return this.props.children;
  }
}
