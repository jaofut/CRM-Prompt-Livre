export function formatCurrency(value: number | undefined | null): string {
  const num = Number(value || 0);
  return num.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
}

export function formatCnpj(cnpj: string = ''): string {
  const d = cnpj.replace(/\D/g, '');
  if (d.length !== 14) return cnpj;
  return d.replace(/^(\d{2})(\d{3})(\d{3})(\d{4})(\d{2})$/, '$1.$2.$3/$4-$5');
}

export function formatKm(km: number | undefined | null): string {
  if (km === null || km === undefined) return '—';
  return `${Number(km).toLocaleString('pt-BR')} km`;
}

export function formatDate(dateStr: string = ''): string {
  if (!dateStr) return '—';
  const clean = dateStr.slice(0, 10);
  const parts = clean.split('-');
  if (parts.length !== 3) return dateStr;
  return `${parts[2]}/${parts[1]}/${parts[0]}`;
}

export function formatDateTime(dt: string = ''): string {
  if (!dt) return '—';
  const [d, t] = dt.split(' ');
  return t ? `${formatDate(d)} ${t.slice(0, 5)}` : formatDate(d);
}

export function buildWhatsAppUrl(phone: string = '', message: string = ''): string | null {
  let digits = phone.replace(/\D/g, '');
  if (!digits) return null;
  if (!digits.startsWith('55') && digits.length <= 11) {
    digits = `55${digits}`;
  }
  const text = message ? `?text=${encodeURIComponent(message)}` : '';
  return `https://wa.me/${digits}${text}`;
}

export function todayIso(): string {
  const now = new Date();
  const local = new Date(now.getTime() - now.getTimezoneOffset() * 60000);
  return local.toISOString().slice(0, 10);
}
