import jsPDF from 'jspdf';
import autoTable from 'jspdf-autotable';
import { Quote, ServiceOrder } from '../types';
import { formatCnpj, formatCurrency, formatDate, formatKm } from './format';

export function generateQuotePdf(quote: Quote) {
  const doc = new jsPDF();

  // Header
  doc.setFillColor(15, 23, 42);
  doc.rect(0, 0, 210, 32, 'F');
  doc.setTextColor(255, 255, 255);
  doc.setFontSize(18);
  doc.text('OFICINA PESADA & FROTAS', 14, 15);
  doc.setFontSize(10);
  doc.text('Manutenção de Caminhões, Carretas e Ônibus', 14, 22);
  doc.setFontSize(14);
  doc.text(`ORÇAMENTO ${quote.code}`, 196, 15, { align: 'right' });
  doc.setFontSize(9);
  doc.text(`Emissão: ${formatDate(quote.created_at)}  |  Etapa: ${quote.stage}`, 196, 22, { align: 'right' });

  doc.setTextColor(15, 23, 42);
  doc.setFontSize(11);
  doc.text('Dados da Transportadora & Veículo', 14, 42);

  doc.setFontSize(9.5);
  doc.text(`Empresa: ${quote.company_name || ''} (${quote.company_legal_name || ''})`, 14, 49);
  doc.text(`CNPJ: ${formatCnpj(quote.company_cnpj || '')}`, 14, 55);
  doc.text(`Contato: ${quote.contact_name || '—'} ${quote.contact_role ? `(${quote.contact_role})` : ''}`, 14, 61);
  doc.text(`Veículo: ${quote.vehicle_type || ''} ${quote.brand_model || ''} — Placa: ${quote.plate || ''}`, 14, 67);
  if (quote.valid_until) {
    doc.text(`Validade do Orçamento: ${formatDate(quote.valid_until)}`, 196, 49, { align: 'right' });
  }

  const rows = (quote.items || []).map((item, idx) => [
    idx + 1,
    item.item_type,
    item.description,
    item.quantity,
    formatCurrency(item.unit_price),
    formatCurrency(item.total_price ?? item.quantity * item.unit_price),
  ]);

  autoTable(doc, {
    startY: 74,
    head: [['#', 'Tipo', 'Descrição', 'Qtd', 'Valor Unit.', 'Subtotal']],
    body: rows,
    headStyles: { fillColor: [30, 41, 59] },
    styles: { fontSize: 9 },
    columnStyles: {
      0: { cellWidth: 10 },
      1: { cellWidth: 22 },
      3: { cellWidth: 16, halign: 'right' },
      4: { cellWidth: 28, halign: 'right' },
      5: { cellWidth: 30, halign: 'right' },
    },
  });

  const finalY = (doc as any).lastAutoTable?.finalY || 120;
  doc.setFontSize(10);
  doc.text(`Subtotal: ${formatCurrency(quote.subtotal)}`, 196, finalY + 10, { align: 'right' });
  const discLabel =
    quote.discount_type === 'PERCENT'
      ? `Desconto (${quote.discount_value}%):`
      : 'Desconto:';
  const discVal =
    quote.discount_type === 'PERCENT'
      ? quote.subtotal * (quote.discount_value / 100)
      : quote.discount_value;
  doc.text(`${discLabel} - ${formatCurrency(discVal)}`, 196, finalY + 16, { align: 'right' });

  doc.setFontSize(13);
  doc.setFont('helvetica', 'bold');
  doc.text(`TOTAL: ${formatCurrency(quote.total)}`, 196, finalY + 24, { align: 'right' });
  doc.setFont('helvetica', 'normal');

  if (quote.notes) {
    doc.setFontSize(9);
    doc.text('Observações:', 14, finalY + 34);
    doc.text(doc.splitTextToSize(quote.notes, 182), 14, finalY + 40);
  }

  doc.save(`${quote.code}_${quote.plate || 'orcamento'}.pdf`);
}

export function generateServiceOrderPdf(os: ServiceOrder) {
  const doc = new jsPDF();

  doc.setFillColor(15, 23, 42);
  doc.rect(0, 0, 210, 32, 'F');
  doc.setTextColor(255, 255, 255);
  doc.setFontSize(18);
  doc.text('OFICINA PESADA & FROTAS', 14, 15);
  doc.setFontSize(10);
  doc.text('Ordem de Serviço — Veículos Pesados', 14, 22);
  doc.setFontSize(14);
  doc.text(`${os.code}`, 196, 15, { align: 'right' });
  doc.setFontSize(9);
  doc.text(`Status: ${os.stage}  |  Abertura: ${formatDate(os.created_at)}`, 196, 22, { align: 'right' });

  doc.setTextColor(15, 23, 42);
  doc.setFontSize(11);
  doc.text('Identificação & Checklist de Entrada/Saída', 14, 42);

  doc.setFontSize(9.5);
  doc.text(`Transportadora: ${os.company_name || ''} — CNPJ: ${formatCnpj(os.company_cnpj || '')}`, 14, 49);
  doc.text(`Veículo: ${os.vehicle_type || ''} ${os.brand_model || ''} — Placa: ${os.plate || ''}`, 14, 55);
  doc.text(`KM de Entrada: ${formatKm(os.entry_km)}  |  Motorista Entrega: ${os.entry_driver_name || '—'}`, 14, 61);
  doc.text(
    `Motorista Retirada: ${os.exit_driver_name || '—'}  |  Data Entrega: ${os.delivered_at ? formatDate(os.delivered_at) : 'Em aberto'}`,
    14,
    67
  );
  if (os.entry_damage_notes) {
    doc.text(`Avarias / Checklist Entrada: ${os.entry_damage_notes}`, 14, 73);
  }

  const rows = (os.items || []).map((item, idx) => [
    idx + 1,
    item.item_type,
    item.description,
    item.quantity,
    formatCurrency(item.unit_price),
    formatCurrency(item.total_price ?? item.quantity * item.unit_price),
  ]);

  autoTable(doc, {
    startY: os.entry_damage_notes ? 80 : 74,
    head: [['#', 'Tipo', 'Peça / Serviço Executado', 'Qtd', 'Valor Unit.', 'Subtotal']],
    body: rows,
    headStyles: { fillColor: [30, 41, 59] },
    styles: { fontSize: 9 },
    columnStyles: {
      0: { cellWidth: 10 },
      1: { cellWidth: 22 },
      3: { cellWidth: 16, halign: 'right' },
      4: { cellWidth: 28, halign: 'right' },
      5: { cellWidth: 30, halign: 'right' },
    },
  });

  const finalY = (doc as any).lastAutoTable?.finalY || 130;
  doc.setFontSize(10);
  doc.text(`Subtotal: ${formatCurrency(os.subtotal)}`, 196, finalY + 10, { align: 'right' });
  const discVal =
    os.discount_type === 'PERCENT' ? os.subtotal * (os.discount_value / 100) : os.discount_value;
  doc.text(`Desconto: - ${formatCurrency(discVal)}`, 196, finalY + 16, { align: 'right' });

  doc.setFontSize(13);
  doc.setFont('helvetica', 'bold');
  doc.text(`TOTAL FINAL: ${formatCurrency(os.total)}`, 196, finalY + 24, { align: 'right' });
  doc.setFont('helvetica', 'normal');

  doc.setFontSize(8.5);
  doc.text('Assinatura do Motorista / Responsável na Retirada: _______________________________________', 14, finalY + 40);

  doc.save(`${os.code}_${os.plate || 'os'}.pdf`);
}
