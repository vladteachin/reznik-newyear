-- Односторонняя загрузка списка учеников. Исторические входы и результаты игры не используются для сверки.
begin;
create table if not exists public.ny_roster (
  student_ref text not null check (student_ref ~ '^[A-Za-z0-9._:-]{1,128}$'),
  first_name text not null check (first_name ~ '^[^[:space:][:digit:]<>&"]{2,30}$'),
  last_name text not null check (last_name ~ '^[^[:space:][:digit:]<>&"]{1,30}$'),
  middle_name text check (middle_name ~ '^[^[:space:][:digit:]<>&"]{1,30}$'),
  grp text not null check (grp ~ '^[1-8]$'),
  synced_at timestamptz not null,
  primary key (student_ref,grp),
  check (length(concat_ws(' ',first_name,last_name,middle_name))<=80)
);
alter table public.ny_roster enable row level security;
revoke all on table public.ny_roster from public;

-- Принимается полный снимок активных участников. Ошибка откатывает замену целиком.
create or replace function public.ny_roster_replace(p_rows jsonb,p_as_of timestamptz)
returns integer language plpgsql security definer set search_path=pg_catalog,public,pg_temp as $$
declare loaded integer;
begin
  if p_as_of is null or not isfinite(p_as_of) or jsonb_typeof(p_rows) is distinct from 'array'
    or jsonb_array_length(p_rows)=0 then raise exception 'invalid roster'; end if;
  lock table public.ny_roster in exclusive mode;
  if exists(select 1 from public.ny_roster where synced_at>=p_as_of) then
    raise exception 'outdated roster';
  end if;
  delete from public.ny_roster;
  insert into public.ny_roster(student_ref,first_name,last_name,middle_name,grp,synced_at)
    select btrim(student_ref),btrim(first_name),btrim(last_name),nullif(btrim(middle_name),''),btrim(grp),p_as_of
    from jsonb_to_recordset(p_rows) as s(student_ref text,first_name text,last_name text,middle_name text,grp text);
  get diagnostics loaded=row_count;
  return loaded;
end $$;

create or replace function public.ny_roster_key(p_text text)
returns text language sql immutable strict set search_path=pg_catalog as $$
  select lower(translate(btrim(regexp_replace(p_text,'[[:space:]]+',' ','g')),
    'АБВГДЕЁЖЗИЙКЛМНОПРСТУФХЦЧШЩЪЫЬЭЮЯё‐‑–—’ʼ',
    'абвгдеежзийклмнопрстуфхцчшщъыьэюяе----'''''));
$$;

-- Только сервер игры. Ни список учеников, ни список возможных групп клиенту не возвращаются.
create or replace function public.ny_roster_match(p_key text,p_input text)
returns jsonb language plpgsql security definer set search_path=pg_catalog,public,pg_temp as $$
declare needle text; entry public.ny_roster%rowtype;
begin
  perform public.ny_guard(p_key);
  if not exists(select 1 from public.ny_roster) then return jsonb_build_object('error','roster_offline'); end if;
  needle:=public.ny_roster_key(p_input);
  begin
    select * into strict entry from public.ny_roster
    where needle in (
      public.ny_roster_key(first_name||' '||last_name),
      public.ny_roster_key(last_name||' '||first_name),
      public.ny_roster_key(first_name||' '||last_name||' '||middle_name),
      public.ny_roster_key(last_name||' '||first_name||' '||middle_name),
      public.ny_roster_key(first_name||' '||middle_name||' '||last_name)
    );
  exception
    when no_data_found then return jsonb_build_object('error','missing');
    when too_many_rows then return jsonb_build_object('error','ambiguous');
  end;
  if exists(select 1 from public.ny_roster where student_ref=entry.student_ref and grp<>entry.grp) then
    return jsonb_build_object('error','ambiguous');
  end if;
  return jsonb_build_object('ref',entry.student_ref,'group',entry.grp,'name',entry.first_name||' '||entry.last_name);
end $$;

create or replace function public.ny_roster_status(p_key text)
returns jsonb language plpgsql security definer set search_path=pg_catalog,public,pg_temp as $$
begin
  perform public.ny_guard(p_key);
  return (select jsonb_build_object('updated',max(synced_at),'groups',count(distinct grp)) from public.ny_roster);
end $$;

revoke all on function public.ny_roster_key(text),public.ny_roster_match(text,text),public.ny_roster_status(text),
  public.ny_roster_replace(jsonb,timestamptz) from public;
do $$
declare r text;
begin
  foreach r in array array['anon','authenticated'] loop
    if exists(select 1 from pg_roles where rolname=r) then
      execute format('revoke all on table public.ny_roster from %I',r);
      execute format('revoke all on function public.ny_roster_key(text),public.ny_roster_match(text,text),
        public.ny_roster_status(text),public.ny_roster_replace(jsonb,timestamptz) from %I',r);
    end if;
  end loop;
  if exists(select 1 from pg_roles where rolname='anon') then
    grant execute on function public.ny_roster_match(text,text),public.ny_roster_status(text) to anon;
  end if;
  if exists(select 1 from pg_roles where rolname='service_role') then
    grant execute on function public.ny_roster_replace(jsonb,timestamptz) to service_role;
  end if;
end $$;
commit;
