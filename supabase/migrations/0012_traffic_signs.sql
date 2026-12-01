-- Biển báo giao thông do người dùng đóng góp: lưu lâu dài (không hết hạn như báo cáo sự cố),
-- thành viên đã đăng nhập đi qua tuyến có biển đều đọc được; khách thì không. Bảng khóa bằng RLS, mọi truy cập đi qua RPC bên dưới.
begin;

create table if not exists public.traffic_signs (
  id uuid primary key default gen_random_uuid(),
  user_id uuid references auth.users(id) on delete set null,
  label text not null check (char_length(label) between 2 and 120),
  category text not null check (
    category in ('prohibition','warning','mandatory','information','supplementary','unknown')
  ),
  geom extensions.geography(Point,4326) not null,
  heading_deg double precision check (heading_deg >= 0 and heading_deg < 360),
  created_at timestamptz not null default now()
);
create index if not exists idx_traffic_signs_geom on public.traffic_signs using gist(geom);
create index if not exists idx_traffic_signs_user_created
  on public.traffic_signs (user_id, created_at desc);
alter table public.traffic_signs enable row level security;
revoke all on public.traffic_signs from public, anon, authenticated;

-- Lưu biển báo. Cùng tên, cùng chiều trong bán kính 25 m thì trả lại biển đã có, không tạo bản trùng.
create or replace function public.create_traffic_sign(
  p_label text,
  p_category text,
  p_lat double precision,
  p_lng double precision,
  p_heading_deg double precision default null
)
returns table (
  id uuid, label text, category text, lat double precision, lng double precision,
  heading_deg double precision, created_at timestamptz
)
language plpgsql
security definer
set search_path = ''
as $function$
#variable_conflict use_column
declare
  v_user_id uuid := auth.uid();
  v_label text := pg_catalog.btrim(p_label);
  v_geom extensions.geography;
  v_id uuid;
begin
  if v_user_id is null then
    raise exception using errcode = '42501', message = 'Authentication required';
  end if;
  if v_label is null or pg_catalog.char_length(v_label) not between 2 and 120
    or p_lat is null or p_lng is null
    or p_lat < -90 or p_lat > 90 or p_lng < -180 or p_lng > 180 then
    raise exception using errcode = '22023', message = 'Invalid traffic sign';
  end if;
  v_geom := extensions.st_setsrid(extensions.st_makepoint(p_lng, p_lat), 4326)::extensions.geography;

  -- Tuần tự hóa việc ghi để hai người gửi cùng lúc không tạo hai biển trùng.
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtext('traffic_signs'));

  select sign.id into v_id
  from public.traffic_signs as sign
  where pg_catalog.lower(sign.label) = pg_catalog.lower(v_label)
    and extensions.st_dwithin(sign.geom, v_geom, 25)
    and (
      -- Biển đã lưu cho cả hai chiều thì bao luôn biển một chiều.
      sign.heading_deg is null
      or pg_catalog.abs(
        pg_catalog.mod((sign.heading_deg - p_heading_deg + 540)::numeric, 360) - 180
      ) <= 60
    )
  order by sign.created_at
  limit 1;

  if v_id is null then
    if (
      select pg_catalog.count(*) from public.traffic_signs as sign
      where sign.user_id = v_user_id and sign.created_at > pg_catalog.now() - interval '1 hour'
    ) >= 20 then
      raise exception using errcode = 'P0001', message = 'TRAFFIC_SIGN_RATE_LIMIT';
    end if;
    insert into public.traffic_signs as sign (user_id, label, category, geom, heading_deg)
    values (v_user_id, v_label, p_category, v_geom, p_heading_deg)
    returning sign.id into v_id;
  end if;

  return query
  select sign.id, sign.label, sign.category,
    extensions.st_y(sign.geom::extensions.geometry),
    extensions.st_x(sign.geom::extensions.geometry),
    sign.heading_deg, sign.created_at
  from public.traffic_signs as sign
  where sign.id = v_id;
end;
$function$;
revoke all on function public.create_traffic_sign(text,text,double precision,double precision,double precision) from public, anon;
grant execute on function public.create_traffic_sign(text,text,double precision,double precision,double precision) to authenticated;

-- Biển cách đoạn tuyến tối đa 60 m (web lọc chặt hơn theo hình học đầy đủ và chiều đi).
-- p_line là GeoJSON LineString.
create or replace function public.get_traffic_signs_along_route(p_line text)
returns table (
  id uuid, label text, category text, lat double precision, lng double precision,
  heading_deg double precision, created_at timestamptz
)
language plpgsql
stable
security definer
set search_path = ''
as $function$
declare
  v_line extensions.geography;
begin
  -- Tài khoản ẩn danh của Supabase cũng mang role authenticated nên phải chặn riêng.
  if auth.uid() is null or coalesce((auth.jwt() ->> 'is_anonymous')::boolean, false) then
    raise exception using errcode = '42501', message = 'Authentication required';
  end if;
  if p_line is null or pg_catalog.length(p_line) > 100000 then
    raise exception using errcode = '22023', message = 'Invalid route';
  end if;
  v_line := extensions.st_setsrid(extensions.st_geomfromgeojson(p_line), 4326)::extensions.geography;

  return query
  select sign.id, sign.label, sign.category,
    extensions.st_y(sign.geom::extensions.geometry),
    extensions.st_x(sign.geom::extensions.geometry),
    sign.heading_deg, sign.created_at
  from public.traffic_signs as sign
  where extensions.st_dwithin(sign.geom, v_line, 60)
  order by sign.created_at desc
  limit 500;
end;
$function$;
revoke all on function public.get_traffic_signs_along_route(text) from public, anon;
grant execute on function public.get_traffic_signs_along_route(text) to authenticated;

-- Người đóng góp được xóa biển của chính mình (ghi sai vị trí, sai tên).
create or replace function public.delete_traffic_sign(p_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $function$
begin
  if auth.uid() is null then
    raise exception using errcode = '42501', message = 'Authentication required';
  end if;
  delete from public.traffic_signs as sign where sign.id = p_id and sign.user_id = auth.uid();
  if not found then
    raise exception using errcode = 'P0002', message = 'Traffic sign not found';
  end if;
end;
$function$;
revoke all on function public.delete_traffic_sign(uuid) from public, anon;
grant execute on function public.delete_traffic_sign(uuid) to authenticated;

notify pgrst, 'reload schema';
commit;
