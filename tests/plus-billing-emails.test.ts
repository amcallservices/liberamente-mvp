import { afterEach, describe, expect, it, vi } from 'vitest';
import { buildPlusEmail, plusEmailKind, plusInvoiceInfo, sendPlusBillingEmail } from '@/lib/plus-billing-emails';

// Shape taken from a real failed renewal invoice (Stripe API 2026-03-25).
const invoice = (over: Record<string, unknown> = {}) => ({
  id: 'in_1', object: 'invoice', amount_due: 499, amount_paid: 0, currency: 'eur', attempt_count: 1,
  billing_reason: 'subscription_cycle', customer_email: 'lettrice@example.com', customer_name: 'Vincenza Scileppi',
  hosted_invoice_url: 'https://invoice.stripe.com/i/x', invoice_pdf: 'https://pay.stripe.com/invoice/x/pdf',
  next_payment_attempt: 1796461178, metadata: {},
  lines: { data: [{ period: { start: 1796230605, end: 1798909005 }, metadata: { kind: 'liberamente_plus', marketplace_locale: 'it' } }] },
  parent: { subscription_details: { metadata: { kind: 'liberamente_plus', marketplace_locale: 'it' } } },
  ...over,
}) as any;

afterEach(() => { vi.unstubAllGlobals(); vi.unstubAllEnvs(); });

describe('Plus billing emails', () => {
  it('ignores invoices that are not for Plus', () => {
    expect(plusInvoiceInfo(invoice({ lines: { data: [{ metadata: {} }] }, parent: null }))).toBeNull();
  });

  it('writes the failed-payment email with the pay link and next attempt', () => {
    const info = plusInvoiceInfo(invoice())!;
    const mail = buildPlusEmail(plusEmailKind(info, false), info);
    expect(mail.subject).toBe('Pagamento non riuscito: Plus è sospeso');
    expect(mail.html).toContain('4,99');
    expect(mail.html).toContain('https://invoice.stripe.com/i/x');
    expect(mail.html).toContain('5 dicembre 2026');
    expect(mail.html).toContain('Ciao Vincenza Scileppi');
  });

  it('distinguishes first payment, renewal and recovered renewal', () => {
    const first = plusInvoiceInfo(invoice({ billing_reason: 'subscription_create', amount_paid: 499 }))!;
    expect(buildPlusEmail(plusEmailKind(first, true), first).subject).toBe('Benvenuto in LIBERAMENTE Plus');
    const renewal = plusInvoiceInfo(invoice({ amount_paid: 499 }))!;
    const renewMail = buildPlusEmail(plusEmailKind(renewal, true), renewal);
    expect(renewMail.subject).toBe('Il tuo abbonamento Plus è stato rinnovato');
    expect(renewMail.html).toContain('2 gennaio 2027');
    const recovered = plusInvoiceInfo(invoice({ amount_paid: 499, attempt_count: 2 }))!;
    expect(buildPlusEmail(plusEmailKind(recovered, true), recovered).subject).toBe('Pagamento ricevuto: Plus è di nuovo attivo');
  });

  it('writes English emails for the English store and escapes names', () => {
    const info = plusInvoiceInfo(invoice({ customer_name: 'Ann <b>', lines: { data: [{ period: { start: 1, end: 2 }, metadata: { kind: 'liberamente_plus', marketplace_locale: 'en' } }] } }))!;
    const mail = buildPlusEmail('failed', info);
    expect(mail.subject).toBe('Payment failed: your Plus subscription is paused');
    expect(mail.html).toContain('Hi Ann &lt;b&gt;');
  });

  it('sends once per invoice event and records it on the invoice', async () => {
    vi.stubEnv('BREVO_API_KEY', 'k'); vi.stubEnv('EMAIL_FROM', 'from@example.com');
    const fetchMock = vi.fn().mockResolvedValue({ ok: true }); vi.stubGlobal('fetch', fetchMock);
    let stored: any = invoice();
    const stripe: any = { invoices: {
      retrieve: vi.fn(async () => stored),
      update: vi.fn(async (_id: string, body: any) => { stored = { ...stored, metadata: { ...stored.metadata, ...body.metadata } }; return stored; }),
    } };
    const event: any = { type: 'invoice.payment_failed', data: { object: { id: 'in_1' } } };
    expect(await sendPlusBillingEmail(event, stripe)).toBe(true);
    expect(await sendPlusBillingEmail(event, stripe)).toBe(false);
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(Object.keys(stored.metadata)).toEqual(['lm_email_failed_1']);
    stored = { ...stored, attempt_count: 2 };
    expect(await sendPlusBillingEmail(event, stripe)).toBe(true);
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it('never throws when Stripe fails', async () => {
    const stripe: any = { invoices: { retrieve: vi.fn(async () => { throw new Error('down'); }) } };
    await expect(sendPlusBillingEmail({ type: 'invoice.paid', data: { object: { id: 'in_1' } } } as any, stripe)).resolves.toBe(false);
  });
});
