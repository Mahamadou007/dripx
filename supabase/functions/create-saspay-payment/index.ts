import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};

function resolveSasPayBaseUrl(apiKey: string): string {
  const configured = Deno.env.get('SASPAY_BASE_URL');
  if (configured) return configured.replace(/\/+$/, '');
  return apiKey.startsWith('sk_test_')
    ? 'https://sandbox-api.saspay.me/api/v1'
    : 'https://api.saspay.me/api/v1';
}

function normalizeMalianPhone(phone?: string): string | undefined {
  if (!phone) return undefined;
  let digits = String(phone).replace(/\D/g, '');
  if (digits.startsWith('00223')) digits = digits.slice(2);
  if (digits.length === 8) digits = `223${digits}`;
  if (digits.length === 9 && digits.startsWith('0')) digits = `223${digits.slice(1)}`;
  return digits ? `+${digits}` : undefined;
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
    const saspayApiKey = Deno.env.get('SASPAY_API_KEY');
    if (!saspayApiKey) {
      return new Response(
        JSON.stringify({ error: 'Server payment configuration missing (SASPAY_API_KEY).' }),
        { status: 500, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      );
    }

    const body = await req.json();
    const {
      orderId,
      amount,
      customerPhone,
      customerName,
      customerEmail,
      returnUrl,
      description,
    } = body ?? {};

    if (!orderId) {
      return new Response(
        JSON.stringify({ error: 'orderId is required.' }),
        { status: 400, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      );
    }

    let resolvedAmount = Number(amount || 0);
    let resolvedName = customerName ? String(customerName).trim() : 'Client DripX+';
    let resolvedPhone = normalizeMalianPhone(customerPhone);

    // Verify order against Supabase if service role credentials are available
    const supabaseUrl = Deno.env.get('SUPABASE_URL');
    const supabaseServiceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY');
    const supabaseAdmin =
      supabaseUrl && supabaseServiceKey
        ? createClient(supabaseUrl, supabaseServiceKey)
        : null;

    if (supabaseAdmin) {
      const { data: orderRow, error: orderErr } = await supabaseAdmin
        .from('orders')
        .select('id, order_number, total_xof, buyer_name, buyer_phone, payment_status')
        .eq('id', orderId)
        .maybeSingle();

      if (!orderErr && orderRow) {
        if (orderRow.payment_status === 'paid') {
          return new Response(
            JSON.stringify({ error: 'This order is already paid.' }),
            { status: 409, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
          );
        }
        if (Number(orderRow.total_xof) > 0) {
          resolvedAmount = Number(orderRow.total_xof);
        }
        if (!customerName && orderRow.buyer_name) {
          resolvedName = orderRow.buyer_name;
        }
        if (!resolvedPhone && orderRow.buyer_phone) {
          resolvedPhone = normalizeMalianPhone(orderRow.buyer_phone);
        }
      }
    }

    if (!Number.isFinite(resolvedAmount) || resolvedAmount <= 0) {
      return new Response(
        JSON.stringify({ error: 'Valid positive amount (XOF) is required.' }),
        { status: 400, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      );
    }

    const baseUrl = resolveSasPayBaseUrl(saspayApiKey);
    const saspayPayload: Record<string, unknown> = {
      amount: resolvedAmount.toFixed(2),
      currency: 'XOF',
      country: 'ML',
      description: description || `Commande DripX+ #${orderId}`,
      customer_email: customerEmail || 'client@dripx.ml',
      customer_name: resolvedName,
      metadata: {
        order_id: String(orderId),
        source: 'dripx-plus',
      },
    };

    if (resolvedPhone) {
      saspayPayload.customer_phone = resolvedPhone;
    }
    if (returnUrl) {
      saspayPayload.return_url = returnUrl;
    }

    const saspayRes = await fetch(`${baseUrl}/checkout-sessions/`, {
      method: 'POST',
      headers: {
        'Authorization': `Bearer ${saspayApiKey}`,
        'Content-Type': 'application/json',
        'Idempotency-Key': `dripx-${orderId}-${crypto.randomUUID()}`,
      },
      body: JSON.stringify(saspayPayload),
    });

    const saspayJson = await saspayRes.json().catch(() => ({}));
    const sessionData = saspayJson?.data || saspayJson;
    const checkoutUrl = sessionData?.checkout_url || sessionData?.payment_url || sessionData?.url || null;
    const reference = sessionData?.slug || sessionData?.reference || sessionData?.id || null;

    if (!saspayRes.ok || !checkoutUrl) {
      console.error('SasPay checkout-sessions error:', saspayRes.status, saspayJson);
      return new Response(
        JSON.stringify({
          error: saspayJson?.message || saspayJson?.detail || 'Failed to initiate SasPay payment session.',
          details: saspayJson,
        }),
        { status: saspayRes.status >= 400 ? saspayRes.status : 502, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      );
    }

    // Store pending reference on order row if schema supports saspay_tx_id
    if (supabaseAdmin && reference) {
      await supabaseAdmin
        .from('orders')
        .update({ saspay_tx_id: String(reference) })
        .eq('id', orderId);
    }

    return new Response(
      JSON.stringify({
        success: true,
        orderId,
        checkoutUrl,
        reference,
        transactionId: sessionData?.id || reference,
      }),
      { status: 200, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
    );
  } catch (err) {
    console.error('create-saspay-payment error:', err);
    return new Response(
      JSON.stringify({ error: err instanceof Error ? err.message : 'Unexpected server error.' }),
      { status: 500, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
    );
  }
});
