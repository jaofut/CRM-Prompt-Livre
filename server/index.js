import express from 'express';
import cors from 'cors';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { db, initSchema } from './db.js';
import { seedIfEmpty } from './seed.js';
import {
  hashPassword,
  verifyPassword,
  signToken,
  requireAuth,
  requireAdmin,
} from './auth.js';
import {
  normalizeCnpj,
  isValidCnpj,
  normalizePlate,
  calculateTotals,
  addDaysIso,
  todayIso,
} from './utils.js';

initSchema();
seedIfEmpty();

const app = express();
app.use(cors());
app.use(express.json({ limit: '5mb' }));

// Helper to generate sequential codes like ORC-2026-0006 or OS-2026-0002
function nextCode(table, prefix) {
  const year = new Date().getFullYear();
  const row = db
    .prepare(`SELECT COUNT(*) as c FROM ${table}`)
    .get();
  const seq = String((row?.c || 0) + 1).padStart(4, '0');
  return `${prefix}-${year}-${seq}`;
}

function addTimelineEvent({ companyId, vehicleId = null, userId = null, eventType, title, description = '' }) {
  db.prepare(
    `INSERT INTO timeline_events (company_id, vehicle_id, user_id, event_type, title, description)
     VALUES (?, ?, ?, ?, ?, ?)`
  ).run(companyId, vehicleId, userId, eventType, title, description);
}

// ==================== AUTH ====================
app.post('/api/auth/login', (req, res) => {
  const { email, password } = req.body || {};
  if (!email || !password) {
    return res.status(400).json({ error: 'Informe e-mail e senha.' });
  }
  const user = db
    .prepare('SELECT * FROM users WHERE LOWER(email) = LOWER(?)')
    .get(String(email).trim());
  if (!user || !verifyPassword(String(password), user.password_hash)) {
    return res.status(401).json({ error: 'E-mail ou senha inválidos.' });
  }
  if (!user.active) {
    return res.status(403).json({ error: 'Usuário desativado. Contate o Administrador/Gerente.' });
  }
  const token = signToken(user);
  res.json({
    token,
    user: { id: user.id, name: user.name, email: user.email, role: user.role, active: user.active },
  });
});

app.get('/api/auth/me', requireAuth, (req, res) => {
  res.json({ user: req.user });
});

// ==================== USERS (ADMIN ONLY) ====================
app.get('/api/users', requireAuth, requireAdmin, (req, res) => {
  const users = db
    .prepare('SELECT id, name, email, role, active, created_at FROM users ORDER BY id ASC')
    .all();
  res.json(users);
});

app.post('/api/users', requireAuth, requireAdmin, (req, res) => {
  const { name, email, password, role } = req.body || {};
  if (!name || !email || !password || !['ADMIN', 'ATTENDANT'].includes(role)) {
    return res.status(400).json({ error: 'Preencha nome, e-mail, senha e perfil válido.' });
  }
  const existing = db.prepare('SELECT id FROM users WHERE LOWER(email) = LOWER(?)').get(String(email).trim());
  if (existing) {
    return res.status(409).json({ error: 'Já existe um usuário com este e-mail.' });
  }
  const hash = hashPassword(String(password));
  const info = db
    .prepare('INSERT INTO users (name, email, password_hash, role, active) VALUES (?, ?, ?, ?, 1)')
    .run(String(name).trim(), String(email).trim().toLowerCase(), hash, role);
  const created = db
    .prepare('SELECT id, name, email, role, active, created_at FROM users WHERE id = ?')
    .get(info.lastInsertRowid);
  res.status(201).json(created);
});

app.put('/api/users/:id', requireAuth, requireAdmin, (req, res) => {
  const id = Number(req.params.id);
  const { name, email, role, password } = req.body || {};
  const user = db.prepare('SELECT * FROM users WHERE id = ?').get(id);
  if (!user) return res.status(404).json({ error: 'Usuário não encontrado.' });

  if (email) {
    const dup = db
      .prepare('SELECT id FROM users WHERE LOWER(email) = LOWER(?) AND id != ?')
      .get(String(email).trim(), id);
    if (dup) return res.status(409).json({ error: 'E-mail já está em uso.' });
  }

  const nextRole = role && ['ADMIN', 'ATTENDANT'].includes(role) ? role : user.role;
  const nextHash = password ? hashPassword(String(password)) : user.password_hash;

  db.prepare('UPDATE users SET name = ?, email = ?, role = ?, password_hash = ? WHERE id = ?').run(
    name ? String(name).trim() : user.name,
    email ? String(email).trim().toLowerCase() : user.email,
    nextRole,
    nextHash,
    id
  );
  const updated = db
    .prepare('SELECT id, name, email, role, active, created_at FROM users WHERE id = ?')
    .get(id);
  res.json(updated);
});

app.patch('/api/users/:id/toggle-active', requireAuth, requireAdmin, (req, res) => {
  const id = Number(req.params.id);
  if (id === req.user.id) {
    return res.status(400).json({ error: 'Você não pode desativar o seu próprio usuário logado.' });
  }
  const user = db.prepare('SELECT id, active FROM users WHERE id = ?').get(id);
  if (!user) return res.status(404).json({ error: 'Usuário não encontrado.' });
  const next = user.active ? 0 : 1;
  db.prepare('UPDATE users SET active = ? WHERE id = ?').run(next, id);
  res.json({ id, active: next });
});

// ==================== GLOBAL QUICK SEARCH ====================
app.get('/api/search', requireAuth, (req, res) => {
  const q = String(req.query.q || '').trim();
  if (!q) return res.json({ companies: [], vehicles: [] });

  const digits = q.replace(/\D/g, '');
  const plateClean = normalizePlate(q);
  const likeText = `%${q}%`;

  const companies = db
    .prepare(
      `SELECT id, legal_name, trade_name, cnpj, phone, active
       FROM companies
       WHERE (legal_name LIKE ? OR trade_name LIKE ? OR (? != '' AND cnpj LIKE ?))
       ORDER BY active DESC, trade_name ASC
       LIMIT 10`
    )
    .all(likeText, likeText, digits, `%${digits}%`);

  const vehicles = db
    .prepare(
      `SELECT v.id, v.plate, v.vehicle_type, v.brand_model, v.current_km, v.company_id, v.active,
              c.trade_name as company_name
       FROM vehicles v
       JOIN companies c ON c.id = v.company_id
       WHERE (v.plate LIKE ? OR v.brand_model LIKE ?)
       ORDER BY v.active DESC, v.plate ASC
       LIMIT 10`
    )
    .all(`%${plateClean || q}%`, likeText);

  res.json({ companies, vehicles });
});

// ==================== COMPANIES ====================
app.get('/api/companies', requireAuth, (req, res) => {
  const includeInactive = req.query.includeInactive === 'true';
  const q = String(req.query.q || '').trim();
  const digits = q.replace(/\D/g, '');

  let sql = `
    SELECT c.*,
      (SELECT COUNT(*) FROM vehicles v WHERE v.company_id = c.id AND v.active = 1) as vehicle_count,
      (SELECT COUNT(*) FROM contacts ct WHERE ct.company_id = c.id AND ct.active = 1) as contact_count,
      (SELECT COUNT(*) FROM drivers d WHERE d.company_id = c.id AND d.active = 1) as driver_count
    FROM companies c
    WHERE 1=1
  `;
  const params = [];
  if (!includeInactive) {
    sql += ' AND c.active = 1';
  }
  if (q) {
    sql += ` AND (c.trade_name LIKE ? OR c.legal_name LIKE ? OR (? != '' AND c.cnpj LIKE ?) OR EXISTS (
      SELECT 1 FROM vehicles v WHERE v.company_id = c.id AND v.plate LIKE ?
    ))`;
    params.push(`%${q}%`, `%${q}%`, digits, `%${digits}%`, `%${normalizePlate(q)}%`);
  }
  sql += ' ORDER BY c.active DESC, c.trade_name ASC';
  const rows = db.prepare(sql).all(...params);
  res.json(rows);
});

app.get('/api/companies/:id', requireAuth, (req, res) => {
  const id = Number(req.params.id);
  const company = db.prepare('SELECT * FROM companies WHERE id = ?').get(id);
  if (!company) return res.status(404).json({ error: 'Transportadora não encontrada.' });

  const contacts = db
    .prepare('SELECT * FROM contacts WHERE company_id = ? ORDER BY active DESC, is_primary DESC, name ASC')
    .all(id);
  const drivers = db
    .prepare('SELECT * FROM drivers WHERE company_id = ? ORDER BY active DESC, name ASC')
    .all(id);
  const vehicles = db
    .prepare('SELECT * FROM vehicles WHERE company_id = ? ORDER BY active DESC, plate ASC')
    .all(id);
  const quotes = db
    .prepare(
      `SELECT q.*, v.plate, v.brand_model
       FROM quotes q
       JOIN vehicles v ON v.id = q.vehicle_id
       WHERE q.company_id = ?
       ORDER BY q.created_at DESC`
    )
    .all(id);
  const serviceOrders = db
    .prepare(
      `SELECT so.*, v.plate, v.brand_model
       FROM service_orders so
       JOIN vehicles v ON v.id = so.vehicle_id
       WHERE so.company_id = ?
       ORDER BY so.created_at DESC`
    )
    .all(id);
  const timeline = db
    .prepare(
      `SELECT t.*, u.name as user_name, v.plate
       FROM timeline_events t
       LEFT JOIN users u ON u.id = t.user_id
       LEFT JOIN vehicles v ON v.id = t.vehicle_id
       WHERE t.company_id = ?
       ORDER BY t.created_at DESC, t.id DESC`
    )
    .all(id);
  const followUps = db
    .prepare(
      `SELECT f.*, v.plate, v.brand_model
       FROM follow_ups f
       LEFT JOIN vehicles v ON v.id = f.vehicle_id
       WHERE f.company_id = ? AND f.active = 1
       ORDER BY f.status ASC, f.due_date ASC`
    )
    .all(id);

  res.json({
    company,
    contacts,
    drivers,
    vehicles,
    quotes,
    serviceOrders,
    timeline,
    followUps,
  });
});

app.post('/api/companies', requireAuth, (req, res) => {
  const { legal_name, trade_name, cnpj, phone, email, address, notes } = req.body || {};
  const cleanCnpj = normalizeCnpj(cnpj);
  if (!legal_name || !trade_name || !cleanCnpj) {
    return res.status(400).json({ error: 'Razão social, nome fantasia e CNPJ são obrigatórios.' });
  }
  if (!isValidCnpj(cleanCnpj)) {
    return res.status(400).json({ error: 'CNPJ inválido. Verifique os dígitos informados.' });
  }
  const existing = db.prepare('SELECT id, trade_name FROM companies WHERE cnpj = ?').get(cleanCnpj);
  if (existing) {
    return res.status(409).json({
      error: `Já existe uma transportadora cadastrada com este CNPJ (${existing.trade_name}).`,
    });
  }

  const info = db
    .prepare(
      `INSERT INTO companies (legal_name, trade_name, cnpj, phone, email, address, notes)
       VALUES (?, ?, ?, ?, ?, ?, ?)`
    )
    .run(
      String(legal_name).trim(),
      String(trade_name).trim(),
      cleanCnpj,
      String(phone || '').trim(),
      String(email || '').trim(),
      String(address || '').trim(),
      String(notes || '').trim()
    );

  addTimelineEvent({
    companyId: info.lastInsertRowid,
    userId: req.user.id,
    eventType: 'SISTEMA',
    title: 'Transportadora cadastrada',
    description: `${String(trade_name).trim()} adicionada ao CRM.`,
  });

  const created = db.prepare('SELECT * FROM companies WHERE id = ?').get(info.lastInsertRowid);
  res.status(201).json(created);
});

app.put('/api/companies/:id', requireAuth, (req, res) => {
  const id = Number(req.params.id);
  const company = db.prepare('SELECT * FROM companies WHERE id = ?').get(id);
  if (!company) return res.status(404).json({ error: 'Transportadora não encontrada.' });

  const { legal_name, trade_name, cnpj, phone, email, address, notes } = req.body || {};
  const cleanCnpj = cnpj ? normalizeCnpj(cnpj) : company.cnpj;

  if (!isValidCnpj(cleanCnpj)) {
    return res.status(400).json({ error: 'CNPJ inválido.' });
  }
  const dup = db.prepare('SELECT id FROM companies WHERE cnpj = ? AND id != ?').get(cleanCnpj, id);
  if (dup) {
    return res.status(409).json({ error: 'Este CNPJ já pertence a outra transportadora.' });
  }

  db.prepare(
    `UPDATE companies
     SET legal_name = ?, trade_name = ?, cnpj = ?, phone = ?, email = ?, address = ?, notes = ?
     WHERE id = ?`
  ).run(
    legal_name ? String(legal_name).trim() : company.legal_name,
    trade_name ? String(trade_name).trim() : company.trade_name,
    cleanCnpj,
    phone !== undefined ? String(phone).trim() : company.phone,
    email !== undefined ? String(email).trim() : company.email,
    address !== undefined ? String(address).trim() : company.address,
    notes !== undefined ? String(notes).trim() : company.notes,
    id
  );

  const updated = db.prepare('SELECT * FROM companies WHERE id = ?').get(id);
  res.json(updated);
});

app.patch('/api/companies/:id/toggle-active', requireAuth, (req, res) => {
  const id = Number(req.params.id);
  const company = db.prepare('SELECT id, active, trade_name FROM companies WHERE id = ?').get(id);
  if (!company) return res.status(404).json({ error: 'Transportadora não encontrada.' });
  const next = company.active ? 0 : 1;
  db.prepare('UPDATE companies SET active = ? WHERE id = ?').run(next, id);
  addTimelineEvent({
    companyId: id,
    userId: req.user.id,
    eventType: 'SISTEMA',
    title: next ? 'Transportadora reativada' : 'Transportadora desativada',
    description: `Cadastro ${next ? 'reativado' : 'desativado'} mantendo histórico.`,
  });
  res.json({ id, active: next });
});

// ==================== CONTACTS ====================
app.post('/api/companies/:id/contacts', requireAuth, (req, res) => {
  const companyId = Number(req.params.id);
  const { name, role_title, phone, email, is_primary } = req.body || {};
  if (!name || !role_title) {
    return res.status(400).json({ error: 'Nome e cargo/função do contato são obrigatórios.' });
  }
  if (is_primary) {
    db.prepare('UPDATE contacts SET is_primary = 0 WHERE company_id = ?').run(companyId);
  }
  const info = db
    .prepare(
      'INSERT INTO contacts (company_id, name, role_title, phone, email, is_primary) VALUES (?, ?, ?, ?, ?, ?)'
    )
    .run(
      companyId,
      String(name).trim(),
      String(role_title).trim(),
      String(phone || '').trim(),
      String(email || '').trim(),
      is_primary ? 1 : 0
    );
  const created = db.prepare('SELECT * FROM contacts WHERE id = ?').get(info.lastInsertRowid);
  res.status(201).json(created);
});

app.put('/api/contacts/:id', requireAuth, (req, res) => {
  const id = Number(req.params.id);
  const contact = db.prepare('SELECT * FROM contacts WHERE id = ?').get(id);
  if (!contact) return res.status(404).json({ error: 'Contato não encontrado.' });

  const { name, role_title, phone, email, is_primary } = req.body || {};
  if (is_primary) {
    db.prepare('UPDATE contacts SET is_primary = 0 WHERE company_id = ?').run(contact.company_id);
  }
  db.prepare(
    'UPDATE contacts SET name = ?, role_title = ?, phone = ?, email = ?, is_primary = ? WHERE id = ?'
  ).run(
    name ? String(name).trim() : contact.name,
    role_title ? String(role_title).trim() : contact.role_title,
    phone !== undefined ? String(phone).trim() : contact.phone,
    email !== undefined ? String(email).trim() : contact.email,
    is_primary !== undefined ? (is_primary ? 1 : 0) : contact.is_primary,
    id
  );
  res.json(db.prepare('SELECT * FROM contacts WHERE id = ?').get(id));
});

app.patch('/api/contacts/:id/toggle-active', requireAuth, (req, res) => {
  const id = Number(req.params.id);
  const contact = db.prepare('SELECT id, active FROM contacts WHERE id = ?').get(id);
  if (!contact) return res.status(404).json({ error: 'Contato não encontrado.' });
  const next = contact.active ? 0 : 1;
  db.prepare('UPDATE contacts SET active = ? WHERE id = ?').run(next, id);
  res.json({ id, active: next });
});

// ==================== DRIVERS ====================
app.post('/api/companies/:id/drivers', requireAuth, (req, res) => {
  const companyId = Number(req.params.id);
  const { name, cpf, cnh, phone } = req.body || {};
  if (!name) return res.status(400).json({ error: 'Nome do motorista é obrigatório.' });
  const info = db
    .prepare('INSERT INTO drivers (company_id, name, cpf, cnh, phone) VALUES (?, ?, ?, ?, ?)')
    .run(
      companyId,
      String(name).trim(),
      String(cpf || '').trim(),
      String(cnh || '').trim(),
      String(phone || '').trim()
    );
  res.status(201).json(db.prepare('SELECT * FROM drivers WHERE id = ?').get(info.lastInsertRowid));
});

app.put('/api/drivers/:id', requireAuth, (req, res) => {
  const id = Number(req.params.id);
  const driver = db.prepare('SELECT * FROM drivers WHERE id = ?').get(id);
  if (!driver) return res.status(404).json({ error: 'Motorista não encontrado.' });
  const { name, cpf, cnh, phone } = req.body || {};
  db.prepare('UPDATE drivers SET name = ?, cpf = ?, cnh = ?, phone = ? WHERE id = ?').run(
    name ? String(name).trim() : driver.name,
    cpf !== undefined ? String(cpf).trim() : driver.cpf,
    cnh !== undefined ? String(cnh).trim() : driver.cnh,
    phone !== undefined ? String(phone).trim() : driver.phone,
    id
  );
  res.json(db.prepare('SELECT * FROM drivers WHERE id = ?').get(id));
});

app.patch('/api/drivers/:id/toggle-active', requireAuth, (req, res) => {
  const id = Number(req.params.id);
  const driver = db.prepare('SELECT id, active FROM drivers WHERE id = ?').get(id);
  if (!driver) return res.status(404).json({ error: 'Motorista não encontrado.' });
  const next = driver.active ? 0 : 1;
  db.prepare('UPDATE drivers SET active = ? WHERE id = ?').run(next, id);
  res.json({ id, active: next });
});

// ==================== VEHICLES & TRANSFER ====================
app.get('/api/vehicles', requireAuth, (req, res) => {
  const includeInactive = req.query.includeInactive === 'true';
  let sql = `
    SELECT v.*, c.trade_name as company_name, c.cnpj as company_cnpj
    FROM vehicles v
    JOIN companies c ON c.id = v.company_id
    WHERE 1=1
  `;
  if (!includeInactive) sql += ' AND v.active = 1';
  sql += ' ORDER BY v.active DESC, v.plate ASC';
  res.json(db.prepare(sql).all());
});

app.get('/api/vehicles/:id', requireAuth, (req, res) => {
  const id = Number(req.params.id);
  const vehicle = db
    .prepare(
      `SELECT v.*, c.trade_name as company_name, c.cnpj as company_cnpj
       FROM vehicles v JOIN companies c ON c.id = v.company_id
       WHERE v.id = ?`
    )
    .get(id);
  if (!vehicle) return res.status(404).json({ error: 'Veículo não encontrado.' });

  const transfers = db
    .prepare(
      `SELECT vt.*, fc.trade_name as from_company_name, tc.trade_name as to_company_name, u.name as transferred_by_name
       FROM vehicle_transfers vt
       JOIN companies fc ON fc.id = vt.from_company_id
       JOIN companies tc ON tc.id = vt.to_company_id
       LEFT JOIN users u ON u.id = vt.transferred_by_user_id
       WHERE vt.vehicle_id = ?
       ORDER BY vt.transferred_at DESC`
    )
    .all(id);

  const serviceOrders = db
    .prepare(
      `SELECT so.*, c.trade_name as company_name
       FROM service_orders so
       JOIN companies c ON c.id = so.company_id
       WHERE so.vehicle_id = ?
       ORDER BY so.created_at DESC`
    )
    .all(id);

  const quotes = db
    .prepare(
      `SELECT q.*, c.trade_name as company_name
       FROM quotes q
       JOIN companies c ON c.id = q.company_id
       WHERE q.vehicle_id = ?
       ORDER BY q.created_at DESC`
    )
    .all(id);

  res.json({ vehicle, transfers, serviceOrders, quotes });
});

app.post('/api/companies/:id/vehicles', requireAuth, (req, res) => {
  const companyId = Number(req.params.id);
  const { plate, vehicle_type, brand_model, year, current_km, notes } = req.body || {};
  const cleanPlate = normalizePlate(plate);
  if (!cleanPlate || !brand_model || !['Caminhão', 'Carreta', 'Ônibus'].includes(vehicle_type)) {
    return res.status(400).json({ error: 'Placa, tipo (Caminhão/Carreta/Ônibus) e modelo são obrigatórios.' });
  }
  const existing = db.prepare('SELECT id, company_id FROM vehicles WHERE plate = ?').get(cleanPlate);
  if (existing) {
    return res.status(409).json({
      error: `A placa ${cleanPlate} já está cadastrada no sistema. Use a transferência se o veículo mudou de transportadora.`,
    });
  }
  const info = db
    .prepare(
      `INSERT INTO vehicles (company_id, plate, vehicle_type, brand_model, year, current_km, notes)
       VALUES (?, ?, ?, ?, ?, ?, ?)`
    )
    .run(
      companyId,
      cleanPlate,
      vehicle_type,
      String(brand_model).trim(),
      year ? Number(year) : null,
      Math.max(0, Number(current_km) || 0),
      String(notes || '').trim()
    );

  addTimelineEvent({
    companyId,
    vehicleId: info.lastInsertRowid,
    userId: req.user.id,
    eventType: 'SISTEMA',
    title: `Veículo ${cleanPlate} adicionado à frota`,
    description: `${vehicle_type} ${String(brand_model).trim()} (${Number(current_km) || 0} km).`,
  });

  res.status(201).json(db.prepare('SELECT * FROM vehicles WHERE id = ?').get(info.lastInsertRowid));
});

app.put('/api/vehicles/:id', requireAuth, (req, res) => {
  const id = Number(req.params.id);
  const vehicle = db.prepare('SELECT * FROM vehicles WHERE id = ?').get(id);
  if (!vehicle) return res.status(404).json({ error: 'Veículo não encontrado.' });

  const { plate, vehicle_type, brand_model, year, current_km, notes } = req.body || {};
  const cleanPlate = plate ? normalizePlate(plate) : vehicle.plate;
  const dup = db.prepare('SELECT id FROM vehicles WHERE plate = ? AND id != ?').get(cleanPlate, id);
  if (dup) return res.status(409).json({ error: 'Esta placa já pertence a outro veículo.' });

  db.prepare(
    `UPDATE vehicles
     SET plate = ?, vehicle_type = ?, brand_model = ?, year = ?, current_km = ?, notes = ?
     WHERE id = ?`
  ).run(
    cleanPlate,
    vehicle_type && ['Caminhão', 'Carreta', 'Ônibus'].includes(vehicle_type) ? vehicle_type : vehicle.vehicle_type,
    brand_model ? String(brand_model).trim() : vehicle.brand_model,
    year !== undefined ? (year ? Number(year) : null) : vehicle.year,
    current_km !== undefined ? Math.max(0, Number(current_km) || 0) : vehicle.current_km,
    notes !== undefined ? String(notes).trim() : vehicle.notes,
    id
  );
  res.json(db.prepare('SELECT * FROM vehicles WHERE id = ?').get(id));
});

app.patch('/api/vehicles/:id/toggle-active', requireAuth, (req, res) => {
  const id = Number(req.params.id);
  const vehicle = db.prepare('SELECT id, active FROM vehicles WHERE id = ?').get(id);
  if (!vehicle) return res.status(404).json({ error: 'Veículo não encontrado.' });
  const next = vehicle.active ? 0 : 1;
  db.prepare('UPDATE vehicles SET active = ? WHERE id = ?').run(next, id);
  res.json({ id, active: next });
});

app.post('/api/vehicles/:id/transfer', requireAuth, (req, res) => {
  const vehicleId = Number(req.params.id);
  const { to_company_id, notes } = req.body || {};
  const targetCompanyId = Number(to_company_id);

  const vehicle = db.prepare('SELECT * FROM vehicles WHERE id = ?').get(vehicleId);
  if (!vehicle) return res.status(404).json({ error: 'Veículo não encontrado.' });
  if (!targetCompanyId || targetCompanyId === vehicle.company_id) {
    return res.status(400).json({ error: 'Selecione uma transportadora de destino diferente da atual.' });
  }

  const fromCompany = db.prepare('SELECT id, trade_name FROM companies WHERE id = ?').get(vehicle.company_id);
  const toCompany = db.prepare('SELECT id, trade_name, active FROM companies WHERE id = ?').get(targetCompanyId);
  if (!toCompany || !toCompany.active) {
    return res.status(404).json({ error: 'Transportadora de destino não encontrada ou inativa.' });
  }

  db.exec('BEGIN');
  try {
    db.prepare('UPDATE vehicles SET company_id = ? WHERE id = ?').run(targetCompanyId, vehicleId);
    db.prepare(
      `INSERT INTO vehicle_transfers (vehicle_id, from_company_id, to_company_id, transferred_by_user_id, notes)
       VALUES (?, ?, ?, ?, ?)`
    ).run(vehicleId, vehicle.company_id, targetCompanyId, req.user.id, String(notes || '').trim());

    addTimelineEvent({
      companyId: vehicle.company_id,
      vehicleId,
      userId: req.user.id,
      eventType: 'SISTEMA',
      title: `Veículo ${vehicle.plate} transferido para ${toCompany.trade_name}`,
      description: notes ? `Motivo/Obs: ${notes}` : 'Histórico preservado no veículo.',
    });
    addTimelineEvent({
      companyId: targetCompanyId,
      vehicleId,
      userId: req.user.id,
      eventType: 'SISTEMA',
      title: `Veículo ${vehicle.plate} recebido de ${fromCompany.trade_name}`,
      description: notes ? `Motivo/Obs: ${notes}` : 'Veículo transferido com histórico completo.',
    });
    db.exec('COMMIT');
  } catch (err) {
    db.exec('ROLLBACK');
    throw err;
  }

  res.json({ success: true, vehicle: db.prepare('SELECT * FROM vehicles WHERE id = ?').get(vehicleId) });
});

// ==================== QUOTES (ORÇAMENTOS) ====================
const QUOTE_STAGES = ['Rascunho', 'Enviado', 'Em Negociação', 'Aprovado', 'Recusado'];

app.get('/api/quotes', requireAuth, (req, res) => {
  const includeInactive = req.query.includeInactive === 'true';
  let sql = `
    SELECT q.*,
      c.trade_name as company_name, c.legal_name as company_legal_name, c.cnpj as company_cnpj, c.phone as company_phone,
      v.plate, v.vehicle_type, v.brand_model, v.current_km,
      ct.name as contact_name, ct.role_title as contact_role, ct.phone as contact_phone,
      u.name as created_by_name
    FROM quotes q
    JOIN companies c ON c.id = q.company_id
    JOIN vehicles v ON v.id = q.vehicle_id
    LEFT JOIN contacts ct ON ct.id = q.contact_id
    LEFT JOIN users u ON u.id = q.created_by_user_id
    WHERE 1=1
  `;
  if (!includeInactive) sql += ' AND q.active = 1';
  sql += ' ORDER BY q.created_at DESC, q.id DESC';
  const quotes = db.prepare(sql).all();

  const itemsStmt = db.prepare('SELECT * FROM quote_items WHERE quote_id = ? ORDER BY id ASC');
  for (const q of quotes) {
    q.items = itemsStmt.all(q.id);
  }
  res.json(quotes);
});

app.get('/api/quotes/:id', requireAuth, (req, res) => {
  const id = Number(req.params.id);
  const quote = db
    .prepare(
      `SELECT q.*,
        c.trade_name as company_name, c.legal_name as company_legal_name, c.cnpj as company_cnpj, c.phone as company_phone, c.email as company_email, c.address as company_address,
        v.plate, v.vehicle_type, v.brand_model, v.year as vehicle_year, v.current_km,
        ct.name as contact_name, ct.role_title as contact_role, ct.phone as contact_phone, ct.email as contact_email,
        u.name as created_by_name
       FROM quotes q
       JOIN companies c ON c.id = q.company_id
       JOIN vehicles v ON v.id = q.vehicle_id
       LEFT JOIN contacts ct ON ct.id = q.contact_id
       LEFT JOIN users u ON u.id = q.created_by_user_id
       WHERE q.id = ?`
    )
    .get(id);
  if (!quote) return res.status(404).json({ error: 'Orçamento não encontrado.' });
  quote.items = db.prepare('SELECT * FROM quote_items WHERE quote_id = ? ORDER BY id ASC').all(id);
  res.json(quote);
});

app.post('/api/quotes', requireAuth, (req, res) => {
  const {
    company_id,
    vehicle_id,
    contact_id,
    stage = 'Rascunho',
    discount_type = 'FIXED',
    discount_value = 0,
    valid_until = '',
    notes = '',
    items = [],
  } = req.body || {};

  if (!company_id || !vehicle_id) {
    return res.status(400).json({ error: 'Selecione a transportadora e o veículo.' });
  }
  if (!QUOTE_STAGES.includes(stage)) {
    return res.status(400).json({ error: 'Etapa de orçamento inválida.' });
  }
  if (!Array.isArray(items) || items.length === 0) {
    return res.status(400).json({ error: 'Adicione ao menos uma peça ou serviço ao orçamento.' });
  }

  const { computedItems, subtotal, total } = calculateTotals(items, discount_type, discount_value);
  const code = nextCode('quotes', 'ORC');

  db.exec('BEGIN');
  try {
    const info = db
      .prepare(
        `INSERT INTO quotes (code, company_id, vehicle_id, contact_id, created_by_user_id, stage, discount_type, discount_value, subtotal, total, valid_until, notes)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
      )
      .run(
        code,
        Number(company_id),
        Number(vehicle_id),
        contact_id ? Number(contact_id) : null,
        req.user.id,
        stage,
        discount_type === 'PERCENT' ? 'PERCENT' : 'FIXED',
        Number(discount_value) || 0,
        subtotal,
        total,
        String(valid_until || ''),
        String(notes || '').trim()
      );

    const quoteId = info.lastInsertRowid;
    const insItem = db.prepare(
      'INSERT INTO quote_items (quote_id, item_type, description, quantity, unit_price, total_price) VALUES (?, ?, ?, ?, ?, ?)'
    );
    for (const it of computedItems) {
      insItem.run(quoteId, it.item_type, it.description, it.quantity, it.unit_price, it.total_price);
    }

    addTimelineEvent({
      companyId: Number(company_id),
      vehicleId: Number(vehicle_id),
      userId: req.user.id,
      eventType: 'SISTEMA',
      title: `Orçamento ${code} criado (${stage})`,
      description: `Valor total: R$ ${total.toFixed(2).replace('.', ',')}`,
    });

    db.exec('COMMIT');
    const created = db.prepare('SELECT * FROM quotes WHERE id = ?').get(quoteId);
    created.items = db.prepare('SELECT * FROM quote_items WHERE quote_id = ?').all(quoteId);
    res.status(201).json(created);
  } catch (err) {
    db.exec('ROLLBACK');
    throw err;
  }
});

app.put('/api/quotes/:id', requireAuth, (req, res) => {
  const id = Number(req.params.id);
  const quote = db.prepare('SELECT * FROM quotes WHERE id = ?').get(id);
  if (!quote) return res.status(404).json({ error: 'Orçamento não encontrado.' });

  const {
    company_id,
    vehicle_id,
    contact_id,
    discount_type = quote.discount_type,
    discount_value = quote.discount_value,
    valid_until = quote.valid_until,
    notes = quote.notes,
    items,
  } = req.body || {};

  const currentItems = Array.isArray(items)
    ? items
    : db.prepare('SELECT * FROM quote_items WHERE quote_id = ?').all(id);

  if (currentItems.length === 0) {
    return res.status(400).json({ error: 'O orçamento precisa ter ao menos um item.' });
  }

  const { computedItems, subtotal, total } = calculateTotals(currentItems, discount_type, discount_value);

  db.exec('BEGIN');
  try {
    db.prepare(
      `UPDATE quotes
       SET company_id = ?, vehicle_id = ?, contact_id = ?, discount_type = ?, discount_value = ?,
           subtotal = ?, total = ?, valid_until = ?, notes = ?, updated_at = datetime('now', 'localtime')
       WHERE id = ?`
    ).run(
      company_id ? Number(company_id) : quote.company_id,
      vehicle_id ? Number(vehicle_id) : quote.vehicle_id,
      contact_id !== undefined ? (contact_id ? Number(contact_id) : null) : quote.contact_id,
      discount_type === 'PERCENT' ? 'PERCENT' : 'FIXED',
      Number(discount_value) || 0,
      subtotal,
      total,
      String(valid_until || ''),
      String(notes || '').trim(),
      id
    );

    if (Array.isArray(items)) {
      db.prepare('DELETE FROM quote_items WHERE quote_id = ?').run(id);
      const insItem = db.prepare(
        'INSERT INTO quote_items (quote_id, item_type, description, quantity, unit_price, total_price) VALUES (?, ?, ?, ?, ?, ?)'
      );
      for (const it of computedItems) {
        insItem.run(id, it.item_type, it.description, it.quantity, it.unit_price, it.total_price);
      }
    }

    db.exec('COMMIT');
    const updated = db.prepare('SELECT * FROM quotes WHERE id = ?').get(id);
    updated.items = db.prepare('SELECT * FROM quote_items WHERE quote_id = ?').all(id);
    res.json(updated);
  } catch (err) {
    db.exec('ROLLBACK');
    throw err;
  }
});

app.patch('/api/quotes/:id/stage', requireAuth, (req, res) => {
  const id = Number(req.params.id);
  const { stage, refusal_reason = '', refusal_notes = '' } = req.body || {};
  if (!QUOTE_STAGES.includes(stage)) {
    return res.status(400).json({ error: 'Etapa inválida.' });
  }
  const quote = db.prepare('SELECT * FROM quotes WHERE id = ?').get(id);
  if (!quote) return res.status(404).json({ error: 'Orçamento não encontrado.' });

  if (stage === 'Recusado' && !String(refusal_reason).trim()) {
    return res.status(400).json({ error: 'É obrigatório informar o motivo da recusa.' });
  }

  db.prepare(
    `UPDATE quotes
     SET stage = ?, refusal_reason = ?, refusal_notes = ?, updated_at = datetime('now', 'localtime')
     WHERE id = ?`
  ).run(
    stage,
    stage === 'Recusado' ? String(refusal_reason).trim() : '',
    stage === 'Recusado' ? String(refusal_notes || '').trim() : '',
    id
  );

  addTimelineEvent({
    companyId: quote.company_id,
    vehicleId: quote.vehicle_id,
    userId: req.user.id,
    eventType: 'SISTEMA',
    title: `Orçamento ${quote.code} movido para ${stage}`,
    description: stage === 'Recusado' ? `Motivo: ${refusal_reason}` : '',
  });

  res.json(db.prepare('SELECT * FROM quotes WHERE id = ?').get(id));
});

app.patch('/api/quotes/:id/toggle-active', requireAuth, (req, res) => {
  const id = Number(req.params.id);
  const q = db.prepare('SELECT id, active FROM quotes WHERE id = ?').get(id);
  if (!q) return res.status(404).json({ error: 'Orçamento não encontrado.' });
  const next = q.active ? 0 : 1;
  db.prepare('UPDATE quotes SET active = ? WHERE id = ?').run(next, id);
  res.json({ id, active: next });
});

app.post('/api/quotes/:id/convert-to-os', requireAuth, (req, res) => {
  const quoteId = Number(req.params.id);
  const quote = db.prepare('SELECT * FROM quotes WHERE id = ?').get(quoteId);
  if (!quote) return res.status(404).json({ error: 'Orçamento não encontrado.' });

  if (quote.converted_os_id) {
    const existingOs = db.prepare('SELECT * FROM service_orders WHERE id = ?').get(quote.converted_os_id);
    return res.status(409).json({
      error: `Este orçamento já foi convertido na OS ${existingOs?.code || quote.converted_os_id}.`,
      service_order: existingOs,
    });
  }

  const {
    entry_km,
    km_alert_acknowledged = false,
    entry_driver_name = '',
    entry_damage_notes = '',
  } = req.body || {};

  const vehicle = db.prepare('SELECT * FROM vehicles WHERE id = ?').get(quote.vehicle_id);
  const parsedKm = Number(entry_km);
  if (entry_km === undefined || entry_km === '' || Number.isNaN(parsedKm) || parsedKm < 0) {
    return res.status(400).json({ error: 'Informe a quilometragem de entrada do veículo.' });
  }
  if (parsedKm < vehicle.current_km && !km_alert_acknowledged) {
    return res.status(409).json({
      code: 'KM_LOWER_THAN_LAST',
      error: `A quilometragem informada (${parsedKm} km) é menor que a última registrada (${vehicle.current_km} km). Confirme para prosseguir.`,
      last_km: vehicle.current_km,
    });
  }
  if (!String(entry_driver_name).trim()) {
    return res.status(400).json({ error: 'Informe o motorista que entregou o veículo.' });
  }

  const quoteItems = db.prepare('SELECT * FROM quote_items WHERE quote_id = ?').all(quoteId);
  const osCode = nextCode('service_orders', 'OS');

  db.exec('BEGIN');
  try {
    // Ensure quote stage is Aprovado
    if (quote.stage !== 'Aprovado') {
      db.prepare("UPDATE quotes SET stage = 'Aprovado', updated_at = datetime('now', 'localtime') WHERE id = ?").run(quoteId);
    }

    const osInfo = db
      .prepare(
        `INSERT INTO service_orders (
          code, quote_id, company_id, vehicle_id, created_by_user_id, stage,
          entry_km, km_alert_acknowledged, entry_driver_name, entry_damage_notes,
          discount_type, discount_value, subtotal, total, notes
        ) VALUES (?, ?, ?, ?, ?, 'Aguardando Peça', ?, ?, ?, ?, ?, ?, ?, ?, ?)`
      )
      .run(
        osCode,
        quoteId,
        quote.company_id,
        quote.vehicle_id,
        req.user.id,
        parsedKm,
        parsedKm < vehicle.current_km ? 1 : 0,
        String(entry_driver_name).trim(),
        String(entry_damage_notes || '').trim(),
        quote.discount_type,
        quote.discount_value,
        quote.subtotal,
        quote.total,
        quote.notes
      );

    const osId = osInfo.lastInsertRowid;
    const insItem = db.prepare(
      'INSERT INTO service_order_items (service_order_id, item_type, description, quantity, unit_price, total_price) VALUES (?, ?, ?, ?, ?, ?)'
    );
    for (const it of quoteItems) {
      insItem.run(osId, it.item_type, it.description, it.quantity, it.unit_price, it.total_price);
    }

    db.prepare('UPDATE quotes SET converted_os_id = ? WHERE id = ?').run(osId, quoteId);

    if (parsedKm > vehicle.current_km) {
      db.prepare('UPDATE vehicles SET current_km = ? WHERE id = ?').run(parsedKm, vehicle.id);
    }

    addTimelineEvent({
      companyId: quote.company_id,
      vehicleId: quote.vehicle_id,
      userId: req.user.id,
      eventType: 'SISTEMA',
      title: `OS ${osCode} aberta a partir do orçamento ${quote.code}`,
      description: `Entrada: ${parsedKm.toLocaleString('pt-BR')} km • Motorista: ${String(entry_driver_name).trim()}`,
    });

    db.exec('COMMIT');
    const createdOs = db.prepare('SELECT * FROM service_orders WHERE id = ?').get(osId);
    createdOs.items = db.prepare('SELECT * FROM service_order_items WHERE service_order_id = ?').all(osId);
    res.status(201).json(createdOs);
  } catch (err) {
    db.exec('ROLLBACK');
    throw err;
  }
});

// ==================== SERVICE ORDERS (ORDENS DE SERVIÇO) ====================
const OS_STAGES = ['Aguardando Peça', 'Em Execução', 'Em Teste', 'Pronta', 'Entregue'];

app.get('/api/service-orders', requireAuth, (req, res) => {
  const includeInactive = req.query.includeInactive === 'true';
  let sql = `
    SELECT so.*,
      c.trade_name as company_name, c.legal_name as company_legal_name, c.cnpj as company_cnpj, c.phone as company_phone,
      v.plate, v.vehicle_type, v.brand_model, v.current_km,
      q.code as quote_code,
      u.name as created_by_name
    FROM service_orders so
    JOIN companies c ON c.id = so.company_id
    JOIN vehicles v ON v.id = so.vehicle_id
    LEFT JOIN quotes q ON q.id = so.quote_id
    LEFT JOIN users u ON u.id = so.created_by_user_id
    WHERE 1=1
  `;
  if (!includeInactive) sql += ' AND so.active = 1';
  sql += ' ORDER BY so.created_at DESC, so.id DESC';
  const rows = db.prepare(sql).all();
  const itemsStmt = db.prepare('SELECT * FROM service_order_items WHERE service_order_id = ? ORDER BY id ASC');
  for (const r of rows) {
    r.items = itemsStmt.all(r.id);
  }
  res.json(rows);
});

app.get('/api/service-orders/:id', requireAuth, (req, res) => {
  const id = Number(req.params.id);
  const so = db
    .prepare(
      `SELECT so.*,
        c.trade_name as company_name, c.legal_name as company_legal_name, c.cnpj as company_cnpj, c.phone as company_phone, c.email as company_email, c.address as company_address,
        v.plate, v.vehicle_type, v.brand_model, v.year as vehicle_year, v.current_km,
        q.code as quote_code,
        u.name as created_by_name
       FROM service_orders so
       JOIN companies c ON c.id = so.company_id
       JOIN vehicles v ON v.id = so.vehicle_id
       LEFT JOIN quotes q ON q.id = so.quote_id
       LEFT JOIN users u ON u.id = so.created_by_user_id
       WHERE so.id = ?`
    )
    .get(id);
  if (!so) return res.status(404).json({ error: 'Ordem de Serviço não encontrada.' });
  so.items = db.prepare('SELECT * FROM service_order_items WHERE service_order_id = ? ORDER BY id ASC').all(id);
  res.json(so);
});

app.post('/api/service-orders', requireAuth, (req, res) => {
  const {
    company_id,
    vehicle_id,
    entry_km,
    km_alert_acknowledged = false,
    entry_driver_name,
    entry_damage_notes = '',
    discount_type = 'FIXED',
    discount_value = 0,
    notes = '',
    items = [],
  } = req.body || {};

  if (!company_id || !vehicle_id || !entry_driver_name) {
    return res.status(400).json({ error: 'Transportadora, veículo e motorista de entrada são obrigatórios.' });
  }
  const vehicle = db.prepare('SELECT * FROM vehicles WHERE id = ?').get(Number(vehicle_id));
  if (!vehicle) return res.status(404).json({ error: 'Veículo não encontrado.' });

  const parsedKm = Number(entry_km);
  if (Number.isNaN(parsedKm) || parsedKm < 0) {
    return res.status(400).json({ error: 'Quilometragem inválida.' });
  }
  if (parsedKm < vehicle.current_km && !km_alert_acknowledged) {
    return res.status(409).json({
      code: 'KM_LOWER_THAN_LAST',
      error: `A quilometragem informada (${parsedKm} km) é menor que a última registrada (${vehicle.current_km} km). Confirme para prosseguir.`,
      last_km: vehicle.current_km,
    });
  }

  const { computedItems, subtotal, total } = calculateTotals(items, discount_type, discount_value);
  const code = nextCode('service_orders', 'OS');

  db.exec('BEGIN');
  try {
    const info = db
      .prepare(
        `INSERT INTO service_orders (
          code, company_id, vehicle_id, created_by_user_id, stage,
          entry_km, km_alert_acknowledged, entry_driver_name, entry_damage_notes,
          discount_type, discount_value, subtotal, total, notes
        ) VALUES (?, ?, ?, ?, 'Aguardando Peça', ?, ?, ?, ?, ?, ?, ?, ?, ?)`
      )
      .run(
        code,
        Number(company_id),
        Number(vehicle_id),
        req.user.id,
        parsedKm,
        parsedKm < vehicle.current_km ? 1 : 0,
        String(entry_driver_name).trim(),
        String(entry_damage_notes || '').trim(),
        discount_type === 'PERCENT' ? 'PERCENT' : 'FIXED',
        Number(discount_value) || 0,
        subtotal,
        total,
        String(notes || '').trim()
      );

    const osId = info.lastInsertRowid;
    const insItem = db.prepare(
      'INSERT INTO service_order_items (service_order_id, item_type, description, quantity, unit_price, total_price) VALUES (?, ?, ?, ?, ?, ?)'
    );
    for (const it of computedItems) {
      insItem.run(osId, it.item_type, it.description, it.quantity, it.unit_price, it.total_price);
    }

    if (parsedKm > vehicle.current_km) {
      db.prepare('UPDATE vehicles SET current_km = ? WHERE id = ?').run(parsedKm, vehicle.id);
    }

    addTimelineEvent({
      companyId: Number(company_id),
      vehicleId: Number(vehicle_id),
      userId: req.user.id,
      eventType: 'SISTEMA',
      title: `OS ${code} aberta`,
      description: `Entrada: ${parsedKm.toLocaleString('pt-BR')} km • Motorista: ${String(entry_driver_name).trim()}`,
    });

    db.exec('COMMIT');
    const created = db.prepare('SELECT * FROM service_orders WHERE id = ?').get(osId);
    created.items = db.prepare('SELECT * FROM service_order_items WHERE service_order_id = ?').all(osId);
    res.status(201).json(created);
  } catch (err) {
    db.exec('ROLLBACK');
    throw err;
  }
});

app.patch('/api/service-orders/:id/stage', requireAuth, (req, res) => {
  const id = Number(req.params.id);
  const {
    stage,
    exit_driver_name = '',
    preventive_days = 90,
    preventive_date = '',
    predicted_km = null,
    preventive_notes = '',
  } = req.body || {};

  if (!OS_STAGES.includes(stage)) {
    return res.status(400).json({ error: 'Etapa de OS inválida.' });
  }
  const so = db.prepare('SELECT * FROM service_orders WHERE id = ?').get(id);
  if (!so) return res.status(404).json({ error: 'OS não encontrada.' });

  if (stage === 'Entregue' && !String(exit_driver_name).trim()) {
    return res.status(400).json({ error: 'Informe o motorista que retirou o veículo na entrega.' });
  }

  const vehicle = db.prepare('SELECT * FROM vehicles WHERE id = ?').get(so.vehicle_id);

  db.exec('BEGIN');
  try {
    if (stage === 'Entregue') {
      const today = todayIso();
      const dueDate = preventive_date || addDaysIso(today, Number(preventive_days) || 90);
      db.prepare(
        `UPDATE service_orders
         SET stage = 'Entregue', exit_driver_name = ?, delivered_at = datetime('now', 'localtime'), updated_at = datetime('now', 'localtime')
         WHERE id = ?`
      ).run(String(exit_driver_name).trim(), id);

      // Schedule automatic preventive reminder
      const predKm = predicted_km !== null && predicted_km !== '' ? Number(predicted_km) : null;
      db.prepare(
        `INSERT INTO follow_ups (company_id, vehicle_id, service_order_id, assigned_user_id, kind, title, description, due_date, predicted_km, status)
         VALUES (?, ?, ?, ?, 'PREVENTIVA', ?, ?, ?, ?, 'PENDENTE')`
      ).run(
        so.company_id,
        so.vehicle_id,
        so.id,
        req.user.id,
        `Preventiva — ${vehicle.plate} (${vehicle.brand_model})`,
        preventive_notes
          ? String(preventive_notes).trim()
          : `Retorno preventivo agendado na entrega da ${so.code}.`,
        dueDate,
        predKm
      );

      addTimelineEvent({
        companyId: so.company_id,
        vehicleId: so.vehicle_id,
        userId: req.user.id,
        eventType: 'SISTEMA',
        title: `OS ${so.code} entregue para ${String(exit_driver_name).trim()}`,
        description: `Preventiva agendada para ${dueDate}${predKm ? ` ou ${predKm.toLocaleString('pt-BR')} km` : ''}.`,
      });
    } else {
      db.prepare("UPDATE service_orders SET stage = ?, updated_at = datetime('now', 'localtime') WHERE id = ?").run(
        stage,
        id
      );
      addTimelineEvent({
        companyId: so.company_id,
        vehicleId: so.vehicle_id,
        userId: req.user.id,
        eventType: 'SISTEMA',
        title: `OS ${so.code} atualizada para ${stage}`,
        description: '',
      });
    }

    db.exec('COMMIT');
    res.json(db.prepare('SELECT * FROM service_orders WHERE id = ?').get(id));
  } catch (err) {
    db.exec('ROLLBACK');
    throw err;
  }
});

app.patch('/api/service-orders/:id/toggle-active', requireAuth, (req, res) => {
  const id = Number(req.params.id);
  const so = db.prepare('SELECT id, active FROM service_orders WHERE id = ?').get(id);
  if (!so) return res.status(404).json({ error: 'OS não encontrada.' });
  const next = so.active ? 0 : 1;
  db.prepare('UPDATE service_orders SET active = ? WHERE id = ?').run(next, id);
  res.json({ id, active: next });
});

// ==================== TIMELINE ====================
app.get('/api/companies/:id/timeline', requireAuth, (req, res) => {
  const companyId = Number(req.params.id);
  const rows = db
    .prepare(
      `SELECT t.*, u.name as user_name, v.plate
       FROM timeline_events t
       LEFT JOIN users u ON u.id = t.user_id
       LEFT JOIN vehicles v ON v.id = t.vehicle_id
       WHERE t.company_id = ?
       ORDER BY t.created_at DESC, t.id DESC`
    )
    .all(companyId);
  res.json(rows);
});

app.post('/api/companies/:id/timeline', requireAuth, (req, res) => {
  const companyId = Number(req.params.id);
  const { event_type, title, description, vehicle_id } = req.body || {};
  if (!['LIGAÇÃO', 'WHATSAPP', 'VISITA', 'NOTA'].includes(event_type) || !title) {
    return res.status(400).json({ error: 'Tipo de contato e título são obrigatórios.' });
  }
  const info = db
    .prepare(
      `INSERT INTO timeline_events (company_id, vehicle_id, user_id, event_type, title, description)
       VALUES (?, ?, ?, ?, ?, ?)`
    )
    .run(
      companyId,
      vehicle_id ? Number(vehicle_id) : null,
      req.user.id,
      event_type,
      String(title).trim(),
      String(description || '').trim()
    );
  const created = db
    .prepare(
      `SELECT t.*, u.name as user_name, v.plate
       FROM timeline_events t
       LEFT JOIN users u ON u.id = t.user_id
       LEFT JOIN vehicles v ON v.id = t.vehicle_id
       WHERE t.id = ?`
    )
    .get(info.lastInsertRowid);
  res.status(201).json(created);
});

// ==================== FOLLOW-UPS & PREVENTIVAS ====================
app.get('/api/follow-ups', requireAuth, (req, res) => {
  const filter = String(req.query.filter || 'today'); // today | all | completed
  const today = todayIso();

  let sql = `
    SELECT f.*,
      c.trade_name as company_name, c.phone as company_phone,
      v.plate, v.brand_model, v.current_km,
      q.code as quote_code,
      so.code as os_code,
      (SELECT ct.phone FROM contacts ct WHERE ct.company_id = c.id AND ct.active = 1 ORDER BY ct.is_primary DESC, ct.id ASC LIMIT 1) as primary_contact_phone,
      (SELECT ct.name FROM contacts ct WHERE ct.company_id = c.id AND ct.active = 1 ORDER BY ct.is_primary DESC, ct.id ASC LIMIT 1) as primary_contact_name
    FROM follow_ups f
    JOIN companies c ON c.id = f.company_id
    LEFT JOIN vehicles v ON v.id = f.vehicle_id
    LEFT JOIN quotes q ON q.id = f.quote_id
    LEFT JOIN service_orders so ON so.id = f.service_order_id
    WHERE f.active = 1
  `;

  if (filter === 'today') {
    sql += ` AND f.status = 'PENDENTE' AND f.due_date <= '${today}'`;
  } else if (filter === 'pending') {
    sql += ` AND f.status = 'PENDENTE'`;
  } else if (filter === 'completed') {
    sql += ` AND f.status = 'CONCLUIDO'`;
  }

  sql += ' ORDER BY f.status ASC, f.due_date ASC, f.id DESC';
  res.json(db.prepare(sql).all());
});

app.post('/api/follow-ups', requireAuth, (req, res) => {
  const { company_id, vehicle_id, quote_id, kind = 'FOLLOW_UP', title, description = '', due_date, predicted_km = null } =
    req.body || {};
  if (!company_id || !title || !due_date) {
    return res.status(400).json({ error: 'Transportadora, título e data prevista são obrigatórios.' });
  }
  const info = db
    .prepare(
      `INSERT INTO follow_ups (company_id, vehicle_id, quote_id, assigned_user_id, kind, title, description, due_date, predicted_km, status)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 'PENDENTE')`
    )
    .run(
      Number(company_id),
      vehicle_id ? Number(vehicle_id) : null,
      quote_id ? Number(quote_id) : null,
      req.user.id,
      kind === 'PREVENTIVA' ? 'PREVENTIVA' : 'FOLLOW_UP',
      String(title).trim(),
      String(description || '').trim(),
      String(due_date),
      predicted_km !== null && predicted_km !== '' ? Number(predicted_km) : null
    );
  res.status(201).json(db.prepare('SELECT * FROM follow_ups WHERE id = ?').get(info.lastInsertRowid));
});

app.patch('/api/follow-ups/:id/complete', requireAuth, (req, res) => {
  const id = Number(req.params.id);
  const { completion_notes = '' } = req.body || {};
  const fu = db.prepare('SELECT * FROM follow_ups WHERE id = ?').get(id);
  if (!fu) return res.status(404).json({ error: 'Item não encontrado.' });

  db.prepare(
    "UPDATE follow_ups SET status = 'CONCLUIDO', completed_at = datetime('now', 'localtime'), completion_notes = ? WHERE id = ?"
  ).run(String(completion_notes || '').trim(), id);

  addTimelineEvent({
    companyId: fu.company_id,
    vehicleId: fu.vehicle_id,
    userId: req.user.id,
    eventType: 'NOTA',
    title: `${fu.kind === 'PREVENTIVA' ? 'Preventiva' : 'Follow-up'} concluído: ${fu.title}`,
    description: completion_notes ? String(completion_notes).trim() : 'Marcado como concluído na agenda diária.',
  });

  res.json(db.prepare('SELECT * FROM follow_ups WHERE id = ?').get(id));
});

app.patch('/api/follow-ups/:id/reschedule', requireAuth, (req, res) => {
  const id = Number(req.params.id);
  const { due_date, notes = '' } = req.body || {};
  if (!due_date) return res.status(400).json({ error: 'Informe a nova data.' });
  const fu = db.prepare('SELECT * FROM follow_ups WHERE id = ?').get(id);
  if (!fu) return res.status(404).json({ error: 'Item não encontrado.' });

  db.prepare("UPDATE follow_ups SET due_date = ?, status = 'PENDENTE' WHERE id = ?").run(String(due_date), id);

  addTimelineEvent({
    companyId: fu.company_id,
    vehicleId: fu.vehicle_id,
    userId: req.user.id,
    eventType: 'NOTA',
    title: `${fu.kind === 'PREVENTIVA' ? 'Preventiva' : 'Follow-up'} reagendado para ${due_date}`,
    description: notes ? String(notes).trim() : fu.title,
  });

  res.json(db.prepare('SELECT * FROM follow_ups WHERE id = ?').get(id));
});

app.patch('/api/follow-ups/:id/toggle-active', requireAuth, (req, res) => {
  const id = Number(req.params.id);
  const fu = db.prepare('SELECT id, active FROM follow_ups WHERE id = ?').get(id);
  if (!fu) return res.status(404).json({ error: 'Item não encontrado.' });
  const next = fu.active ? 0 : 1;
  db.prepare('UPDATE follow_ups SET active = ? WHERE id = ?').run(next, id);
  res.json({ id, active: next });
});

// ==================== MANAGER DASHBOARD (ADMIN ONLY) ====================
app.get('/api/dashboard', requireAuth, requireAdmin, (req, res) => {
  const quotesSummary = db
    .prepare(
      `SELECT
        COUNT(*) as total_quotes,
        COALESCE(SUM(total), 0) as total_quoted_value,
        SUM(CASE WHEN stage = 'Aprovado' THEN 1 ELSE 0 END) as approved_count,
        COALESCE(SUM(CASE WHEN stage = 'Aprovado' THEN total ELSE 0 END), 0) as approved_value,
        SUM(CASE WHEN stage = 'Recusado' THEN 1 ELSE 0 END) as refused_count,
        COALESCE(SUM(CASE WHEN stage = 'Recusado' THEN total ELSE 0 END), 0) as refused_value
       FROM quotes
       WHERE active = 1`
    )
    .get();

  const decidedCount = (quotesSummary.approved_count || 0) + (quotesSummary.refused_count || 0);
  const conversionRate =
    quotesSummary.total_quotes > 0
      ? Number(((quotesSummary.approved_count / quotesSummary.total_quotes) * 100).toFixed(1))
      : 0;
  const decidedConversionRate =
    decidedCount > 0 ? Number(((quotesSummary.approved_count / decidedCount) * 100).toFixed(1)) : 0;

  const quotesByStage = db
    .prepare(
      `SELECT stage, COUNT(*) as count, COALESCE(SUM(total), 0) as value
       FROM quotes WHERE active = 1 GROUP BY stage`
    )
    .all();

  const osByStage = db
    .prepare(
      `SELECT stage, COUNT(*) as count, COALESCE(SUM(total), 0) as value
       FROM service_orders WHERE active = 1 GROUP BY stage`
    )
    .all();

  const refusalReasons = db
    .prepare(
      `SELECT refusal_reason as reason, COUNT(*) as count, COALESCE(SUM(total), 0) as lost_value
       FROM quotes
       WHERE active = 1 AND stage = 'Recusado' AND refusal_reason != ''
       GROUP BY refusal_reason
       ORDER BY count DESC`
    )
    .all();

  const today = todayIso();
  const pendingToday = db
    .prepare(
      `SELECT COUNT(*) as count FROM follow_ups
       WHERE active = 1 AND status = 'PENDENTE' AND due_date <= ?`
    )
    .get(today).count;

  const activeCompanies = db.prepare('SELECT COUNT(*) as count FROM companies WHERE active = 1').get().count;
  const activeVehicles = db.prepare('SELECT COUNT(*) as count FROM vehicles WHERE active = 1').get().count;

  res.json({
    quotesSummary: {
      ...quotesSummary,
      conversion_rate: conversionRate,
      decided_conversion_rate: decidedConversionRate,
    },
    quotesByStage,
    osByStage,
    refusalReasons,
    pendingToday,
    activeCompanies,
    activeVehicles,
  });
});

// Serve built frontend in production if dist exists
const __dirname = path.dirname(fileURLToPath(import.meta.url));
const distDir = path.join(__dirname, '..', 'dist');
if (fs.existsSync(distDir)) {
  app.use(express.static(distDir));
  app.get('/{*splat}', (req, res) => {
    if (req.path.startsWith('/api')) {
      return res.status(404).json({ error: 'Rota não encontrada.' });
    }
    res.sendFile(path.join(distDir, 'index.html'));
  });
}

const PORT = process.env.PORT || 3010;
app.listen(PORT, () => {
  console.log(`TruckCRM API rodando em http://localhost:${PORT}`);
});
