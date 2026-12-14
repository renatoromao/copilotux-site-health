import * as React from 'react';
import {
  FluentProvider,
  IdPrefixProvider,
  RendererProvider,
  Toast,
  ToastTitle,
  Toaster,
  createDOMRenderer,
  makeStyles,
  useId,
  useToastController,
  webDarkTheme,
  webLightTheme,
  type GriffelRenderer
} from '@fluentui/react-components';

import type { ICheckResult, IEvidenceItem, ISiteReport } from '../models/types';
import { format } from '../services/format';
import { AddOwnerDialog, StopSharingDialog } from './ActionDialogs';
import { ErrorBoundary } from './ErrorBoundary';
import { FullScreenReport } from './FullScreenReport';
import type { ISiteHealthProps } from './ISiteHealthProps';
import { InlineView } from './InlineView';
import { SiteDetail } from './SiteDetail';
import { SiteHealthContext, type ISiteHealthContext } from './SiteHealthContext';
import { copyText } from './clipboard';
import { checkName, resultText, statusLabel } from './labels';
import { describeReports } from './modelContext';
import { visuallyHidden } from './sharedStyles';
import { useScan } from './useScan';

const useStyles = makeStyles({ live: visuallyHidden });

type Pending = { type: 'detail'; siteId: string } | { type: 'addOwner'; siteId: string } | { type: 'stopSharing'; siteId: string; item: IEvidenceItem };

/**
 * Actions asked for inline that wait for full screen. Kept outside React,
 * keyed by the agent's props, because the host may remount the component
 * when the display mode changes.
 */
const pendingActions: Map<string, Pending> = new Map();

/**
 * Holds the scan and the UI state. Keyed by the agent's props in SiteHealth,
 * so a new agent call starts fresh while host re-renders (theme, display mode)
 * keep the scan and whatever the user opened.
 */
function SiteHealthExperience(p: ISiteHealthProps): React.ReactElement {
  const { healthProps, services, host, strings: s, locale } = p;
  const propsKey: string = JSON.stringify(healthProps);
  const isFullScreen: boolean = p.displayMode === 'fullscreen';
  const doc: Document = p.targetDocument ?? document;
  const scan = useScan(services, healthProps);
  const { state } = scan;

  const styles = useStyles();
  const toasterId: string = useId('toaster');
  const { dispatchToast } = useToastController(toasterId);
  // Mirrors each toast into a live region, so confirmations like "Link copied" are announced
  // even where the toaster's own announcer isn't wired up.
  const [announcement, setAnnouncement] = React.useState<string>('');
  const toast = React.useCallback(
    (text: string, intent: 'success' | 'error' | 'info' = 'success') => {
      setAnnouncement(text);
      dispatchToast(
        <Toast>
          <ToastTitle>{text}</ToastTitle>
        </Toast>,
        { intent, timeout: 4000 }
      );
    },
    [dispatchToast]
  );

  const [detailId, setDetailId] = React.useState<string | undefined>(undefined);
  const [ownerId, setOwnerId] = React.useState<string | undefined>(undefined);
  const [sharing, setSharing] = React.useState<{ siteId: string; item: IEvidenceItem } | undefined>(undefined);

  const apply = React.useCallback((action: Pending) => {
    if (action.type === 'detail') {
      setDetailId(action.siteId);
    } else if (action.type === 'addOwner') {
      setOwnerId(action.siteId);
    } else {
      setSharing({ siteId: action.siteId, item: action.item });
    }
  }, []);

  /** Detail panels and dialogs need room: ask for full screen first when inline. */
  const run = React.useCallback(
    (action: Pending) => {
      if (isFullScreen || !p.canGoFullScreen) {
        apply(action);
        return;
      }
      pendingActions.set(propsKey, action);
      host.requestFullScreen().catch(() => {
        pendingActions.delete(propsKey);
        apply(action);
      });
    },
    [isFullScreen, p.canGoFullScreen, apply, host, propsKey]
  );

  // Once in full screen (same instance or a remount), run what was asked for inline.
  React.useEffect(() => {
    const action: Pending | undefined = pendingActions.get(propsKey);
    if (isFullScreen && action) {
      pendingActions.delete(propsKey);
      apply(action);
    }
  }, [isFullScreen, propsKey, apply]);

  // Tell Copilot what is on screen once the scan (or a re-check) settles.
  React.useEffect(() => {
    if ((state.phase === 'done' || state.phase === 'scanning') && state.reports.length > 0 && state.reports.every((r) => r.complete)) {
      host.updateModelContext(describeReports(healthProps, state.reports, s, locale)).catch(() => undefined);
    }
  }, [state.phase, state.scannedAt]);

  const reportById = (id: string | undefined): ISiteReport | undefined => (id ? state.reports.find((r) => r.site.id === id) : undefined);

  const ctx: ISiteHealthContext = {
    strings: s,
    locale,
    host,
    services,
    targetDocument: doc,
    isFullScreen,
    rechecking: state.rechecking,
    openDetail: (siteId) => run({ type: 'detail', siteId }),
    addOwner: (report) => run({ type: 'addOwner', siteId: report.site.id }),
    stopSharing: (report, item) => run({ type: 'stopSharing', siteId: report.site.id, item }),
    explain: (report: ISiteReport, result?: ICheckResult) => {
      const text: string = result
        ? format(s.ExplainIssuePrompt, report.site.title, checkName(result.check, s), resultText(result, s, locale))
        : format(s.ExplainSitePrompt, report.site.title, report.score ?? '—', statusLabel(report.status, s));
      host
        .sendFollowUp(text)
        .then((ok) => !ok && toast(s.FollowUpFailed, 'error'))
        .catch(() => toast(s.FollowUpFailed, 'error'));
    },
    copyLink: (url) => {
      copyText(url, doc)
        .then((ok) => toast(ok ? s.LinkCopied : s.CopyFailed, ok ? 'success' : 'error'))
        .catch(() => toast(s.CopyFailed, 'error'));
    },
    recheck: scan.recheck
  };

  const onDone = (siteId: string, message: string): void => {
    setOwnerId(undefined);
    setSharing(undefined);
    toast(message, 'success');
    scan.recheck(siteId);
  };

  const sharingReport: ISiteReport | undefined = reportById(sharing?.siteId);

  return (
    <SiteHealthContext.Provider value={ctx}>
      {isFullScreen ? (
        <FullScreenReport props={healthProps} scan={scan} />
      ) : (
        <InlineView props={healthProps} scan={scan} canGoFullScreen={p.canGoFullScreen} onOpenFull={() => host.requestFullScreen().catch(() => undefined)} />
      )}
      <SiteDetail report={reportById(detailId)} checks={healthProps.checks} onClose={() => setDetailId(undefined)} />
      <AddOwnerDialog report={reportById(ownerId)} onClose={() => setOwnerId(undefined)} onDone={onDone} />
      <StopSharingDialog
        target={sharingReport && sharing ? { report: sharingReport, item: sharing.item } : undefined}
        onClose={() => setSharing(undefined)}
        onDone={onDone}
      />
      <Toaster toasterId={toasterId} position="bottom" />
      <div className={styles.live} role="status" aria-live="polite">
        {announcement}
      </div>
    </SiteHealthContext.Provider>
  );
}

const renderers: WeakMap<Document, GriffelRenderer> = new WeakMap();

function rendererFor(doc: Document): GriffelRenderer {
  let renderer: GriffelRenderer | undefined = renderers.get(doc);
  if (!renderer) {
    renderer = createDOMRenderer(doc);
    renderers.set(doc, renderer);
  }
  return renderer;
}

/** Reports the element's height through the callback whenever it changes. */
function useContentHeight(ref: React.RefObject<HTMLDivElement>, doc: Document, onChange: ((height: number) => void) | undefined): void {
  React.useEffect(() => {
    const element: HTMLDivElement | null = ref.current;
    const Observer: typeof ResizeObserver | undefined = (doc.defaultView as (Window & typeof globalThis) | null)?.ResizeObserver;
    if (!element || !onChange || !Observer) {
      return undefined;
    }
    const report = (): void => onChange(Math.ceil(element.getBoundingClientRect().height));
    const observer: ResizeObserver = new Observer(report);
    observer.observe(element);
    report();
    return () => observer.disconnect();
  }, [ref, doc, onChange]);
}

export default function SiteHealth(props: ISiteHealthProps): React.ReactElement {
  const doc: Document = props.targetDocument ?? document;
  const key: string = JSON.stringify(props.healthProps);
  const contentRef = React.useRef<HTMLDivElement>(null);
  useContentHeight(contentRef, doc, props.onContentHeightChange);
  return (
    <RendererProvider renderer={rendererFor(doc)} targetDocument={doc}>
      <IdPrefixProvider value="site-health-">
        <FluentProvider
          theme={props.theme === 'dark' ? webDarkTheme : webLightTheme}
          targetDocument={doc}
          style={{ minHeight: '100%', flexGrow: 1, display: 'flex', flexDirection: 'column', backgroundColor: 'transparent' }}
        >
          {/* Measured wrapper: no min-height, so its height is the content's real height. */}
          <div
            ref={contentRef}
            style={props.displayMode === 'fullscreen' ? { display: 'flex', flexDirection: 'column', flexGrow: 1, minHeight: 0 } : { display: 'flow-root' }}
          >
            <ErrorBoundary key={key} title={props.strings.ErrorTitle} message={props.strings.ErrorGeneric}>
              <SiteHealthExperience {...props} />
            </ErrorBoundary>
          </div>
        </FluentProvider>
      </IdPrefixProvider>
    </RendererProvider>
  );
}
