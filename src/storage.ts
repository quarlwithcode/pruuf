import { readFile, writeFile, mkdir } from 'fs/promises';
import { existsSync } from 'fs';
import { join } from 'path';
import { Portfolio, Outcome, PortfolioQuery } from './types.js';
import { randomUUID } from 'crypto';

export class PortfolioStorage {
  private dataDir: string;
  private portfolio: Portfolio | null = null;
  private agentId: string;

  constructor(dataDir: string, agentId: string) {
    this.dataDir = dataDir;
    this.agentId = agentId;
  }

  private get portfolioPath(): string {
    return join(this.dataDir, `${this.agentId}.json`);
  }

  // Initialize or load portfolio
  async init(): Promise<void> {
    if (!existsSync(this.dataDir)) {
      await mkdir(this.dataDir, { recursive: true });
    }

    if (existsSync(this.portfolioPath)) {
      const content = await readFile(this.portfolioPath, 'utf-8');
      this.portfolio = JSON.parse(content);
    } else {
      this.portfolio = {
        agentId: this.agentId,
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
        outcomes: [],
      };
      await this.save();
    }
  }

  // Save portfolio to disk
  private async save(): Promise<void> {
    if (!this.portfolio) return;
    this.portfolio.updatedAt = new Date().toISOString();
    this.updateStats();
    await writeFile(this.portfolioPath, JSON.stringify(this.portfolio, null, 2));
  }

  // Update aggregated stats
  private updateStats(): void {
    if (!this.portfolio) return;

    const byCategory: Record<string, number> = {};
    const byProject: Record<string, number> = {};

    for (const outcome of this.portfolio.outcomes) {
      byCategory[outcome.category] = (byCategory[outcome.category] || 0) + 1;
      if (outcome.project) {
        byProject[outcome.project] = (byProject[outcome.project] || 0) + 1;
      }
    }

    this.portfolio.stats = {
      totalOutcomes: this.portfolio.outcomes.length,
      byCategory,
      byProject,
    };
  }

  // Add new outcome
  async addOutcome(outcome: Omit<Outcome, 'id' | 'timestamp'>): Promise<Outcome> {
    if (!this.portfolio) throw new Error('Portfolio not initialized');

    const newOutcome: Outcome = {
      ...outcome,
      id: randomUUID(),
      timestamp: new Date().toISOString(),
      agentId: this.agentId,
    };

    this.portfolio.outcomes.unshift(newOutcome); // Most recent first
    await this.save();

    return newOutcome;
  }

  // Get outcome by ID
  async getOutcome(id: string): Promise<Outcome | null> {
    if (!this.portfolio) throw new Error('Portfolio not initialized');
    return this.portfolio.outcomes.find(o => o.id === id || o.id.startsWith(id)) || null;
  }

  // Query outcomes
  async queryOutcomes(query: PortfolioQuery): Promise<Outcome[]> {
    if (!this.portfolio) throw new Error('Portfolio not initialized');

    let results = [...this.portfolio.outcomes];

    if (query.category) {
      results = results.filter(o => o.category === query.category);
    }
    if (query.project) {
      results = results.filter(o => o.project === query.project);
    }
    if (query.client) {
      results = results.filter(o => o.client === query.client);
    }
    if (query.tag) {
      results = results.filter(o => o.tags.includes(query.tag!));
    }
    if (query.startDate) {
      const start = new Date(query.startDate);
      results = results.filter(o => new Date(o.timestamp) >= start);
    }
    if (query.endDate) {
      const end = new Date(query.endDate);
      results = results.filter(o => new Date(o.timestamp) <= end);
    }

    return results.slice(0, query.limit || 50);
  }

  // Get full portfolio
  async getPortfolio(): Promise<Portfolio> {
    if (!this.portfolio) throw new Error('Portfolio not initialized');
    return this.portfolio;
  }

  // Update outcome
  async updateOutcome(id: string, updates: Partial<Outcome>): Promise<Outcome | null> {
    if (!this.portfolio) throw new Error('Portfolio not initialized');

    const index = this.portfolio.outcomes.findIndex(o => o.id === id || o.id.startsWith(id));
    if (index === -1) return null;

    this.portfolio.outcomes[index] = {
      ...this.portfolio.outcomes[index],
      ...updates,
      id: this.portfolio.outcomes[index].id, // Preserve ID
      timestamp: this.portfolio.outcomes[index].timestamp, // Preserve timestamp
    };

    await this.save();
    return this.portfolio.outcomes[index];
  }

  // Delete outcome
  async deleteOutcome(id: string): Promise<boolean> {
    if (!this.portfolio) throw new Error('Portfolio not initialized');

    const index = this.portfolio.outcomes.findIndex(o => o.id === id || o.id.startsWith(id));
    if (index === -1) return false;

    this.portfolio.outcomes.splice(index, 1);
    await this.save();
    return true;
  }

  // Add evidence to outcome
  async addEvidence(outcomeId: string, evidence: Outcome['evidence'][0]): Promise<Outcome | null> {
    if (!this.portfolio) throw new Error('Portfolio not initialized');

    const outcome = this.portfolio.outcomes.find(o => o.id === outcomeId || o.id.startsWith(outcomeId));
    if (!outcome) return null;

    outcome.evidence.push(evidence);
    await this.save();
    return outcome;
  }

  // Get portfolio summary/stats
  async getSummary(): Promise<Portfolio['stats']> {
    if (!this.portfolio) throw new Error('Portfolio not initialized');
    this.updateStats();
    return this.portfolio.stats || { totalOutcomes: 0, byCategory: {}, byProject: {} };
  }
}
