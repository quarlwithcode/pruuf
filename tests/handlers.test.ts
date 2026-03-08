import { describe, it, expect, beforeEach } from 'vitest';
import { mkdtemp, rm } from 'fs/promises';
import { tmpdir } from 'os';
import { join } from 'path';
import {
  initStorage,
  log_outcome,
  quick_log,
  log_celebration,
  get_outcome,
  query_portfolio,
  get_portfolio,
  get_summary,
  add_evidence,
  update_outcome,
  delete_outcome,
  list_categories,
  generate_report,
} from '../src/handlers.js';

describe('pruuf', () => {
  let tempDir: string;

  beforeEach(async () => {
    // Create temp directory for each test
    tempDir = await mkdtemp(join(tmpdir(), 'pruuf-test-'));
    initStorage(tempDir, 'test-agent');
  });

  describe('log_outcome', () => {
    it('logs basic outcome', async () => {
      const result = await log_outcome({
        title: 'Test outcome',
        description: 'Test description',
        category: 'deliverable',
      });

      expect(result.success).toBe(true);
      expect(result.data?.title).toBe('Test outcome');
      expect(result.data?.category).toBe('deliverable');
      expect(result.data?.id).toBeDefined();
      expect(result.data?.timestamp).toBeDefined();
    });

    it('logs outcome with all fields', async () => {
      const result = await log_outcome({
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
      expect(result.data?.impact?.timeSaved).toBe('2 hours');
      expect(result.data?.tags).toContain('important');
    });
  });

  describe('quick_log', () => {
    it('logs with minimal info', async () => {
      const result = await quick_log({
        title: 'Quick test',
      });

      expect(result.success).toBe(true);
      expect(result.data?.title).toBe('Quick test');
      expect(result.data?.category).toBe('other');
    });

    it('logs with project', async () => {
      const result = await quick_log({
        title: 'Quick with project',
        project: 'my-project',
      });

      expect(result.success).toBe(true);
      expect(result.data?.project).toBe('my-project');
    });
  });

  describe('log_celebration', () => {
    it('logs celebration trigger', async () => {
      const result = await log_celebration({
        userMessage: '🎉 Amazing work!',
        whatWasAccomplished: 'Completed the task',
      });

      expect(result.success).toBe(true);
      expect(result.data?.trigger).toBe('celebration');
      expect(result.data?.triggerQuote).toBe('🎉 Amazing work!');
    });
  });

  describe('get_outcome', () => {
    it('retrieves outcome by ID', async () => {
      const logged = await log_outcome({
        title: 'Find me',
        description: 'Test',
        category: 'other',
      });

      const result = await get_outcome(logged.data!.id);

      expect(result.success).toBe(true);
      expect(result.data?.title).toBe('Find me');
    });

    it('retrieves by ID prefix', async () => {
      const logged = await log_outcome({
        title: 'Prefix test',
        description: 'Test',
        category: 'other',
      });

      const prefix = logged.data!.id.slice(0, 8);
      const result = await get_outcome(prefix);

      expect(result.success).toBe(true);
      expect(result.data?.title).toBe('Prefix test');
    });

    it('returns error for unknown ID', async () => {
      const result = await get_outcome('nonexistent');

      expect(result.success).toBe(false);
      expect(result.error).toContain('not found');
    });
  });

  describe('query_portfolio', () => {
    beforeEach(async () => {
      await log_outcome({ title: 'Deliverable 1', description: 'D1', category: 'deliverable', project: 'proj-a' });
      await log_outcome({ title: 'Deliverable 2', description: 'D2', category: 'deliverable', project: 'proj-b' });
      await log_outcome({ title: 'Research 1', description: 'R1', category: 'research', project: 'proj-a' });
    });

    it('returns all outcomes', async () => {
      const result = await query_portfolio({});

      expect(result.success).toBe(true);
      expect(result.data?.length).toBe(3);
    });

    it('filters by category', async () => {
      const result = await query_portfolio({ category: 'deliverable' });

      expect(result.success).toBe(true);
      expect(result.data?.length).toBe(2);
    });

    it('filters by project', async () => {
      const result = await query_portfolio({ project: 'proj-a' });

      expect(result.success).toBe(true);
      expect(result.data?.length).toBe(2);
    });

    it('limits results', async () => {
      const result = await query_portfolio({ limit: 2 });

      expect(result.success).toBe(true);
      expect(result.data?.length).toBe(2);
    });
  });

  describe('get_portfolio', () => {
    it('returns full portfolio', async () => {
      await log_outcome({ title: 'Test', description: 'Test', category: 'other' });

      const result = await get_portfolio();

      expect(result.success).toBe(true);
      expect(result.data?.agentId).toBe('test-agent');
      expect(result.data?.outcomes.length).toBe(1);
    });
  });

  describe('get_summary', () => {
    it('returns stats', async () => {
      await log_outcome({ title: 'D1', description: 'D1', category: 'deliverable', project: 'proj-a' });
      await log_outcome({ title: 'D2', description: 'D2', category: 'deliverable', project: 'proj-b' });
      await log_outcome({ title: 'R1', description: 'R1', category: 'research', project: 'proj-a' });

      const result = await get_summary();

      expect(result.success).toBe(true);
      expect(result.data?.totalOutcomes).toBe(3);
      expect(result.data?.byCategory.deliverable).toBe(2);
      expect(result.data?.byCategory.research).toBe(1);
      expect(result.data?.byProject['proj-a']).toBe(2);
    });
  });

  describe('add_evidence', () => {
    it('adds evidence to outcome', async () => {
      const logged = await log_outcome({
        title: 'Evidence test',
        description: 'Test',
        category: 'other',
      });

      const result = await add_evidence({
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

  describe('update_outcome', () => {
    it('updates outcome fields', async () => {
      const logged = await log_outcome({
        title: 'Original',
        description: 'Test',
        category: 'other',
      });

      const result = await update_outcome({
        id: logged.data!.id,
        title: 'Updated',
        tags: ['new-tag'],
      });

      expect(result.success).toBe(true);
      expect(result.data?.title).toBe('Updated');
      expect(result.data?.tags).toContain('new-tag');
    });
  });

  describe('delete_outcome', () => {
    it('deletes outcome', async () => {
      const logged = await log_outcome({
        title: 'Delete me',
        description: 'Test',
        category: 'other',
      });

      const result = await delete_outcome(logged.data!.id);
      expect(result.success).toBe(true);

      const check = await get_outcome(logged.data!.id);
      expect(check.success).toBe(false);
    });
  });

  describe('list_categories', () => {
    it('returns all categories', async () => {
      const result = await list_categories();

      expect(result.success).toBe(true);
      expect(result.data).toContain('deliverable');
      expect(result.data).toContain('automation');
      expect(result.data).toContain('research');
    });
  });

  describe('generate_report', () => {
    it('generates markdown report', async () => {
      await log_outcome({ title: 'Report test', description: 'Test', category: 'deliverable' });

      const result = await generate_report({ format: 'markdown' });

      expect(result.success).toBe(true);
      expect(result.data).toContain('# test-agent');
      expect(result.data).toContain('Report test');
    });

    it('generates HTML report', async () => {
      await log_outcome({ title: 'HTML test', description: 'Test', category: 'deliverable' });

      const result = await generate_report({ format: 'html' });

      expect(result.success).toBe(true);
      expect(result.data).toContain('<!DOCTYPE html>');
      expect(result.data).toContain('HTML test');
    });
  });
});
