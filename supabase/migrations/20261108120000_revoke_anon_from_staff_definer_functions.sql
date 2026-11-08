-- Close anon access to the SECURITY DEFINER functions the public site never
-- calls.
--
-- Postgres grants EXECUTE on every new function to PUBLIC, and Supabase's
-- default privileges add explicit grants to anon/authenticated on top. So
-- "granted to authenticated" (as 20260825120000_comprobante_all_staff.sql
-- said) did NOT keep anon out: anyone holding the publishable key could POST
-- /rest/v1/rpc/issue_comprobante for any order id and get back its snapshot —
-- customer name, cédula, RUC, phone, lines and totals — while minting (or
-- rewriting) a numbered document as a side effect. The definer body had no
-- auth check.
--
-- Fix, in two layers:
--   1. revoke EXECUTE from PUBLIC and anon on every SECURITY DEFINER function
--      that only staff (or only triggers) use; keep authenticated.
--   2. issue_comprobante also refuses a null auth.uid() inside the body, so a
--      future stray grant cannot reopen it.
--
-- Deliberately left callable by anon (the public site and guest links):
--   availability_for_variant(s), submit_reservation_request,
--   invitation_public / _party / _mark_opened / _submit_rsvp,
--   invitation_admin* (gated by the couple's secret admin token).

-- ---------------------------------------------------------------------------
-- 1. Grants
-- ---------------------------------------------------------------------------

-- Staff RPCs: each already checks is_tech_admin() or auth.uid(); this removes
-- the anon door so the check is the second layer, not the only one.
revoke execute on function issue_comprobante(uuid, text)            from public, anon;
revoke execute on function update_order_details(uuid, date, date, time, time, numeric, text, text)
                                                                     from public, anon;
revoke execute on function save_push_subscription(jsonb)             from public, anon;
revoke execute on function delete_push_subscription(text)            from public, anon;
revoke execute on function create_product(jsonb)                     from public, anon;
revoke execute on function create_category(jsonb)                    from public, anon;
revoke execute on function add_variant(uuid, jsonb)                  from public, anon;
revoke execute on function set_product_option(uuid, jsonb)           from public, anon;
revoke execute on function admin_delete_order(uuid, boolean)         from public, anon;
revoke execute on function admin_delete_customer(uuid)               from public, anon;
revoke execute on function admin_delete_product(uuid)                from public, anon;

-- is_tech_admin() is only meaningful for a logged-in user (anon has no table
-- access, so no RLS policy ever evaluates it as anon; definer functions call
-- it as their owner).
revoke execute on function is_tech_admin()                           from public, anon;

-- Trigger functions: Postgres checks EXECUTE only at CREATE TRIGGER time, not
-- when the trigger fires, so nobody needs to be able to call these.
revoke execute on function handle_new_staff_user()                   from public, anon, authenticated;
revoke execute on function notify_new_order()                        from public, anon, authenticated;

grant execute on function issue_comprobante(uuid, text)             to authenticated;
grant execute on function update_order_details(uuid, date, date, time, time, numeric, text, text)
                                                                     to authenticated;
grant execute on function save_push_subscription(jsonb)              to authenticated;
grant execute on function delete_push_subscription(text)             to authenticated;
grant execute on function create_product(jsonb)                      to authenticated;
grant execute on function create_category(jsonb)                     to authenticated;
grant execute on function add_variant(uuid, jsonb)                   to authenticated;
grant execute on function set_product_option(uuid, jsonb)            to authenticated;
grant execute on function admin_delete_order(uuid, boolean)          to authenticated;
grant execute on function admin_delete_customer(uuid)                to authenticated;
grant execute on function admin_delete_product(uuid)                 to authenticated;
grant execute on function is_tech_admin()                            to authenticated;

-- ---------------------------------------------------------------------------
-- 2. issue_comprobante: refuse callers with no session, inside the body
-- ---------------------------------------------------------------------------
-- Same function as 20260830140000 except for the guard at the top. The app
-- (src/lib/comprobante/issue.ts) already maps 'no_autorizado' to a 403.
create or replace function public.issue_comprobante(p_order_id uuid, p_business_ruc text default null)
returns jsonb
language plpgsql
security definer
set search_path to 'public'
as $function$
declare
  v_doc      documents%rowtype;
  v_order    orders%rowtype;
  v_customer customers%rowtype;
  v_totals   record;
  v_lines    jsonb;
  v_charges  jsonb;
  v_snapshot jsonb;
begin
  -- Any staff member may issue one, but only staff: the grant to
  -- `authenticated` is the first layer, this is the second.
  if auth.uid() is null then
    return jsonb_build_object('ok', false, 'error', 'no_autorizado');
  end if;

  select * into v_order from orders where id = p_order_id;
  if not found then
    return jsonb_build_object('ok', false, 'error', 'pedido_inexistente');
  end if;

  -- The one live (non-voided) comprobante for this order, if it already exists.
  select * into v_doc
    from documents
   where order_id = p_order_id
     and type = 'comprobante'
     and voided_at is null
   order by number desc
   limit 1;

  select * into v_customer from customers where id = v_order.customer_id;

  select lines_total, lines_after_discount, charges_total, total_charged,
         total_paid, balance, deposit_held, delivery_cost
    into v_totals
    from order_totals
   where order_id = p_order_id;

  select coalesce(
      jsonb_agg(
        jsonb_build_object(
          'product_name',  p.name,
          'variant_label', vr.label,
          'option_choice', ol.option_choice,
          'quantity',      ol.quantity,
          'unit_price',    ol.unit_price,
          'discounted',    (ol.discount_type is not null and ol.discount_value is not null and ol.discount_value > 0),
          'line_total',    apply_discount(ol.quantity::numeric * ol.unit_price * v_order.billed_days::numeric, ol.discount_type, ol.discount_value)
        )
        order by p.name, vr.label
      ),
      '[]'::jsonb)
    into v_lines
    from order_lines ol
    join variants vr on vr.id = ol.variant_id
    join products p  on p.id = vr.product_id
   where ol.order_id = p_order_id;

  select coalesce(
      jsonb_agg(
        jsonb_build_object('kind', ch.kind, 'description', ch.description, 'amount', ch.amount)
        order by ch.created_at),
      '[]'::jsonb)
    into v_charges
    from charges ch
   where ch.order_id = p_order_id;

  v_snapshot := jsonb_build_object(
    'order', jsonb_build_object(
      'number',                  v_order.number,
      'source',                  v_order.source,
      'pickup_date',             v_order.pickup_date,
      'agreed_return_date',      v_order.agreed_return_date,
      'pickup_time',             v_order.pickup_time,
      'agreed_return_time',      v_order.agreed_return_time,
      'billed_days',             v_order.billed_days,
      'fulfilment',              v_order.fulfilment,
      'delivery_address',        v_order.delivery_address,
      'physical_invoice_number', v_order.physical_invoice_number
    ),
    'customer', jsonb_build_object(
      'name',   v_customer.name,
      'cedula', v_customer.cedula,
      'ruc',    v_customer.ruc,
      'phone',  v_customer.phone
    ),
    'lines',   v_lines,
    'charges', v_charges,
    'totals', jsonb_build_object(
      'lines_total',          coalesce(v_totals.lines_total, 0),
      'order_discount',       coalesce(v_totals.lines_total, 0) - coalesce(v_totals.lines_after_discount, 0),
      'lines_after_discount', coalesce(v_totals.lines_after_discount, 0),
      'delivery_cost',        coalesce(v_totals.delivery_cost, 0),
      'charges_total',        coalesce(v_totals.charges_total, 0),
      'total_charged',        coalesce(v_totals.total_charged, 0),
      'total_paid',           coalesce(v_totals.total_paid, 0),
      'balance',              coalesce(v_totals.balance, 0),
      'deposit_held',         coalesce(v_totals.deposit_held, 0)
    ),
    'tax', jsonb_build_object(
      'regime', 'cuota_fija', 'iva_rate', 0, 'tax_total', 0,
      'subtotal', coalesce(v_totals.total_charged, 0)
    )
  );

  if v_doc.id is not null then
    -- Refresh the existing comprobante in place: same number, same id, original
    -- issued_at — only the content is brought up to date.
    update documents
       set snapshot     = v_snapshot,
           customer_ruc = v_customer.ruc,
           subtotal     = coalesce(v_totals.total_charged, 0),
           total        = coalesce(v_totals.total_charged, 0)
     where id = v_doc.id
     returning * into v_doc;

    return jsonb_build_object(
      'ok', true, 'reused', true,
      'number', v_doc.number, 'issued_at', v_doc.issued_at,
      'snapshot', v_doc.snapshot);
  end if;

  insert into documents(
      order_id, type, business_ruc, customer_ruc,
      subtotal, tax_total, tax_breakdown, total, snapshot)
    values (
      p_order_id, 'comprobante', p_business_ruc, v_customer.ruc,
      coalesce(v_totals.total_charged, 0), 0,
      jsonb_build_object('regime', 'cuota_fija', 'iva_rate', 0),
      coalesce(v_totals.total_charged, 0), v_snapshot)
    returning * into v_doc;

  return jsonb_build_object(
    'ok', true, 'reused', false,
    'number', v_doc.number, 'issued_at', v_doc.issued_at,
    'snapshot', v_doc.snapshot);
end;
$function$;

-- create or replace keeps existing grants, but restate them so this file
-- reads as the source of truth.
revoke execute on function issue_comprobante(uuid, text) from public, anon;
grant  execute on function issue_comprobante(uuid, text) to authenticated;
