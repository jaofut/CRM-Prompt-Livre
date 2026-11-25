import { DatabaseSync } from 'node:sqlite';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const dataDir = path.join(__dirname, 'data');
if (!fs.existsSync(dataDir)) {
  fs.mkdirSync(dataDir, { recursive: true });
}

const dbPath = path.join(dataDir, 'crm.db');
export const db = new DatabaseSync(dbPath);

db.exec('PRAGMA foreign_keys = ON;');
db.exec('PRAGMA journal_mode = WAL;');

export function initSchema() {
  db.exec(`
    CREATE TABLE IF NOT EXISTS users (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL,
      email TEXT NOT NULL UNIQUE,
      password_hash TEXT NOT NULL,
      role TEXT NOT NULL CHECK(role IN ('ADMIN', 'ATTENDANT')),
      active INTEGER NOT NULL DEFAULT 1,
      created_at TEXT NOT NULL DEFAULT (datetime('now', 'localtime'))
    );

    CREATE TABLE IF NOT EXISTS companies (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      legal_name TEXT NOT NULL,
      trade_name TEXT NOT NULL,
      cnpj TEXT NOT NULL UNIQUE,
      phone TEXT DEFAULT '',
      email TEXT DEFAULT '',
      address TEXT DEFAULT '',
      notes TEXT DEFAULT '',
      active INTEGER NOT NULL DEFAULT 1,
      created_at TEXT NOT NULL DEFAULT (datetime('now', 'localtime'))
    );

    CREATE TABLE IF NOT EXISTS contacts (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      company_id INTEGER NOT NULL REFERENCES companies(id),
      name TEXT NOT NULL,
      role_title TEXT NOT NULL,
      phone TEXT DEFAULT '',
      email TEXT DEFAULT '',
      is_primary INTEGER NOT NULL DEFAULT 0,
      active INTEGER NOT NULL DEFAULT 1,
      created_at TEXT NOT NULL DEFAULT (datetime('now', 'localtime'))
    );

    CREATE TABLE IF NOT EXISTS drivers (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      company_id INTEGER NOT NULL REFERENCES companies(id),
      name TEXT NOT NULL,
      cpf TEXT DEFAULT '',
      cnh TEXT DEFAULT '',
      phone TEXT DEFAULT '',
      active INTEGER NOT NULL DEFAULT 1,
      created_at TEXT NOT NULL DEFAULT (datetime('now', 'localtime'))
    );

    CREATE TABLE IF NOT EXISTS vehicles (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      company_id INTEGER NOT NULL REFERENCES companies(id),
      plate TEXT NOT NULL UNIQUE,
      vehicle_type TEXT NOT NULL CHECK(vehicle_type IN ('Caminhão', 'Carreta', 'Ônibus')),
      brand_model TEXT NOT NULL,
      year INTEGER,
      current_km INTEGER NOT NULL DEFAULT 0,
      notes TEXT DEFAULT '',
      active INTEGER NOT NULL DEFAULT 1,
      created_at TEXT NOT NULL DEFAULT (datetime('now', 'localtime'))
    );

    CREATE TABLE IF NOT EXISTS vehicle_transfers (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      vehicle_id INTEGER NOT NULL REFERENCES vehicles(id),
      from_company_id INTEGER NOT NULL REFERENCES companies(id),
      to_company_id INTEGER NOT NULL REFERENCES companies(id),
      transferred_by_user_id INTEGER REFERENCES users(id),
      notes TEXT DEFAULT '',
      transferred_at TEXT NOT NULL DEFAULT (datetime('now', 'localtime'))
    );

    CREATE TABLE IF NOT EXISTS quotes (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      code TEXT NOT NULL UNIQUE,
      company_id INTEGER NOT NULL REFERENCES companies(id),
      vehicle_id INTEGER NOT NULL REFERENCES vehicles(id),
      contact_id INTEGER REFERENCES contacts(id),
      created_by_user_id INTEGER REFERENCES users(id),
      stage TEXT NOT NULL DEFAULT 'Rascunho' CHECK(stage IN ('Rascunho', 'Enviado', 'Em Negociação', 'Aprovado', 'Recusado')),
      discount_type TEXT NOT NULL DEFAULT 'FIXED' CHECK(discount_type IN ('FIXED', 'PERCENT')),
      discount_value REAL NOT NULL DEFAULT 0,
      subtotal REAL NOT NULL DEFAULT 0,
      total REAL NOT NULL DEFAULT 0,
      valid_until TEXT DEFAULT '',
      notes TEXT DEFAULT '',
      refusal_reason TEXT DEFAULT '',
      refusal_notes TEXT DEFAULT '',
      converted_os_id INTEGER,
      active INTEGER NOT NULL DEFAULT 1,
      created_at TEXT NOT NULL DEFAULT (datetime('now', 'localtime')),
      updated_at TEXT NOT NULL DEFAULT (datetime('now', 'localtime'))
    );

    CREATE TABLE IF NOT EXISTS quote_items (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      quote_id INTEGER NOT NULL REFERENCES quotes(id),
      item_type TEXT NOT NULL CHECK(item_type IN ('PEÇA', 'SERVIÇO')),
      description TEXT NOT NULL,
      quantity REAL NOT NULL DEFAULT 1,
      unit_price REAL NOT NULL DEFAULT 0,
      total_price REAL NOT NULL DEFAULT 0
    );

    CREATE TABLE IF NOT EXISTS service_orders (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      code TEXT NOT NULL UNIQUE,
      quote_id INTEGER REFERENCES quotes(id),
      company_id INTEGER NOT NULL REFERENCES companies(id),
      vehicle_id INTEGER NOT NULL REFERENCES vehicles(id),
      created_by_user_id INTEGER REFERENCES users(id),
      stage TEXT NOT NULL DEFAULT 'Aguardando Peça' CHECK(stage IN ('Aguardando Peça', 'Em Execução', 'Em Teste', 'Pronta', 'Entregue')),
      entry_km INTEGER NOT NULL DEFAULT 0,
      km_alert_acknowledged INTEGER NOT NULL DEFAULT 0,
      entry_driver_name TEXT NOT NULL DEFAULT '',
      entry_damage_notes TEXT DEFAULT '',
      exit_driver_name TEXT DEFAULT '',
      discount_type TEXT NOT NULL DEFAULT 'FIXED' CHECK(discount_type IN ('FIXED', 'PERCENT')),
      discount_value REAL NOT NULL DEFAULT 0,
      subtotal REAL NOT NULL DEFAULT 0,
      total REAL NOT NULL DEFAULT 0,
      notes TEXT DEFAULT '',
      active INTEGER NOT NULL DEFAULT 1,
      created_at TEXT NOT NULL DEFAULT (datetime('now', 'localtime')),
      delivered_at TEXT DEFAULT '',
      updated_at TEXT NOT NULL DEFAULT (datetime('now', 'localtime'))
    );

    CREATE TABLE IF NOT EXISTS service_order_items (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      service_order_id INTEGER NOT NULL REFERENCES service_orders(id),
      item_type TEXT NOT NULL CHECK(item_type IN ('PEÇA', 'SERVIÇO')),
      description TEXT NOT NULL,
      quantity REAL NOT NULL DEFAULT 1,
      unit_price REAL NOT NULL DEFAULT 0,
      total_price REAL NOT NULL DEFAULT 0
    );

    CREATE TABLE IF NOT EXISTS timeline_events (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      company_id INTEGER NOT NULL REFERENCES companies(id),
      vehicle_id INTEGER REFERENCES vehicles(id),
      user_id INTEGER REFERENCES users(id),
      event_type TEXT NOT NULL CHECK(event_type IN ('LIGAÇÃO', 'WHATSAPP', 'VISITA', 'NOTA', 'SISTEMA')),
      title TEXT NOT NULL,
      description TEXT DEFAULT '',
      created_at TEXT NOT NULL DEFAULT (datetime('now', 'localtime'))
    );

    CREATE TABLE IF NOT EXISTS follow_ups (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      company_id INTEGER NOT NULL REFERENCES companies(id),
      vehicle_id INTEGER REFERENCES vehicles(id),
      quote_id INTEGER REFERENCES quotes(id),
      service_order_id INTEGER REFERENCES service_orders(id),
      assigned_user_id INTEGER REFERENCES users(id),
      kind TEXT NOT NULL CHECK(kind IN ('FOLLOW_UP', 'PREVENTIVA')),
      title TEXT NOT NULL,
      description TEXT DEFAULT '',
      due_date TEXT NOT NULL,
      predicted_km INTEGER,
      status TEXT NOT NULL DEFAULT 'PENDENTE' CHECK(status IN ('PENDENTE', 'CONCLUIDO')),
      completed_at TEXT DEFAULT '',
      completion_notes TEXT DEFAULT '',
      active INTEGER NOT NULL DEFAULT 1,
      created_at TEXT NOT NULL DEFAULT (datetime('now', 'localtime'))
    );
  `);
}
