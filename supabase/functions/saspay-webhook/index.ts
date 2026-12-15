import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type, x-webhook-signature, x-webhook-timestamp, x-webhook-event',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};

function resolveSasPayBaseUrl(apiKey: string): string {
  const configured = Deno.env.get('SASPAY_BASE_URL');
  if (configured) return configured.replace(/\/+$/, '');
  return apiKey.startsWith('sk_test_')
    ? 'https://sandbox-api.saspay.me/api/v1'
    : 'https://api.saspay.me/api/v1';
}

function timingSafeEqual(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let result = 0;
  for (let i = 0; i < a.length; i++) {
    result |= a.charCodeAt(i) ^ b.charCodeAt(i);
  }
  return result === 0;
}

async function verifyWebhookSignature(
  rawBody: string,
  signatureHeader: string | null,
  timestampHeader: string | null,
  secret: string
): Promise<boolean> {
  if (!signatureHeader || !timestampHeader) return false;

  const tsNum = Number(timestampHeader);
  if (!Number.isFinite(tsNum)) return false;
  const nowSec = Math.floor(Date.now() / 1000);
  if (Math.abs(nowSec - tsNum) > 300) {
    return false;
  }

  const signedContent = `${timestampHeader}.${rawBody}`;
  const enc = new TextEncoder();
  const key = await crypto.subtle.importKey(
    'raw',
    enc.encode(secret),
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign']
  );
  const sigBuffer = await crypto.subtle.sign('HMAC', key, enc.encode(signedContent));
  const computedHex = Array.from(new Uint8Array(sigBuffer))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');

  return timingSafeEqual(computedHex, signatureHeader.toLowerCase());
}

async function verifyTransactionWithSasPay(
  txId: string,
  apiKey: string
): Promise<string | null> {
  const baseUrl = resolveSasPayBaseUrl(apiKey);
  const headers = {
    'Authorization': `Bearer ${apiKey}`,
    'Content-Type': 'application/json',
  };

  try {
    const payRes = await fetch(`${baseUrl}/payments/${encodeURIComponent(txId)}/verify/`, {
      method: 'GET',
      headers,
    });
    if (payRes.ok) {
      const json = await payRes.json();
      const status = json?.data?.status || json?.status;
      return status ? String(status).toUpperCase() : null;
    }

    // Fallback: verify as checkout session status if txId corresponds to a session
    const sessRes = await fetch(`${baseUrl}/checkout-sessions/${encodeURIComponent(txId)}/status/`, {
      method: 'GET',
      headers,
    });
    if (sessRes.ok) {
      const json = await sessRes.json();
      const status = json?.data?.status || json?.status;
      return status ? String(status).toUpperCase() : null;
    }
  } catch (err) {
    console.warn('SasPay remote verify skipped/failed:', err);
  }

  return null;
}

Deno.serve(async (req: Request) => {
  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: corsHeaders });
  }

  if (req.method !== 'POST') {
    return new Response(
      JSON.stringify({ error: 'Method not allowed' }),
      { status: 405, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
    );
  }

  try {
    const rawBody = await req.text();
    const webhookSecret = Deno.env.get('SASPAY_WEBHOOK_SECRET');

    if (webhookSecret) {
      const sig = req.headers.get('X-Webhook-Signature');
      const ts = req.headers.get('X-Webhook-Timestamp');
      const isValid = await verifyWebhookSignature(rawBody, sig, ts, webhookSecret);
      if (!isValid) {
        return new Response(
          JSON.stringify({ error: 'Invalid webhook signature or expired timestamp.' }),
          { status: 401, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
        );
      }
    }

    const payload = JSON.parse(rawBody || '{}');
    const eventType = String(payload?.event_type || req.headers.get('X-Webhook-Event') || '').toLowerCase();

    if (eventType === 'webhook.test') {
      return new Response(
        JSON.stringify({ received: true, test: true }),
        { status: 200, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      );
    }

    const txData = payload?.data || payload || {};
    const txId = txData?.id || txData?.reference || txData?.slug || null;
    const orderId =
      txData?.metadata?.order_id ||
      txData?.metadata?.orderId ||
      payload?.metadata?.order_id ||
      null;

    let status = String(txData?.status || '').toUpperCase();

    const saspayApiKey = Deno.env.get('SASPAY_API_KEY');
    if (saspayApiKey && txId && (eventType === 'transaction.success' || status === 'SUCCESS')) {
      const verifiedStatus = await verifyTransactionWithSasPay(String(txId), saspayApiKey);
      if (verifiedStatus) {
        status = verifiedStatus;
      }
    }

    const supabaseUrl = Deno.env.get('SUPABASE_URL');
    const supabaseServiceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY');
    if (!supabaseUrl || !supabaseServiceKey) {
      return new Response(
        JSON.stringify({ error: 'Supabase service role credentials missing.' }),
        { status: 500, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      );
    }

    const supabaseAdmin = createClient(supabaseUrl, supabaseServiceKey);

    const isPaid =
      eventType === 'transaction.success' ||
      ['SUCCESS', 'PAID', 'COMPLETED', 'SUCCEEDED'].includes(status);

    const isFailed =
      eventType === 'transaction.failed' ||
      eventType === 'transaction.cancelled' ||
      ['FAILED', 'CANCELLED', 'EXPIRED'].includes(status);

    if (!isPaid && !isFailed) {
      return new Response(
        JSON.stringify({ received: true, ignored: true, eventType, status }),
        { status: 200, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      );
    }

    const updateFields: Record<string, unknown> = {
      payment_status: isPaid ? 'paid' : 'failed',
    };
    if (txId) {
      updateFields.saspay_tx_id = String(txId);
    }

    let updateQuery = supabaseAdmin.from('orders').update(updateFields);

    if (orderId) {
      updateQuery = updateQuery.eq('id', orderId);
    } else if (txId) {
      updateQuery = updateQuery.eq('saspay_tx_id', String(txId));
    } else {
      return new Response(
        JSON.stringify({ received: true, warning: 'No order_id or transaction reference found in payload.' }),
        { status: 200, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      );
    }

    if (isFailed) {
      updateQuery = updateQuery.neq('payment_status', 'paid');
    }

    const { error: updateErr } = await updateQuery;
    if (updateErr) {
      console.error('Supabase order update error:', updateErr);
      return new Response(
        JSON.stringify({ error: updateErr.message }),
        { status: 500, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      );
    }

    return new Response(
      JSON.stringify({
        received: true,
        orderId,
        saspay_tx_id: txId,
        payment_status: updateFields.payment_status,
      }),
      { status: 200, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
    );
  } catch (err) {
    console.error('saspay-webhook error:', err);
    return new Response(
      JSON.stringify({ error: err instanceof Error ? err.message : 'Unexpected webhook error.' }),
      { status: 500, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
    );
  }
});
