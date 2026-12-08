-- =============================================================================
-- 20261209000500 · Giá vốn tham khảo (product_variants.ref_cost_jpy) chỉ đọc được khi có
-- finance.view_cost (review I6). RLS chỉ lọc theo dòng nên dùng quyền theo cột:
-- authenticated không còn SELECT cột ref_cost_jpy; đọc qua hàm variant_ref_cost().
-- Ghi (insert/update) không đổi: vẫn theo RLS product.write + guard.
-- =============================================================================

create or replace function public.variant_ref_cost(p_variant_id uuid)
returns numeric
language sql
stable
security definer
set search_path = ''
as $$
  select case when public.has_permission('finance.view_cost') then v.ref_cost_jpy end
  from public.product_variants v
  where v.id = p_variant_id;
$$;

revoke execute on function public.variant_ref_cost(uuid) from public, anon;
grant execute on function public.variant_ref_cost(uuid) to authenticated, service_role;

-- Bản theo lô cho trang (tránh N lần gọi). Thiếu quyền → không trả dòng nào.
create or replace function public.variant_ref_costs(p_variant_ids uuid[])
returns table (variant_id uuid, ref_cost_jpy numeric)
language sql
stable
security definer
set search_path = ''
as $$
  select v.id, v.ref_cost_jpy
  from public.product_variants v
  where v.id = any (p_variant_ids)
    and public.has_permission('finance.view_cost');
$$;

revoke execute on function public.variant_ref_costs(uuid[]) from public, anon;
grant execute on function public.variant_ref_costs(uuid[]) to authenticated, service_role;

revoke select on public.product_variants from anon, authenticated;
grant select (id, product_id, variant_sku, label, jan_code, weight_g, last_price_vnd, is_active, created_at, updated_at)
  on public.product_variants to authenticated;

-- search_variants đọc giá vốn qua hàm trên (bản cũ đọc thẳng cột).
create or replace function public.search_variants(p_query text, p_limit int default 10)
returns table (
  variant_id    uuid,
  product_id    uuid,
  sku           text,
  variant_sku   text,
  product_name  text,
  variant_label text,
  brand_name    text,
  weight_g      int,
  ref_cost_jpy  numeric,
  score         real
)
language plpgsql
stable
security invoker
set search_path = ''
as $$
#variable_conflict use_column
declare
  v_q     text := public.vn_unaccent(btrim(coalesce(p_query, '')));
  v_limit int := least(greatest(coalesce(p_limit, 10), 1), 50);
  v_cost  boolean;
begin
  perform public.require_permission('product.read');
  v_cost := public.has_permission('finance.view_cost');
  if v_q = '' then
    return;
  end if;

  return query
  with cand as (
    select
      v.id            as c_variant_id,
      p.id            as c_product_id,
      p.sku           as c_sku,
      v.variant_sku   as c_variant_sku,
      p.name_vi       as c_product_name,
      v.label         as c_label,
      b.name          as c_brand,
      v.weight_g      as c_weight,
      public.variant_ref_cost(v.id) as c_cost,
      greatest(
        extensions.word_similarity(
          v_q, public.vn_unaccent(concat_ws(' ', b.name, p.name_vi, p.name_origin, v.label))),
        coalesce((
          select max(extensions.word_similarity(v_q, public.vn_unaccent(a.alias)))
          from public.product_aliases a
          where a.variant_id = v.id), 0),
        case
          when lower(p.sku) = v_q or lower(v.variant_sku) = v_q or v.jan_code = v_q then 1
          when lower(p.sku) like v_q || '%' or lower(v.variant_sku) like v_q || '%' then 0.9
          else 0
        end
      )::real as c_score
    from public.product_variants v
    join public.products p on p.id = v.product_id
    left join public.brands b on b.id = p.brand_id
    where v.is_active and p.is_active
  )
  select
    c_variant_id, c_product_id, c_sku, c_variant_sku, c_product_name, c_label, c_brand, c_weight,
    case when v_cost then c_cost end,
    c_score
  from cand
  where c_score >= 0.3
  order by c_score desc, c_product_name, c_label
  limit v_limit;
end;
$$;
