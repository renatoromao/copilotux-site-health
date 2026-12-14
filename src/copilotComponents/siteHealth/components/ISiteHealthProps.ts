import type { SPCopilotDisplayMode, SPCopilotTheme } from '@microsoft/sp-copilot-component';

import type { INormalizedProps } from '../models/types';
import type { ActionService } from '../services/ActionService';
import type { ScanEngine } from '../services/ScanEngine';
import type { SiteService } from '../services/SiteService';

export type IStrings = ISiteHealthCopilotComponentStrings;

/** Host operations, wired to the Copilot bridge by the component class. */
export interface IHostActions {
  /** Asks the host to switch to full screen. The host decides. */
  requestFullScreen(): Promise<void>;
  /** Opens a URL through the host (falls back to window.open). */
  openLink(url: string): Promise<void>;
  /** Sends a message to the conversation on the user's behalf. Resolves false when the host refuses. */
  sendFollowUp(text: string): Promise<boolean>;
  /** Tells Copilot what is on screen, so the user can say "explain the first one". */
  updateModelContext(text: string): Promise<void>;
}

export interface IServices {
  sites: SiteService;
  engine: ScanEngine;
  actions: ActionService;
}

export interface ISiteHealthProps {
  /** Validated tool arguments from the agent. */
  healthProps: INormalizedProps;
  services: IServices;
  displayMode: SPCopilotDisplayMode;
  /** True when the host advertises full screen. */
  canGoFullScreen: boolean;
  theme: SPCopilotTheme | undefined;
  host: IHostActions;
  /** The iframe document, where Fluent styles must be injected. */
  targetDocument: Document | undefined;
  strings: IStrings;
  /** UI culture, e.g. "en-US", for numbers and dates. */
  locale: string;
  /** Called with the rendered content height whenever it changes (inline frame sizing). */
  onContentHeightChange?: (height: number) => void;
}
