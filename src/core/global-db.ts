/**
 * GlobalDB — Central hub database at ~/.pruuf/
 * Wraps a PruufDB and adds global-specific tables for project registry and collections.
 */

import Database from 'better-sqlite3';
import path from 'path';
import fs from 'fs';
import os from 'os';
import { v4 as uuid } from 'uuid';
import { PruufDB } from './database.js';
import { GlobalProject, Collection, CollectionItem } from './types.js';

export class GlobalDB {
  private _db: PruufDB;
  private rawDb: Database.Database;

  constructor(globalDir?: string) {
    const dir = globalDir || path.join(os.homedir(), '.pruuf');
    if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });

    this._db = new PruufDB({ data_dir: dir });

    // Open raw connection for global-specific tables
    this.rawDb = new Database(path.join(dir, 'pruuf.db'));
    this.migrateGlobal();
  }

  get db(): PruufDB { return this._db; }

  private migrateGlobal(): void {
    this.rawDb.exec(`CREATE TABLE IF NOT EXISTS global_projects (
      path TEXT PRIMARY KEY,
      name TEXT,
      added_at TEXT NOT NULL DEFAULT (datetime('now')),
      last_synced_at TEXT
    )`);

    this.rawDb.exec(`CREATE TABLE IF NOT EXISTS collections (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL UNIQUE,
      description TEXT,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      updated_at TEXT NOT NULL DEFAULT (datetime('now'))
    )`);

    this.rawDb.exec(`CREATE TABLE IF NOT EXISTS collection_items (
      id TEXT PRIMARY KEY,
      collection_id TEXT NOT NULL,
      outcome_id TEXT NOT NULL,
      source_path TEXT NOT NULL,
      added_at TEXT NOT NULL DEFAULT (datetime('now')),
      FOREIGN KEY (collection_id) REFERENCES collections(id) ON DELETE CASCADE,
      UNIQUE(collection_id, outcome_id)
    )`);
  }

  // ─── Project Registry ──────────────────────────────────

  addProject(projectPath: string, name?: string): void {
    const absPath = path.resolve(projectPath);
    const displayName = name || path.basename(path.dirname(absPath));
    this.rawDb.prepare(
      `INSERT OR REPLACE INTO global_projects (path, name, added_at, last_synced_at) VALUES (?, ?, datetime('now'), NULL)`
    ).run(absPath, displayName);
  }

  removeProject(projectPath: string): boolean {
    const absPath = path.resolve(projectPath);
    const result = this.rawDb.prepare('DELETE FROM global_projects WHERE path = ?').run(absPath);
    return result.changes > 0;
  }

  listProjects(): GlobalProject[] {
    const rows = this.rawDb.prepare('SELECT * FROM global_projects ORDER BY added_at DESC').all() as any[];
    return rows.map(r => ({
      path: r.path,
      name: r.name,
      added_at: r.added_at,
      last_synced_at: r.last_synced_at || null,
    }));
  }

  updateProjectSyncTime(projectPath: string): void {
    const absPath = path.resolve(projectPath);
    this.rawDb.prepare(
      `UPDATE global_projects SET last_synced_at = datetime('now') WHERE path = ?`
    ).run(absPath);
  }

  // ─── Collections ───────────────────────────────────────

  createCollection(name: string, description?: string): Collection {
    const id = uuid();
    this.rawDb.prepare(
      `INSERT INTO collections (id, name, description) VALUES (?, ?, ?)`
    ).run(id, name, description || null);
    return this.getCollection(name)!;
  }

  getCollection(name: string): Collection | null {
    const row = this.rawDb.prepare('SELECT * FROM collections WHERE name = ?').get(name) as any;
    if (!row) return null;
    return {
      id: row.id,
      name: row.name,
      description: row.description || null,
      created_at: row.created_at,
      updated_at: row.updated_at,
    };
  }

  listCollections(): Collection[] {
    const rows = this.rawDb.prepare('SELECT * FROM collections ORDER BY updated_at DESC').all() as any[];
    return rows.map(r => ({
      id: r.id,
      name: r.name,
      description: r.description || null,
      created_at: r.created_at,
      updated_at: r.updated_at,
    }));
  }

  deleteCollection(name: string): boolean {
    const collection = this.getCollection(name);
    if (!collection) return false;
    // Delete items first (FK cascade may not be enabled)
    this.rawDb.prepare('DELETE FROM collection_items WHERE collection_id = ?').run(collection.id);
    const result = this.rawDb.prepare('DELETE FROM collections WHERE id = ?').run(collection.id);
    return result.changes > 0;
  }

  addToCollection(name: string, outcomeId: string, sourcePath: string): CollectionItem {
    const collection = this.getCollection(name);
    if (!collection) throw new Error(`Collection not found: ${name}`);

    const id = uuid();
    const absSource = path.resolve(sourcePath);
    this.rawDb.prepare(
      `INSERT OR REPLACE INTO collection_items (id, collection_id, outcome_id, source_path) VALUES (?, ?, ?, ?)`
    ).run(id, collection.id, outcomeId, absSource);

    // Update collection timestamp
    this.rawDb.prepare(`UPDATE collections SET updated_at = datetime('now') WHERE id = ?`).run(collection.id);

    return { id, collection_id: collection.id, outcome_id: outcomeId, source_path: absSource, added_at: new Date().toISOString() };
  }

  removeFromCollection(name: string, outcomeId: string): boolean {
    const collection = this.getCollection(name);
    if (!collection) return false;
    const result = this.rawDb.prepare(
      'DELETE FROM collection_items WHERE collection_id = ? AND outcome_id = ?'
    ).run(collection.id, outcomeId);
    return result.changes > 0;
  }

  getCollectionItems(name: string): CollectionItem[] {
    const collection = this.getCollection(name);
    if (!collection) return [];
    const rows = this.rawDb.prepare(
      'SELECT * FROM collection_items WHERE collection_id = ? ORDER BY added_at DESC'
    ).all(collection.id) as any[];
    return rows.map(r => ({
      id: r.id,
      collection_id: r.collection_id,
      outcome_id: r.outcome_id,
      source_path: r.source_path,
      added_at: r.added_at,
    }));
  }

  close(): void {
    this.rawDb.close();
    this._db.close();
  }
}
