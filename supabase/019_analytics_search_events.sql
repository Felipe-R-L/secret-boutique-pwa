-- Métricas da busca e do filtro por categoria da vitrine.
--
-- Acrescenta dois eventos à lista permitida de analytics_events:
--   search           props: { term: texto normalizado (até 60), results: n }
--   category_filter  props: { category: nome da categoria }
--
-- Só troca o CHECK; nenhuma linha existente muda. Idempotente: pode ser
-- reaplicado. Pode rodar antes ou depois do deploy: sem ela, a rota
-- /api/track só descarta esses dois eventos (responde 204, a loja segue).

ALTER TABLE public.analytics_events
  DROP CONSTRAINT IF EXISTS analytics_events_event_check;
ALTER TABLE public.analytics_events
  ADD CONSTRAINT analytics_events_event_check CHECK (
    event IN (
      'page_view',
      'age_gate_choice',
      'product_view',
      'add_to_cart',
      'remove_from_cart',
      'cart_view',
      'checkout_step',
      'payment_selected',
      'checkout_error',
      'order_created',
      'trust_page_view',
      'whatsapp_click',
      'instagram_click',
      'search',
      'category_filter'
    )
  );
