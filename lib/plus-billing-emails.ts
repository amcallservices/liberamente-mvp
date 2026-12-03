import type Stripe from 'stripe';
import { sendEmail, escapeHtml } from '@/lib/notifications';

// Emails to readers about LIBERAMENTE Plus payments: first payment, renewal,
// failed payment. Sent from the Stripe webhook (invoice.paid / invoice.payment_failed).
// Each email is sent once: a marker is saved in the Stripe invoice metadata.

const siteUrl = (process.env.NEXT_PUBLIC_SITE_URL || 'https://liberamente.site').replace(/\/$/, '');
type Locale = 'it' | 'en';
type Kind = 'welcome' | 'renewal' | 'failed';

export function plusInvoiceInfo(invoice: Stripe.Invoice) {
  const inv = invoice as any;
  const line = inv.lines?.data?.[0];
  const meta = { ...(inv.parent?.subscription_details?.metadata ?? {}), ...(inv.subscription_details?.metadata ?? {}), ...(line?.metadata ?? {}) };
  if (meta.kind !== 'liberamente_plus') return null;
  return {
    locale: (meta.marketplace_locale === 'en' ? 'en' : 'it') as Locale,
    email: (inv.customer_email as string | null) ?? null,
    name: (inv.customer_name as string | null) ?? null,
    amountCents: Number(inv.amount_paid || inv.amount_due || 0),
    currency: String(inv.currency || 'eur'),
    periodStart: line?.period?.start ? new Date(line.period.start * 1000) : null,
    periodEnd: line?.period?.end ? new Date(line.period.end * 1000) : null,
    reason: String(inv.billing_reason || ''),
    attempt: Number(inv.attempt_count || 1),
    nextAttempt: inv.next_payment_attempt ? new Date(inv.next_payment_attempt * 1000) : null,
    payUrl: (inv.hosted_invoice_url as string | null) ?? null,
    pdfUrl: (inv.invoice_pdf as string | null) ?? null,
  };
}
type Info = NonNullable<ReturnType<typeof plusInvoiceInfo>>;

const money = (cents: number, currency: string, locale: Locale) => new Intl.NumberFormat(locale === 'en' ? 'en-IE' : 'it-IT', { style: 'currency', currency: currency.toUpperCase() }).format(cents / 100);
const day = (date: Date | null, locale: Locale) => date ? new Intl.DateTimeFormat(locale === 'en' ? 'en-GB' : 'it-IT', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'Europe/Rome' }).format(date) : '';

const button = (href: string, label: string) => `<p style="margin:24px 0"><a href="${escapeHtml(href)}" style="display:inline-block;background:#FF5A36;color:#142533;font-weight:bold;text-decoration:none;padding:12px 22px;border-radius:999px">${escapeHtml(label)}</a></p>`;
const shell = (title: string, body: string, locale: Locale) => `<main style="font-family:Arial,sans-serif;line-height:1.55;color:#142533;max-width:560px"><h1 style="color:#FF5A36;font-size:22px">${escapeHtml(title)}</h1>${body}<p style="color:#5b6b75;font-size:13px;margin-top:28px">${locale === 'en' ? 'You can manage or cancel your subscription anytime from your reader area.' : 'Puoi gestire o annullare l’abbonamento quando vuoi dalla tua area lettori.'}<br>LIBERAMENTE.site</p></main>`;

export function plusEmailKind(info: Info, paid: boolean): Kind {
  if (!paid) return 'failed';
  return info.reason === 'subscription_create' ? 'welcome' : 'renewal';
}

export function buildPlusEmail(kind: Kind, info: Info) {
  const en = info.locale === 'en';
  const hello = escapeHtml(info.name?.trim() ? `${en ? 'Hi' : 'Ciao'} ${info.name.trim()},` : en ? 'Hi,' : 'Ciao,');
  const amount = money(info.amountCents, info.currency, info.locale);
  const end = day(info.periodEnd, info.locale);
  const readUrl = `${siteUrl}${en ? '/en' : ''}/lettore/plus`;
  const receipt = info.pdfUrl ? `<p><a href="${escapeHtml(info.pdfUrl)}" style="color:#1F6F5C">${en ? 'Download the receipt (PDF)' : 'Scarica la ricevuta (PDF)'}</a></p>` : '';

  if (kind === 'welcome') return {
    subject: en ? 'Welcome to LIBERAMENTE Plus' : 'Benvenuto in LIBERAMENTE Plus',
    html: shell(en ? 'Your Plus subscription is active' : 'Il tuo abbonamento Plus è attivo', `<p>${hello}</p><p>${en ? `we received your payment of <strong>${amount}</strong>. You can now read all the ebooks included in Plus.` : `abbiamo ricevuto il pagamento di <strong>${amount}</strong>. Da ora puoi leggere tutti gli ebook inclusi in Plus.`}</p>${end ? `<p>${en ? `The subscription renews automatically on <strong>${end}</strong>.` : `L’abbonamento si rinnova in automatico il <strong>${end}</strong>.`}</p>` : ''}${button(readUrl, en ? 'Start reading' : 'Inizia a leggere')}${receipt}`, info.locale),
  };
  if (kind === 'renewal') {
    const recovered = info.attempt > 1;
    return {
      subject: en ? (recovered ? 'Payment received: Plus is active again' : 'Your Plus subscription has been renewed') : (recovered ? 'Pagamento ricevuto: Plus è di nuovo attivo' : 'Il tuo abbonamento Plus è stato rinnovato'),
      html: shell(en ? (recovered ? 'Plus is active again' : 'Subscription renewed') : (recovered ? 'Plus è di nuovo attivo' : 'Abbonamento rinnovato'), `<p>${hello}</p><p>${en ? `we received your payment of <strong>${amount}</strong> for LIBERAMENTE Plus.` : `abbiamo ricevuto il pagamento di <strong>${amount}</strong> per LIBERAMENTE Plus.`}${recovered ? (en ? ' Your access is active again.' : ' Il tuo accesso è di nuovo attivo.') : ''}</p>${end ? `<p>${en ? `Your subscription is active until <strong>${end}</strong>, when it renews automatically.` : `L’abbonamento è attivo fino al <strong>${end}</strong>, poi si rinnova in automatico.`}</p>` : ''}${button(readUrl, en ? 'Keep reading' : 'Continua a leggere')}${receipt}`, info.locale),
    };
  }
  const next = info.nextAttempt ? day(info.nextAttempt, info.locale) : '';
  return {
    subject: en ? 'Payment failed: your Plus subscription is paused' : 'Pagamento non riuscito: Plus è sospeso',
    html: shell(en ? 'We could not renew your subscription' : 'Non siamo riusciti a rinnovare l’abbonamento', `<p>${hello}</p><p>${en ? `the payment of <strong>${amount}</strong> for LIBERAMENTE Plus did not go through. Until it is paid, <strong>access to Plus ebooks is paused</strong>.` : `il pagamento di <strong>${amount}</strong> per LIBERAMENTE Plus non è andato a buon fine. Finché non viene saldato, <strong>l’accesso agli ebook Plus è sospeso</strong>.`}</p><p>${en ? 'This usually happens when a card has expired or has insufficient funds. You can pay now or use a different card:' : 'Di solito succede quando la carta è scaduta o senza fondi sufficienti. Puoi pagare subito o usare un’altra carta:'}</p>${info.payUrl ? button(info.payUrl, en ? 'Pay now' : 'Paga ora') : button(`${siteUrl}${en ? '/en' : ''}/plus`, en ? 'Go to Plus' : 'Vai a Plus')}${next ? `<p>${en ? `Otherwise we will try the same card again automatically on <strong>${next}</strong>.` : `Altrimenti riproveremo in automatico con la stessa carta il <strong>${next}</strong>.`}</p>` : ''}<p>${en ? 'As soon as the payment goes through, access comes back on its own.' : 'Appena il pagamento va a buon fine, l’accesso torna da solo.'}</p>`, info.locale),
  };
}

/** Called by the Stripe webhook. Never throws: an email problem must not fail the webhook. */
export async function sendPlusBillingEmail(event: Stripe.Event, stripe: Stripe) {
  try {
    if (event.type !== 'invoice.paid' && event.type !== 'invoice.payment_failed') return false;
    const paid = event.type === 'invoice.paid';
    const fromEvent = event.data.object as Stripe.Invoice;
    if (!fromEvent.id) return false;
    // Read the current invoice so the "already sent" markers are up to date.
    const invoice = await stripe.invoices.retrieve(fromEvent.id);
    const info = plusInvoiceInfo(invoice);
    if (!info?.email) return false;
    if (paid && info.amountCents <= 0) return false;
    const kind = plusEmailKind(info, paid);
    const marker = paid ? 'lm_email_paid' : `lm_email_failed_${info.attempt}`;
    if (invoice.metadata?.[marker]) return false;
    const email = buildPlusEmail(kind, info);
    const sent = await sendEmail({ to: info.email, subject: email.subject, htmlContent: email.html });
    if (sent) await stripe.invoices.update(invoice.id!, { metadata: { [marker]: new Date().toISOString() } });
    return sent;
  } catch (error) {
    console.error('Email Plus non inviata:', error);
    return false;
  }
}
