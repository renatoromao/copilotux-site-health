import * as React from 'react';
import { createRoot, type Root } from 'react-dom/client';

import {
  BaseCopilotComponent,
  createCopilotTextContent,
  type ISPHostAcknowledgedResult
} from '@microsoft/sp-copilot-component';
import { SPHttpClient, type MSGraphClientV3, type SPHttpClientResponse } from '@microsoft/sp-http';

import SiteHealth from './components/SiteHealth';
import type { IHostActions, IServices, ISiteHealthProps } from './components/ISiteHealthProps';
import type { ISiteHealthCopilotComponentProperties } from './SiteHealthCopilotComponentProperties';
import { ActionService } from './services/ActionService';
import { GraphService, type IGraphTransport } from './services/GraphService';
import { ScanEngine } from './services/ScanEngine';
import { SiteService } from './services/SiteService';
import { SpRestService, type SpGet } from './services/SpRestService';
import { normalizeProps } from './services/normalizeProps';

import * as strings from 'SiteHealthCopilotComponentStrings';

/**
 * Copilot Site Health: a health check for SharePoint sites, rendered inside
 * Microsoft 365 Copilot.
 *
 * - The agent sends structured props (scope, site, checks, minStatus, layout).
 * - The component resolves the sites and runs the checks with Microsoft Graph
 *   and SharePoint REST as the signed-in user (brokered SSO), scores each
 *   site and lists the issues.
 * - Writes (add owner, stop sharing) run only from a confirmation dialog.
 */
export default class SiteHealthCopilotComponent extends BaseCopilotComponent<ISiteHealthCopilotComponentProperties> {
  private _root: Root | undefined;
  private _services: IServices | undefined;
  private _host: IHostActions | undefined;
  private _graphClient: Promise<MSGraphClientV3> | undefined;
  private _lastHeight: number = 0;
  private _lastMode: string | undefined;

  /**
   * The framework's auto-resize can keep the first (loading) height and cut
   * the inline content off. Ask the host for the content's real height
   * whenever it changes, in inline mode only.
   */
  private _onContentHeightChange = (height: number): void => {
    if ((this.hostContext.displayMode ?? 'inline') !== 'inline' || height <= 0 || Math.abs(height - this._lastHeight) < 2) {
      return;
    }
    this._lastHeight = height;
    const maxHeight: number | undefined = this.hostContext.containerDimensions?.maxHeight;
    const width: number =
      Math.ceil(this.context.domElement.getBoundingClientRect().width) || this.hostContext.containerDimensions?.width || 0;
    this.requestSizeChangeAsync(width, maxHeight ? Math.min(height, maxHeight) : height).catch(() => undefined);
  };

  /** Created lazily and reused; a failed creation is retried on the next call. */
  private _getGraphClient(): Promise<MSGraphClientV3> {
    if (!this._graphClient) {
      const pending: Promise<MSGraphClientV3> = this.context.msGraphClientFactory.getClient('3');
      this._graphClient = pending;
      pending.catch(() => {
        if (this._graphClient === pending) {
          this._graphClient = undefined;
        }
      });
    }
    return this._graphClient;
  }

  private _createSpRest(): SpRestService | undefined {
    const client: SPHttpClient | undefined = this.context.spHttpClient;
    if (!client) {
      return undefined;
    }
    const get: SpGet = async (url: string) => {
      const response: SPHttpClientResponse = await client.get(url, SPHttpClient.configurations.v1, {
        headers: { Accept: 'application/json;odata=nometadata' }
      });
      if (!response.ok) {
        throw Object.assign(new Error(`SharePoint REST returned ${response.status}`), { statusCode: response.status });
      }
      return response.json();
    };
    return new SpRestService(get);
  }

  protected async onInit(): Promise<void> {
    const transport: IGraphTransport = {
      get: async (path) => (await this._getGraphClient()).api(path).version('v1.0').get(),
      post: async (path, body) => (await this._getGraphClient()).api(path).version('v1.0').post(body),
      delete: async (path) => (await this._getGraphClient()).api(path).version('v1.0').delete()
    };
    const graph: GraphService = new GraphService(transport);
    const sp: SpRestService | undefined = this._createSpRest();
    const sites: SiteService = new SiteService(graph, sp);
    const actions: ActionService = new ActionService(graph);
    this._services = { sites, actions, engine: new ScanEngine({ graph, sites, actions, sp }) };

    const bridge = this.context.copilotBridge;
    const win: Window | null = this.context.domElement.ownerDocument.defaultView;
    this._host = {
      requestFullScreen: async () => {
        // The host decides; state follows hostContext.displayMode on the next render.
        await this.requestDisplayModeAsync('fullscreen');
      },
      openLink: async (url: string) => {
        let result: ISPHostAcknowledgedResult | undefined;
        try {
          result = await bridge.openLinkAsync(url);
        } catch {
          result = { isError: true };
        }
        if (result?.isError) {
          win?.open(url, '_blank', 'noopener,noreferrer');
        }
      },
      sendFollowUp: async (text: string) => {
        const result: ISPHostAcknowledgedResult = await bridge.sendFollowUpMessageAsync([createCopilotTextContent(text)]);
        return !result?.isError;
      },
      updateModelContext: async (text: string) => {
        await bridge.updateModelContextAsync({ content: [createCopilotTextContent(text)] });
      }
    };
  }

  protected render(): void {
    if (!this._services || !this._host) {
      return;
    }
    const hostContext = this.hostContext;
    if (hostContext.displayMode !== this._lastMode) {
      // New display mode: the host may have reset the frame size, so report again.
      this._lastMode = hostContext.displayMode;
      this._lastHeight = 0;
    }
    const props: ISiteHealthProps = {
      healthProps: normalizeProps(this.properties),
      services: this._services,
      displayMode: hostContext.displayMode ?? 'inline',
      canGoFullScreen: (hostContext.availableDisplayModes ?? ['inline', 'fullscreen']).indexOf('fullscreen') !== -1,
      theme: hostContext.theme,
      host: this._host,
      targetDocument: this.context.domElement.ownerDocument,
      strings,
      locale: this.context.pageContext?.cultureInfo?.currentUICultureName || 'en-US',
      onContentHeightChange: this._onContentHeightChange
    };

    if (!this._root) {
      this._root = createRoot(this.context.domElement);
    }
    this._root.render(React.createElement(SiteHealth, props));
  }

  protected async onTeardown(): Promise<void> {
    this._root?.unmount();
    this._root = undefined;
  }
}
