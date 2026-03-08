/**
 * Pruuf WebhookManager — fire-and-forget POST notifications
 */

import { PruufConfig, WebhookEvent, Outcome, EvidenceRow } from './types.js';

export interface WebhookPayload {
  event: WebhookEvent;
  timestamp: string;
  outcome?: Partial<Outcome>;
  evidence?: Partial<EvidenceRow>;
  message?: string;
}

export class WebhookManager {
  private config: PruufConfig;

  constructor(config: PruufConfig) {
    this.config = config;
  }

  fire(event: WebhookEvent, payload: Partial<WebhookPayload>): void {
    const webhooks = this.config.webhooks;
    if (!webhooks || webhooks.length === 0) return;

    const fullPayload: WebhookPayload = {
      event,
      timestamp: new Date().toISOString(),
      ...payload,
    };

    for (const wh of webhooks) {
      if (!wh.events.includes(event)) continue;

      const headers: Record<string, string> = {
        'Content-Type': 'application/json',
        ...wh.headers,
      };

      fetch(wh.url, {
        method: 'POST',
        headers,
        body: JSON.stringify(fullPayload),
      }).catch(() => {
        // fire-and-forget: silently ignore errors
      });
    }
  }
}
