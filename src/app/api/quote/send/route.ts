import { NextResponse } from 'next/server';
import { createClient } from '@supabase/supabase-js';
import { sendQuoteEmail } from '@/lib/email';
import { documentIdFrom, languageForDocument } from '@/lib/document-language';

// Service-role client, used only to read the quote customer's language.
function getLanguageLookupClient() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !key) return null;
  return createClient(url, key, { auth: { autoRefreshToken: false, persistSession: false } });
}

export async function POST(request: Request) {
  try {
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
      getLanguageLookupClient(),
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
      companyName,
      lang,
    });

    return NextResponse.json({ success: true, messageId: data?.id });
  } catch (error) {
    console.error('Quote email API error:', error);
    const message = error instanceof Error ? error.message : 'Failed to send quote email';
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
