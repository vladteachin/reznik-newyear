-- Ставки на странице рулетки: будет ли ЕГЭ 2027 самым сложным за всю историю.
-- С одного устройства один голос, его можно передвинуть. Имён здесь нет.
create table if not exists public.ny_bets(
  voter uuid primary key, choice text not null check(choice in ('yes','no')),
  at timestamptz not null default now());
alter table public.ny_bets enable row level security;

create or replace function public.ny_bet(p_key text,p_voter uuid,p_choice text) returns jsonb
language plpgsql security definer set search_path=public,pg_temp as $$
begin
  perform ny_guard(p_key);
  if p_choice in ('yes','no') then
    insert into ny_bets(voter,choice) values(p_voter,p_choice)
      on conflict(voter) do update set choice=excluded.choice,at=now();
  end if;
  return (select jsonb_build_object('yes',count(*) filter(where choice='yes'),'no',count(*) filter(where choice='no'),
    'mine',(select choice from ny_bets where voter=p_voter)) from ny_bets);
end $$;

revoke all on function public.ny_bet(text,uuid,text) from public;
do $$
declare role_name text;
begin
  foreach role_name in array array['anon','authenticated'] loop
    if exists(select 1 from pg_roles where rolname=role_name) then
      execute format('revoke all on table public.ny_bets from %I',role_name);
      execute format('revoke all on function public.ny_bet(text,uuid,text) from %I',role_name);
    end if;
  end loop;
  if exists(select 1 from pg_roles where rolname='anon') then
    grant execute on function public.ny_bet(text,uuid,text) to anon;
  end if;
end $$;
