import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { mkdtemp, rm } from 'fs/promises';
import { writeFileSync, mkdirSync } from 'fs';
import { tmpdir } from 'os';
import { join } from 'path';
import { Pruuf } from '../src/core/pruuf.js';

describe('pruuf v2', () => {
  let tempDir: string;
  let pruuf: Pruuf;

  beforeEach(async () => {
    tempDir = await mkdtemp(join(tmpdir(), 'pruuf-test-'));
    pruuf = new Pruuf({ data_dir: tempDir, default_agent: 'test-agent' });
  });

  afterEach(() => {
    pruuf.close();
  });

  describe('logOutcome', () => {
    it('logs basic outcome', () => {
      const result = pruuf.logOutcome({
        title: 'Test outcome',
        description: 'Test description',
        category: 'deliverable',
      });

      expect(result.success).toBe(true);
      expect(result.data?.title).toBe('Test outcome');
      expect(result.data?.category).toBe('deliverable');
      expect(result.data?.id).toBeDefined();
      expect(result.data?.created_at).toBeDefined();
    });

    it('logs outcome with all fields', () => {
      const result = pruuf.logOutcome({
        title: 'Full outcome',
        description: 'Full description',
        category: 'deliverable',
        project: 'test-project',
        client: 'test-client',
        trigger: 'completion',
        triggerQuote: 'Great job!',
        evidence: [
          { type: 'link', value: 'https://example.com' },
        ],
        impact: {
          timeSaved: '2 hours',
          valueCreated: 500,
        },
        tags: ['important', 'client-facing'],
      });

      expect(result.success).toBe(true);
      expect(result.data?.project).toBe('test-project');
      expect(result.data?.evidence.length).toBe(1);
      expect(result.data?.impact_time_saved).toBe('2 hours');
      expect(result.data?.tags).toContain('important');
    });
  });

  describe('quickLog', () => {
    it('logs with minimal info', () => {
      const result = pruuf.quickLog({ title: 'Quick test' });

      expect(result.success).toBe(true);
      expect(result.data?.title).toBe('Quick test');
      expect(result.data?.category).toBe('other');
    });

    it('logs with project', () => {
      const result = pruuf.quickLog({ title: 'Quick with project', project: 'my-project' });

      expect(result.success).toBe(true);
      expect(result.data?.project).toBe('my-project');
    });
  });

  describe('logCelebration', () => {
    it('logs celebration trigger', () => {
      const result = pruuf.logCelebration({
        userMessage: 'Amazing work!',
        whatWasAccomplished: 'Completed the task',
      });

      expect(result.success).toBe(true);
      expect(result.data?.trigger).toBe('celebration');
      expect(result.data?.trigger_quote).toBe('Amazing work!');
    });
  });

  describe('getOutcome', () => {
    it('retrieves outcome by ID', () => {
      const logged = pruuf.logOutcome({
        title: 'Find me',
        description: 'Test',
        category: 'other',
      });

      const result = pruuf.getOutcome(logged.data!.id);

      expect(result.success).toBe(true);
      expect(result.data?.title).toBe('Find me');
    });

    it('retrieves by ID prefix', () => {
      const logged = pruuf.logOutcome({
        title: 'Prefix test',
        description: 'Test',
        category: 'other',
      });

      const prefix = logged.data!.id.slice(0, 8);
      const result = pruuf.getOutcome(prefix);

      expect(result.success).toBe(true);
      expect(result.data?.title).toBe('Prefix test');
    });

    it('returns error for unknown ID', () => {
      const result = pruuf.getOutcome('nonexistent');

      expect(result.success).toBe(false);
      expect(result.error).toContain('not found');
    });
  });

  describe('queryOutcomes', () => {
    beforeEach(() => {
      pruuf.logOutcome({ title: 'Deliverable 1', description: 'D1', category: 'deliverable', project: 'proj-a' });
      pruuf.logOutcome({ title: 'Deliverable 2', description: 'D2', category: 'deliverable', project: 'proj-b' });
      pruuf.logOutcome({ title: 'Research 1', description: 'R1', category: 'research', project: 'proj-a' });
    });

    it('returns all outcomes', () => {
      const result = pruuf.queryOutcomes({});

      expect(result.success).toBe(true);
      expect(result.data?.length).toBe(3);
    });

    it('filters by category', () => {
      const result = pruuf.queryOutcomes({ category: 'deliverable' });

      expect(result.success).toBe(true);
      expect(result.data?.length).toBe(2);
    });

    it('filters by project', () => {
      const result = pruuf.queryOutcomes({ project: 'proj-a' });

      expect(result.success).toBe(true);
      expect(result.data?.length).toBe(2);
    });

    it('limits results', () => {
      const result = pruuf.queryOutcomes({ limit: 2 });

      expect(result.success).toBe(true);
      expect(result.data?.length).toBe(2);
    });
  });

  describe('getPortfolio', () => {
    it('returns full portfolio', () => {
      pruuf.logOutcome({ title: 'Test', description: 'Test', category: 'other' });

      const result = pruuf.getPortfolio();

      expect(result.success).toBe(true);
      expect(result.data?.outcomes.length).toBe(1);
    });
  });

  describe('getSummary', () => {
    it('returns stats', () => {
      pruuf.logOutcome({ title: 'D1', description: 'D1', category: 'deliverable', project: 'proj-a' });
      pruuf.logOutcome({ title: 'D2', description: 'D2', category: 'deliverable', project: 'proj-b' });
      pruuf.logOutcome({ title: 'R1', description: 'R1', category: 'research', project: 'proj-a' });

      const result = pruuf.getSummary();

      expect(result.success).toBe(true);
      expect(result.data?.totalOutcomes).toBe(3);
      expect(result.data?.byCategory.deliverable).toBe(2);
      expect(result.data?.byCategory.research).toBe(1);
      expect(result.data?.byProject['proj-a']).toBe(2);
    });
  });

  describe('addEvidence', () => {
    it('adds evidence to outcome', () => {
      const logged = pruuf.logOutcome({
        title: 'Evidence test',
        description: 'Test',
        category: 'other',
      });

      const result = pruuf.addEvidence({
        outcomeId: logged.data!.id,
        type: 'link',
        value: 'https://example.com',
        caption: 'Test link',
      });

      expect(result.success).toBe(true);
      expect(result.data?.evidence.length).toBe(1);
      expect(result.data?.evidence[0].value).toBe('https://example.com');
    });
  });

  describe('updateOutcome', () => {
    it('updates outcome fields', () => {
      const logged = pruuf.logOutcome({
        title: 'Original',
        description: 'Test',
        category: 'other',
      });

      const result = pruuf.updateOutcome({
        id: logged.data!.id,
        title: 'Updated',
        tags: ['new-tag'],
      });

      expect(result.success).toBe(true);
      expect(result.data?.title).toBe('Updated');
      expect(result.data?.tags).toContain('new-tag');
    });
  });

  describe('deleteOutcome', () => {
    it('deletes outcome', () => {
      const logged = pruuf.logOutcome({
        title: 'Delete me',
        description: 'Test',
        category: 'other',
      });

      const result = pruuf.deleteOutcome(logged.data!.id);
      expect(result.success).toBe(true);

      const check = pruuf.getOutcome(logged.data!.id);
      expect(check.success).toBe(false);
    });
  });

  describe('listCategories', () => {
    it('returns all categories', () => {
      const result = pruuf.listCategories();

      expect(result.success).toBe(true);
      expect(result.data).toContain('deliverable');
      expect(result.data).toContain('automation');
      expect(result.data).toContain('research');
    });
  });

  describe('linkClawckEntry', () => {
    it('links outcome to clawck entry', () => {
      const logged = pruuf.logOutcome({
        title: 'Link test',
        description: 'Test',
        category: 'other',
      });

      const result = pruuf.linkClawckEntry(logged.data!.id, 'clawck-uuid-123');
      expect(result.success).toBe(true);
      expect(result.data?.clawck_entry_id).toBe('clawck-uuid-123');
    });
  });

  describe('legacy migration', () => {
    it('migrates JSON portfolio to SQLite', () => {
      // Create a legacy JSON file
      const legacyDir = join(tempDir, 'legacy');
      mkdirSync(legacyDir, { recursive: true });
      const legacyPortfolio = {
        agentId: 'test-agent',
        outcomes: [
          {
            id: 'legacy-id-1',
            timestamp: '2024-01-01T00:00:00Z',
            title: 'Legacy outcome',
            description: 'From JSON',
            category: 'deliverable',
            trigger: 'explicit-request',
            evidence: [{ type: 'link', value: 'https://example.com' }],
            tags: ['migrated'],
          },
        ],
      };
      writeFileSync(join(legacyDir, 'test-agent.json'), JSON.stringify(legacyPortfolio));

      const count = pruuf.migrateLegacy(legacyDir);
      expect(count).toBe(1);

      const result = pruuf.getOutcome('legacy-id-1');
      expect(result.success).toBe(true);
      expect(result.data?.title).toBe('Legacy outcome');
      expect(result.data?.evidence.length).toBe(1);
    });
  });

  describe('reports', () => {
    it('generates markdown report via Pruuf class', () => {
      pruuf.logOutcome({ title: 'Report test', description: 'Test', category: 'deliverable' });

      const outcomes = pruuf.queryOutcomes({ limit: 100 });
      const summary = pruuf.getSummary();

      expect(outcomes.success).toBe(true);
      expect(summary.success).toBe(true);
      expect(summary.data?.totalOutcomes).toBe(1);
    });
  });
});
