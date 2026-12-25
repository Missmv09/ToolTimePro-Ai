import { NextResponse } from 'next/server';
import { sendQuoteEmail } from '@/lib/email';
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
      quoteNumber,
      items,
      subtotal,
      taxRate,
      taxAmount,
      discountAmount,
      total,
      validUntil,
      notes,
      quoteLink,
      companyName,
      quoteId,
      lang: requestedLang,
    } = body;

    if (!to) {
      return NextResponse.json({ error: 'Recipient email required' }, { status: 400 });
    }

    if (!quoteLink) {
      return NextResponse.json({ error: 'Quote link required' }, { status: 400 });
    }

    // The customer's preferred language (else the company's, else English).
    const lang = await languageForDocument(
      supabase,
      'quote',
      documentIdFrom(quoteId, quoteLink, 'quote'),
      requestedLang,
    );

    const data = await sendQuoteEmail({
      to,
      customerName: customerName || 'Customer',
      quoteNumber: quoteNumber || 'N/A',
      items,
      subtotal,
      taxRate,
      taxAmount,
      discountAmount,
      total,
      validUntil,
      notes,
      quoteLink,
      companyName: company?.name || companyName,
      companyEmail: company?.email,
      lang,
    });

    return NextResponse.json({ success: true, messageId: data?.id });
  } catch (error) {
    console.error('Quote email API error:', error);
    const message = error instanceof Error ? error.message : 'Failed to send quote email';
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
