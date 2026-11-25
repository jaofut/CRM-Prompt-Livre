import { db } from './db.js';
import { hashPassword } from './auth.js';
import { addDaysIso, todayIso } from './utils.js';

export function seedIfEmpty() {
  const count = db.prepare('SELECT COUNT(*) as c FROM users').get().c;
  if (count > 0) return;

  const adminPass = hashPassword('admin123');
  const atendentePass = hashPassword('atendente123');

  db.prepare(
    'INSERT INTO users (name, email, password_hash, role, active) VALUES (?, ?, ?, ?, 1)'
  ).run('Carlos Eduardo (Gerente)', 'gerente@oficinapesada.com.br', adminPass, 'ADMIN');

  db.prepare(
    'INSERT INTO users (name, email, password_hash, role, active) VALUES (?, ?, ?, ?, 1)'
  ).run('Mariana Souza (Consultora)', 'atendente@oficinapesada.com.br', atendentePass, 'ATTENDANT');

  // Companies with valid CNPJs
  const c1 = db
    .prepare(
      `INSERT INTO companies (legal_name, trade_name, cnpj, phone, email, address, notes)
       VALUES (?, ?, ?, ?, ?, ?, ?)`
    )
    .run(
      'Transportadora Rodovia Sul Ltda',
      'Rodovia Sul Logística',
      '11222333000181',
      '(11) 98765-4321',
      'frota@rodoviasul.com.br',
      'Av. Marginal Tietê, 4500 - São Paulo/SP',
      'Cliente contrato frota pesada. Prioridade em caminhões Volvo e Scania.'
    ).lastInsertRowid;

  const c2 = db
    .prepare(
      `INSERT INTO companies (legal_name, trade_name, cnpj, phone, email, address, notes)
       VALUES (?, ?, ?, ?, ?, ?, ?)`
    )
    .run(
      'Expresso Horizonte Transportes S.A.',
      'Expresso Horizonte',
      '11444777000161',
      '(19) 99123-4567',
      'manutencao@expressohorizonte.com.br',
      'Rod. Anhanguera, Km 98 - Campinas/SP',
      'Opera ônibus rodoviários e carretas baú.'
    ).lastInsertRowid;

  const c3 = db
    .prepare(
      `INSERT INTO companies (legal_name, trade_name, cnpj, phone, email, address, notes)
       VALUES (?, ?, ?, ?, ?, ?, ?)`
    )
    .run(
      'Carga Pesada Brasil EIRELI',
      'Carga Pesada Brasil',
      '45997418000153',
      '(11) 97777-8888',
      'contato@cargapesadabr.com.br',
      'Rua do Porto, 120 - Santos/SP',
      'Frota portuária de cavalos mecânicos e carretas porta-container.'
    ).lastInsertRowid;

  // Contacts
  const ct1 = db
    .prepare(
      'INSERT INTO contacts (company_id, name, role_title, phone, email, is_primary) VALUES (?, ?, ?, ?, ?, 1)'
    )
    .run(c1, 'Roberto Almeida', 'Gestor de Frota', '11987654321', 'roberto@rodoviasul.com.br')
    .lastInsertRowid;
  db.prepare(
    'INSERT INTO contacts (company_id, name, role_title, phone, email, is_primary) VALUES (?, ?, ?, ?, ?, 0)'
  ).run(c1, 'Fernanda Lima', 'Financeiro', '11987650000', 'financeiro@rodoviasul.com.br');

  const ct2 = db
    .prepare(
      'INSERT INTO contacts (company_id, name, role_title, phone, email, is_primary) VALUES (?, ?, ?, ?, ?, 1)'
    )
    .run(c2, 'Marcos Vinicius', 'Coordenador de Manutenção', '19991234567', 'marcos@expressohorizonte.com.br')
    .lastInsertRowid;

  const ct3 = db
    .prepare(
      'INSERT INTO contacts (company_id, name, role_title, phone, email, is_primary) VALUES (?, ?, ?, ?, ?, 1)'
    )
    .run(c3, 'Patrícia Gomes', 'Diretora Operacional', '11977778888', 'patricia@cargapesadabr.com.br')
    .lastInsertRowid;

  // Drivers
  db.prepare(
    'INSERT INTO drivers (company_id, name, cpf, cnh, phone) VALUES (?, ?, ?, ?, ?)'
  ).run(c1, 'João Batista da Silva', '123.456.789-00', '04589123456 (E)', '11999112233');
  db.prepare(
    'INSERT INTO drivers (company_id, name, cpf, cnh, phone) VALUES (?, ?, ?, ?, ?)'
  ).run(c1, 'Antônio Ferreira', '234.567.890-11', '09812345678 (E)', '11999223344');
  db.prepare(
    'INSERT INTO drivers (company_id, name, cpf, cnh, phone) VALUES (?, ?, ?, ?, ?)'
  ).run(c2, 'Lucas Mendes', '345.678.901-22', '01122334455 (D)', '19988112233');
  db.prepare(
    'INSERT INTO drivers (company_id, name, cpf, cnh, phone) VALUES (?, ?, ?, ?, ?)'
  ).run(c3, 'Sérgio Rocha', '456.789.012-33', '06677889900 (E)', '11977112233');

  // Vehicles
  const v1 = db
    .prepare(
      'INSERT INTO vehicles (company_id, plate, vehicle_type, brand_model, year, current_km, notes) VALUES (?, ?, ?, ?, ?, ?, ?)'
    )
    .run(c1, 'ABC1D23', 'Caminhão', 'Volvo FH 540 6x4', 2022, 245000, 'Revisão de caixa I-Shift feita aos 220mil km')
    .lastInsertRowid;

  const v2 = db
    .prepare(
      'INSERT INTO vehicles (company_id, plate, vehicle_type, brand_model, year, current_km, notes) VALUES (?, ?, ?, ?, ?, ?, ?)'
    )
    .run(c1, 'EFG4H56', 'Carreta', 'Randon Graneleira 3 Eixos', 2021, 180000, 'Freios a tambor')
    .lastInsertRowid;

  const v3 = db
    .prepare(
      'INSERT INTO vehicles (company_id, plate, vehicle_type, brand_model, year, current_km, notes) VALUES (?, ?, ?, ?, ?, ?, ?)'
    )
    .run(c2, 'IJK7L89', 'Ônibus', 'Marcopolo Paradiso G8 1800 DD', 2023, 132000, 'Chassi Scania K440')
    .lastInsertRowid;

  const v4 = db
    .prepare(
      'INSERT INTO vehicles (company_id, plate, vehicle_type, brand_model, year, current_km, notes) VALUES (?, ?, ?, ?, ?, ?, ?)'
    )
    .run(c3, 'MNO0P12', 'Caminhão', 'Scania R450 Highline', 2020, 412000, 'Operação severa porto')
    .lastInsertRowid;

  const today = todayIso();

  // Quotes across funnel stages
  const q1 = db
    .prepare(
      `INSERT INTO quotes (code, company_id, vehicle_id, contact_id, created_by_user_id, stage, discount_type, discount_value, subtotal, total, valid_until, notes)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    )
    .run(
      'ORC-2026-0001',
      c1,
      v1,
      ct1,
      2,
      'Aprovado',
      'FIXED',
      350,
      4850,
      4500,
      addDaysIso(today, 10),
      'Troca de embreagem e revisão sistema pneumático'
    ).lastInsertRowid;

  db.prepare(
    'INSERT INTO quote_items (quote_id, item_type, description, quantity, unit_price, total_price) VALUES (?, ?, ?, ?, ?, ?)'
  ).run(q1, 'PEÇA', 'Kit Embreagem Sachs Volvo FH 540', 1, 3200, 3200);
  db.prepare(
    'INSERT INTO quote_items (quote_id, item_type, description, quantity, unit_price, total_price) VALUES (?, ?, ?, ?, ?, ?)'
  ).run(q1, 'SERVIÇO', 'Mão de obra troca de embreagem + calibração', 1, 1650, 1650);

  const q2 = db
    .prepare(
      `INSERT INTO quotes (code, company_id, vehicle_id, contact_id, created_by_user_id, stage, discount_type, discount_value, subtotal, total, valid_until, notes)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    )
    .run(
      'ORC-2026-0002',
      c2,
      v3,
      ct2,
      2,
      'Enviado',
      'PERCENT',
      5,
      3400,
      3230,
      addDaysIso(today, 7),
      'Manutenção preventiva freios e suspensão traseira'
    ).lastInsertRowid;
  db.prepare(
    'INSERT INTO quote_items (quote_id, item_type, description, quantity, unit_price, total_price) VALUES (?, ?, ?, ?, ?, ?)'
  ).run(q2, 'PEÇA', 'Jogo de Pastilhas de Freio Scania K440', 2, 950, 1900);
  db.prepare(
    'INSERT INTO quote_items (quote_id, item_type, description, quantity, unit_price, total_price) VALUES (?, ?, ?, ?, ?, ?)'
  ).run(q2, 'SERVIÇO', 'Revisão sistema de freios ABS e bolsas de ar', 1, 1500, 1500);

  const q3 = db
    .prepare(
      `INSERT INTO quotes (code, company_id, vehicle_id, contact_id, created_by_user_id, stage, discount_type, discount_value, subtotal, total, valid_until, notes)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    )
    .run(
      'ORC-2026-0003',
      c3,
      v4,
      ct3,
      2,
      'Em Negociação',
      'FIXED',
      0,
      6200,
      6200,
      addDaysIso(today, 5),
      'Retífica de cabeçote e troca de bicos injetores'
    ).lastInsertRowid;
  db.prepare(
    'INSERT INTO quote_items (quote_id, item_type, description, quantity, unit_price, total_price) VALUES (?, ?, ?, ?, ?, ?)'
  ).run(q3, 'PEÇA', 'Jogo de Bicos Injetores Scania R450 (6 un)', 6, 750, 4500);
  db.prepare(
    'INSERT INTO quote_items (quote_id, item_type, description, quantity, unit_price, total_price) VALUES (?, ?, ?, ?, ?, ?)'
  ).run(q3, 'SERVIÇO', 'Mão de obra remoção, limpeza e teste em bancada', 1, 1700, 1700);

  const q4 = db
    .prepare(
      `INSERT INTO quotes (code, company_id, vehicle_id, contact_id, created_by_user_id, stage, discount_type, discount_value, subtotal, total, valid_until, notes, refusal_reason, refusal_notes)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    )
    .run(
      'ORC-2026-0004',
      c1,
      v2,
      ct1,
      2,
      'Recusado',
      'FIXED',
      0,
      2900,
      2900,
      addDaysIso(today, -3),
      'Reforma de assoalho da carreta',
      'Preço acima do orçamento',
      'Cliente fechou apenas troca de lonas em outro local por custo.'
    ).lastInsertRowid;
  db.prepare(
    'INSERT INTO quote_items (quote_id, item_type, description, quantity, unit_price, total_price) VALUES (?, ?, ?, ?, ?, ?)'
  ).run(q4, 'SERVIÇO', 'Reforma estrutural e troca de chapas assoalho', 1, 2900, 2900);

  const q5 = db
    .prepare(
      `INSERT INTO quotes (code, company_id, vehicle_id, contact_id, created_by_user_id, stage, discount_type, discount_value, subtotal, total, valid_until, notes)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    )
    .run(
      'ORC-2026-0005',
      c1,
      v2,
      ct1,
      2,
      'Rascunho',
      'FIXED',
      0,
      1480,
      1480,
      addDaysIso(today, 15),
      'Troca de lonas de freio e rolamentos 3º eixo'
    ).lastInsertRowid;
  db.prepare(
    'INSERT INTO quote_items (quote_id, item_type, description, quantity, unit_price, total_price) VALUES (?, ?, ?, ?, ?, ?)'
  ).run(q5, 'PEÇA', 'Jogo de Lonas + Rebites 3º Eixo', 2, 440, 880);
  db.prepare(
    'INSERT INTO quote_items (quote_id, item_type, description, quantity, unit_price, total_price) VALUES (?, ?, ?, ?, ?, ?)'
  ).run(q5, 'SERVIÇO', 'Troca de lonas e regulagem de cuícas', 1, 600, 600);

  // Service Order converted from q1
  const os1 = db
    .prepare(
      `INSERT INTO service_orders (code, quote_id, company_id, vehicle_id, created_by_user_id, stage, entry_km, km_alert_acknowledged, entry_driver_name, entry_damage_notes, discount_type, discount_value, subtotal, total, notes)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    )
    .run(
      'OS-2026-0001',
      q1,
      c1,
      v1,
      2,
      'Em Execução',
      245200,
      0,
      'João Batista da Silva',
      'Para-choque dianteiro com leve risco lado direito; lanternas OK.',
      'FIXED',
      350,
      4850,
      4500,
      'Convertida do orçamento ORC-2026-0001'
    ).lastInsertRowid;

  db.prepare('UPDATE quotes SET converted_os_id = ? WHERE id = ?').run(os1, q1);
  db.prepare('UPDATE vehicles SET current_km = ? WHERE id = ?').run(245200, v1);

  db.prepare(
    'INSERT INTO service_order_items (service_order_id, item_type, description, quantity, unit_price, total_price) VALUES (?, ?, ?, ?, ?, ?)'
  ).run(os1, 'PEÇA', 'Kit Embreagem Sachs Volvo FH 540', 1, 3200, 3200);
  db.prepare(
    'INSERT INTO service_order_items (service_order_id, item_type, description, quantity, unit_price, total_price) VALUES (?, ?, ?, ?, ?, ?)'
  ).run(os1, 'SERVIÇO', 'Mão de obra troca de embreagem + calibração', 1, 1650, 1650);

  // Timeline events
  db.prepare(
    'INSERT INTO timeline_events (company_id, vehicle_id, user_id, event_type, title, description) VALUES (?, ?, ?, ?, ?, ?)'
  ).run(c1, v1, 2, 'WHATSAPP', 'Envio de orçamento ORC-2026-0001', 'Enviado PDF para Roberto Almeida via WhatsApp Web.');
  db.prepare(
    'INSERT INTO timeline_events (company_id, vehicle_id, user_id, event_type, title, description) VALUES (?, ?, ?, ?, ?, ?)'
  ).run(c1, v1, 2, 'SISTEMA', 'OS-2026-0001 aberta', 'Orçamento aprovado e convertido em Ordem de Serviço.');
  db.prepare(
    'INSERT INTO timeline_events (company_id, vehicle_id, user_id, event_type, title, description) VALUES (?, ?, ?, ?, ?, ?)'
  ).run(c2, v3, 2, 'LIGAÇÃO', 'Alinhamento de preventiva', 'Ligado para Marcos sobre parada programada do Marcopolo G8.');

  // Follow-ups & Preventives for today
  db.prepare(
    `INSERT INTO follow_ups (company_id, vehicle_id, quote_id, assigned_user_id, kind, title, description, due_date, status)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'PENDENTE')`
  ).run(
    c2,
    v3,
    q2,
    2,
    'FOLLOW_UP',
    'Cobrar retorno do orçamento ORC-2026-0002',
    'Confirmar com Marcos Vinicius se a diretoria aprovou a revisão de freios.',
    today
  );

  db.prepare(
    `INSERT INTO follow_ups (company_id, vehicle_id, quote_id, assigned_user_id, kind, title, description, due_date, status)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'PENDENTE')`
  ).run(
    c3,
    v4,
    q3,
    2,
    'FOLLOW_UP',
    'Negociar prazo de entrega dos bicos Scania R450',
    'Ligar para Patrícia Gomes com previsão de chegada das peças.',
    today
  );

  db.prepare(
    `INSERT INTO follow_ups (company_id, vehicle_id, assigned_user_id, kind, title, description, due_date, predicted_km, status)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'PENDENTE')`
  ).run(
    c1,
    v2,
    2,
    'PREVENTIVA',
    'Preventiva 90 dias — Carreta Randon EFG4H56',
    'Revisão periódica de cubos, rolamentos e sistema de freio.',
    today,
    195000
  );
}
