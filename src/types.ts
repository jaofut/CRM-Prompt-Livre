export type UserRole = 'ADMIN' | 'ATTENDANT';

export interface User {
  id: number;
  name: string;
  email: string;
  role: UserRole;
  active: number;
  created_at?: string;
}

export interface Company {
  id: number;
  legal_name: string;
  trade_name: string;
  cnpj: string;
  phone: string;
  email: string;
  address: string;
  notes: string;
  active: number;
  created_at: string;
  vehicle_count?: number;
  contact_count?: number;
  driver_count?: number;
}

export interface Contact {
  id: number;
  company_id: number;
  name: string;
  role_title: string;
  phone: string;
  email: string;
  is_primary: number;
  active: number;
}

export interface Driver {
  id: number;
  company_id: number;
  name: string;
  cpf: string;
  cnh: string;
  phone: string;
  active: number;
}

export type VehicleType = 'Caminhão' | 'Carreta' | 'Ônibus';

export interface Vehicle {
  id: number;
  company_id: number;
  plate: string;
  vehicle_type: VehicleType;
  brand_model: string;
  year: number | null;
  current_km: number;
  notes: string;
  active: number;
  company_name?: string;
  company_cnpj?: string;
}

export interface VehicleTransfer {
  id: number;
  vehicle_id: number;
  from_company_id: number;
  to_company_id: number;
  from_company_name: string;
  to_company_name: string;
  transferred_by_name?: string;
  notes: string;
  transferred_at: string;
}

export type QuoteStage = 'Rascunho' | 'Enviado' | 'Em Negociação' | 'Aprovado' | 'Recusado';

export interface LineItem {
  id?: number;
  item_type: 'PEÇA' | 'SERVIÇO';
  description: string;
  quantity: number;
  unit_price: number;
  total_price?: number;
}

export interface Quote {
  id: number;
  code: string;
  company_id: number;
  vehicle_id: number;
  contact_id: number | null;
  stage: QuoteStage;
  discount_type: 'FIXED' | 'PERCENT';
  discount_value: number;
  subtotal: number;
  total: number;
  valid_until: string;
  notes: string;
  refusal_reason: string;
  refusal_notes: string;
  converted_os_id: number | null;
  active: number;
  created_at: string;
  company_name?: string;
  company_legal_name?: string;
  company_cnpj?: string;
  company_phone?: string;
  plate?: string;
  vehicle_type?: string;
  brand_model?: string;
  current_km?: number;
  contact_name?: string;
  contact_role?: string;
  contact_phone?: string;
  created_by_name?: string;
  items: LineItem[];
}

export type OsStage = 'Aguardando Peça' | 'Em Execução' | 'Em Teste' | 'Pronta' | 'Entregue';

export interface ServiceOrder {
  id: number;
  code: string;
  quote_id: number | null;
  quote_code?: string;
  company_id: number;
  vehicle_id: number;
  stage: OsStage;
  entry_km: number;
  km_alert_acknowledged: number;
  entry_driver_name: string;
  entry_damage_notes: string;
  exit_driver_name: string;
  discount_type: 'FIXED' | 'PERCENT';
  discount_value: number;
  subtotal: number;
  total: number;
  notes: string;
  active: number;
  created_at: string;
  delivered_at: string;
  company_name?: string;
  company_legal_name?: string;
  company_cnpj?: string;
  company_phone?: string;
  plate?: string;
  vehicle_type?: string;
  brand_model?: string;
  current_km?: number;
  created_by_name?: string;
  items: LineItem[];
}

export interface TimelineEvent {
  id: number;
  company_id: number;
  vehicle_id: number | null;
  user_id: number | null;
  event_type: 'LIGAÇÃO' | 'WHATSAPP' | 'VISITA' | 'NOTA' | 'SISTEMA';
  title: string;
  description: string;
  created_at: string;
  user_name?: string;
  plate?: string;
}

export interface FollowUp {
  id: number;
  company_id: number;
  vehicle_id: number | null;
  quote_id: number | null;
  service_order_id: number | null;
  kind: 'FOLLOW_UP' | 'PREVENTIVA';
  title: string;
  description: string;
  due_date: string;
  predicted_km: number | null;
  status: 'PENDENTE' | 'CONCLUIDO';
  completed_at: string;
  completion_notes: string;
  active: number;
  company_name?: string;
  company_phone?: string;
  primary_contact_phone?: string;
  primary_contact_name?: string;
  plate?: string;
  brand_model?: string;
  current_km?: number;
  quote_code?: string;
  os_code?: string;
}

export interface DashboardData {
  quotesSummary: {
    total_quotes: number;
    total_quoted_value: number;
    approved_count: number;
    approved_value: number;
    refused_count: number;
    refused_value: number;
    conversion_rate: number;
    decided_conversion_rate: number;
  };
  quotesByStage: { stage: QuoteStage; count: number; value: number }[];
  osByStage: { stage: OsStage; count: number; value: number }[];
  refusalReasons: { reason: string; count: number; lost_value: number }[];
  pendingToday: number;
  activeCompanies: number;
  activeVehicles: number;
}
