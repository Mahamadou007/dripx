-- Migration: Add SasPay Mobile Money columns on orders and city on vendors

ALTER TABLE public.orders
  ADD COLUMN IF NOT EXISTS payment_status TEXT NOT NULL DEFAULT 'pending',
  ADD COLUMN IF NOT EXISTS saspay_tx_id TEXT;

CREATE INDEX IF NOT EXISTS idx_orders_saspay_tx_id
  ON public.orders (saspay_tx_id);

ALTER TABLE public.vendors
  ADD COLUMN IF NOT EXISTS city TEXT NOT NULL DEFAULT 'Bamako';
