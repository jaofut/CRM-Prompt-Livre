export function normalizeCnpj(cnpj = '') {
  return String(cnpj).replace(/\D/g, '');
}

export function formatCnpj(cnpj = '') {
  const digits = normalizeCnpj(cnpj);
  if (digits.length !== 14) return cnpj;
  return digits.replace(/^(\d{2})(\d{3})(\d{3})(\d{4})(\d{2})$/, '$1.$2.$3/$4-$5');
}

export function isValidCnpj(cnpj = '') {
  const digits = normalizeCnpj(cnpj);
  if (digits.length !== 14) return false;
  if (/^(\d)\1+$/.test(digits)) return false;

  const calcDigit = (slice, weights) => {
    let sum = 0;
    for (let i = 0; i < weights.length; i++) {
      sum += Number(slice[i]) * weights[i];
    }
    const rem = sum % 11;
    return rem < 2 ? 0 : 11 - rem;
  };

  const w1 = [5, 4, 3, 2, 9, 8, 7, 6, 5, 4, 3, 2];
  const w2 = [6, 5, 4, 3, 2, 9, 8, 7, 6, 5, 4, 3, 2];
  const d1 = calcDigit(digits.slice(0, 12), w1);
  const d2 = calcDigit(digits.slice(0, 13), w2);
  return Number(digits[12]) === d1 && Number(digits[13]) === d2;
}

export function normalizePlate(plate = '') {
  return String(plate).toUpperCase().replace(/[^A-Z0-9]/g, '');
}

export function calculateTotals(items = [], discountType = 'FIXED', discountValue = 0) {
  let subtotal = 0;
  const computedItems = items.map((item) => {
    const qty = Math.max(0, Number(item.quantity) || 0);
    const unit = Math.max(0, Number(item.unit_price) || 0);
    const totalPrice = Number((qty * unit).toFixed(2));
    subtotal += totalPrice;
    return {
      item_type: item.item_type === 'PEÇA' ? 'PEÇA' : 'SERVIÇO',
      description: String(item.description || '').trim(),
      quantity: qty,
      unit_price: unit,
      total_price: totalPrice,
    };
  });

  subtotal = Number(subtotal.toFixed(2));
  const discVal = Math.max(0, Number(discountValue) || 0);
  let discountAmount = 0;
  if (discountType === 'PERCENT') {
    discountAmount = subtotal * (Math.min(100, discVal) / 100);
  } else {
    discountAmount = Math.min(subtotal, discVal);
  }
  const total = Number(Math.max(0, subtotal - discountAmount).toFixed(2));

  return { computedItems, subtotal, total };
}

export function addDaysIso(dateStr, days) {
  const base = dateStr ? new Date(`${dateStr}T12:00:00`) : new Date();
  base.setDate(base.getDate() + Number(days || 0));
  return base.toISOString().slice(0, 10);
}

export function todayIso() {
  const now = new Date();
  const offset = now.getTimezoneOffset();
  const local = new Date(now.getTime() - offset * 60000);
  return local.toISOString().slice(0, 10);
}
