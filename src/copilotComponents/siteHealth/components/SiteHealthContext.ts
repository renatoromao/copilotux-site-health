import * as React from 'react';

import type { ICheckResult, IEvidenceItem, ISiteReport } from '../models/types';
import type { IHostActions, IServices, IStrings } from './ISiteHealthProps';

/** What deep components need, without prop drilling. */
export interface ISiteHealthContext {
  strings: IStrings;
  locale: string;
  host: IHostActions;
  services: IServices;
  targetDocument: Document;
  isFullScreen: boolean;
  /** Opens the site detail panel (asks for full screen first when inline). */
  openDetail(siteId: string): void;
  /** Starts the guarded "add owner" flow. */
  addOwner(report: ISiteReport): void;
  /** Starts the guarded "stop sharing" flow for one file. */
  stopSharing(report: ISiteReport, item: IEvidenceItem): void;
  /** Sends a follow-up asking Copilot to explain the site or one issue. */
  explain(report: ISiteReport, result?: ICheckResult): void;
  copyLink(url: string): void;
  recheck(siteId: string): void;
  rechecking: string[];
}

export const SiteHealthContext: React.Context<ISiteHealthContext | undefined> = React.createContext<ISiteHealthContext | undefined>(undefined);

export function useSiteHealth(): ISiteHealthContext {
  const ctx: ISiteHealthContext | undefined = React.useContext(SiteHealthContext);
  if (!ctx) {
    throw new Error('SiteHealthContext missing');
  }
  return ctx;
}
