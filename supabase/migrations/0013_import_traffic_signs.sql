-- Nhập hàng loạt biển báo từ nguồn ngoài (vd. OpenStreetMap) bằng `npm run signs:import:osm -- --apply`.
-- Chỉ role service_role gọi được; biển nhập vào không thuộc người dùng nào (user_id = null), nên
-- người dùng không xóa được bằng delete_traffic_sign. Cùng quy tắc chống trùng với create_traffic_sign:
-- cùng tên, cùng chiều trong bán kính 25 m thì bỏ qua, nên chạy lại không tạo bản trùng.
begin;

create or replace function public.import_traffic_signs(p_signs jsonb)
returns table (inserted integer, skipped integer)
language plpgsql
security definer
set search_path = ''
as $function$
declare
  v_item jsonb;
  v_label text;
  v_category text;
  v_lat double precision;
  v_lng double precision;
  v_heading double precision;
  v_geom extensions.geography;
  v_inserted integer := 0;
  v_skipped integer := 0;
begin
  if p_signs is null or pg_catalog.jsonb_typeof(p_signs) <> 'array'
    or pg_catalog.jsonb_array_length(p_signs) > 500 then
    raise exception using errcode = '22023', message = 'Invalid batch';
  end if;

  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtext('traffic_signs'));

  for v_item in select elem.value from pg_catalog.jsonb_array_elements(p_signs) as elem loop
    if pg_catalog.jsonb_typeof(v_item -> 'label') is distinct from 'string'
      or pg_catalog.jsonb_typeof(v_item -> 'category') is distinct from 'string'
      or pg_catalog.jsonb_typeof(v_item -> 'lat') is distinct from 'number'
      or pg_catalog.jsonb_typeof(v_item -> 'lng') is distinct from 'number'
      or pg_catalog.jsonb_typeof(v_item -> 'headingDeg') not in ('number', 'null') and v_item ? 'headingDeg' then
      v_skipped := v_skipped + 1;
      continue;
    end if;

    v_label := pg_catalog.btrim(v_item ->> 'label');
    v_category := v_item ->> 'category';
    v_lat := (v_item ->> 'lat')::double precision;
    v_lng := (v_item ->> 'lng')::double precision;
    v_heading := case when pg_catalog.jsonb_typeof(v_item -> 'headingDeg') = 'number'
      then (v_item ->> 'headingDeg')::double precision end;

    if pg_catalog.char_length(v_label) not between 2 and 120
      or v_category not in ('prohibition','warning','mandatory','information','supplementary','unknown')
      or v_lat not between -90 and 90 or v_lng not between -180 and 180
      or (v_heading is not null and (v_heading < 0 or v_heading >= 360)) then
      v_skipped := v_skipped + 1;
      continue;
    end if;

    v_geom := extensions.st_setsrid(extensions.st_makepoint(v_lng, v_lat), 4326)::extensions.geography;

    if exists (
      select 1 from public.traffic_signs as sign
      where pg_catalog.lower(sign.label) = pg_catalog.lower(v_label)
        and extensions.st_dwithin(sign.geom, v_geom, 25)
        and (
          sign.heading_deg is null or v_heading is null
          or pg_catalog.abs(pg_catalog.mod((sign.heading_deg - v_heading + 540)::numeric, 360) - 180) <= 60
        )
    ) then
      v_skipped := v_skipped + 1;
      continue;
    end if;

    insert into public.traffic_signs (user_id, label, category, geom, heading_deg)
    values (null, v_label, v_category, v_geom, v_heading);
    v_inserted := v_inserted + 1;
  end loop;

  return query select v_inserted, v_skipped;
end;
$function$;
revoke all on function public.import_traffic_signs(jsonb) from public, anon, authenticated;
grant execute on function public.import_traffic_signs(jsonb) to service_role;

notify pgrst, 'reload schema';
commit;
