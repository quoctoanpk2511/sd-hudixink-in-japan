-- =============================================================================
-- Chuyến hàng có hai hình thức: qua đơn vị vận chuyển (CARRIER) hoặc xách tay (HAND_CARRY).
-- Xách tay: cần tên người xách, không cần đơn vị vận chuyển / mã vận đơn.
-- =============================================================================

alter table public.batches
  add column transport_mode text not null default 'CARRIER' check (transport_mode in ('CARRIER', 'HAND_CARRY')),
  add column courier_name  text,
  add column courier_phone text,
  add column flight_no     text;
comment on column public.batches.transport_mode is 'CARRIER = qua đơn vị vận chuyển; HAND_CARRY = xách tay.';
comment on column public.batches.courier_name is 'Người xách tay.';

drop function public.create_batch(text, uuid, text);

create function public.create_batch(
  p_name           text,
  p_carrier_id     uuid,
  p_note           text,
  p_transport_mode text default 'CARRIER',
  p_courier_name   text default null
)
returns uuid
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_id       uuid := gen_random_uuid();
  v_mode     text := coalesce(p_transport_mode, 'CARRIER');
  v_carrier  uuid := case when coalesce(p_transport_mode, 'CARRIER') = 'CARRIER' then p_carrier_id end;
  v_basis    text;
  v_divisor  int;
  v_rate     numeric;
  v_currency text;
  v_min_fee  numeric;
begin
  perform public.require_permission('batch.write');
  if v_mode not in ('CARRIER', 'HAND_CARRY') then
    raise exception 'Hình thức vận chuyển không hợp lệ';
  end if;
  if v_carrier is not null then
    select c.weight_basis, c.volumetric_divisor, c.rate_per_kg, c.rate_currency, c.min_fee
    into v_basis, v_divisor, v_rate, v_currency, v_min_fee
    from public.carriers c where c.id = v_carrier;
    if not found then
      raise exception 'Không tìm thấy đơn vị vận chuyển';
    end if;
  end if;

  insert into public.batches (
    id, name, carrier_id, weight_basis, volumetric_divisor, rate_per_kg, rate_currency, min_fee,
    allocation_method, note, transport_mode, courier_name)
  values (
    v_id, nullif(btrim(p_name), ''), v_carrier,
    coalesce(v_basis, public.setting_text('default_weight_basis'), 'actual'),
    coalesce(v_divisor, public.setting_numeric('default_volumetric_divisor')::int, 6000),
    v_rate,
    coalesce(v_currency, 'VND'),
    v_min_fee,
    coalesce(public.setting_text('default_allocation_method'), 'by_weight'),
    nullif(btrim(p_note), ''),
    v_mode,
    case when v_mode = 'HAND_CARRY' then nullif(btrim(p_courier_name), '') end);
  return v_id;
end;
$$;
revoke execute on function public.create_batch(text, uuid, text, text, text) from public, anon;
grant execute on function public.create_batch(text, uuid, text, text, text) to authenticated, service_role;
