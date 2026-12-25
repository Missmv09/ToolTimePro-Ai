import { NextResponse } from 'next/server';
import { sendInvoiceEmail } from '@/lib/email';
import { requireCompanyMember } from '@/lib/company-member';
import { documentIdFrom, languageForDocument } from '@/lib/document-language';

export async function POST(request: Request) {
  try {
    // Only a signed-in team member can email a customer. The sender name and the
    // reply address come from their company record, not from the request.
    const member = await requireCompanyMember(request);
    if (member.error) return member.error;
    const { supabase, company } = member;

    const body = await request.json();
    const {
      to,
      customerName,
      invoiceNumber,
      items,
      subtotal,
      taxRate,
      taxAmount,
      discountAmount,
      total,
      dueDate,
      notes,
      invoiceLink,
      companyName,
      invoiceId,
      lang: requestedLang,
    } = body;

    if (!to) {
      return NextResponse.json({ error: 'Recipient email required' }, { status: 400 });
    }

    if (!invoiceLink) {
      return NextResponse.json({ error: 'Invoice link required' }, { status: 400 });
    }

    // The customer's preferred language (else the company's, else English).
    const lang = await languageForDocument(
      supabase,
      'invoice',
      documentIdFrom(invoiceId, invoiceLink, 'invoice'),
      requestedLang,
    );

    const data = await sendInvoiceEmail({
      to,
      customerName: customerName || 'Customer',
      invoiceNumber,
      items,
      subtotal,
      taxRate,
      taxAmount,
      discountAmount,
      total,
      dueDate,
      notes,
      invoiceLink,
      companyName: company?.name || companyName,
      companyEmail: company?.email,
      lang,
    });

    return NextResponse.json({ success: true, messageId: data?.id });
  } catch (error) {
    console.error('Invoice email API error:', error);
    const message = error instanceof Error ? error.message : 'Failed to send invoice email';
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
