-- Кнопка «Идём готовиться к Новому году» появляется у всех учеников по команде преподавателя.
-- Команда действует 12 часов, чтобы к следующему уроку кнопка сама пропала.
create or replace function public.ny_party_on() returns boolean
language sql stable security definer set search_path=public,pg_temp as $$
  select exists(select 1 from ny_config where key='party' and value::timestamptz>now()-interval '12 hours');
$$;

create or replace function public.ny_show_party(p_key text,p_on boolean) returns jsonb
language plpgsql security definer set search_path=public,pg_temp as $$
begin
  perform ny_guard(p_key);
  if p_on then
    insert into ny_config(key,value) values('party',now()::text) on conflict(key) do update set value=excluded.value;
  else
    delete from ny_config where key='party';
  end if;
  return jsonb_build_object('party',ny_party_on());
end $$;

create or replace function public.ny_ping(p_key text, p_sid uuid, p_level text, p_task text) returns jsonb
language plpgsql security definer set search_path=public,pg_temp as $$
begin
  perform ny_guard(p_key);
  if p_task='' then
    update ny_students set playing_at=null where sid=p_sid;
  else
    update ny_students s set seen_at=now(),playing_at=now(),level=p_level,task=p_task
      where s.sid=p_sid and exists(select 1 from ny_tasks t where t.id=p_task and t.level=p_level)
        and (p_level not like 'lesson-%' or
          (p_level='lesson-1' and s.grp in ('1','2','3','4','5','6')) or
          (s.grp in ('7','8') and p_level='lesson-'||s.grp));
  end if;
  return jsonb_build_object('known',found,'party',ny_party_on(),'pending',ny_target(p_sid),
    'seen',exists(select 1 from ny_finales where sid=p_sid and shown_at is not null));
end $$;

create or replace function public.ny_admin(p_key text) returns jsonb
language plpgsql security definer set search_path=public,pg_temp as $$
begin
  perform ny_guard(p_key);
  return jsonb_build_object('now',now(),'party',ny_party_on(),
   'finales',jsonb_build_object(
      'active',(select count(*) from ny_students s where playing_at>now()-interval '150 seconds'
                 and not exists(select 1 from ny_finales f where f.sid=s.sid)),
      'waiting',(select count(*) from ny_finales where shown_at is null),
      'started',(select count(*) from ny_finales where shown_at is not null)),
   'tasks',(select coalesce(jsonb_agg(jsonb_build_object('id',id,'level',level,'pos',pos,'num',num,'title',title,'answer',answer) order by level,pos),'[]') from ny_tasks),
   'students',(select coalesce(jsonb_agg(jsonb_build_object('sid',s.sid,'name',s.name,'group',s.grp,'level',s.level,'task',s.task,'seen',s.seen_at,'created',s.created_at,
      'entered',(select max(e.entered_at) from ny_entries e where e.sid=s.sid),
      'tasks',(select coalesce(jsonb_object_agg(x.task,x.v),'{}') from (select a.task,jsonb_build_object('tries',count(*),'ok',bool_or(a.ok),'last',(array_agg(a.answer order by a.at desc,a.id desc))[1],
        'revealed',(select r.opened_at from ny_reveals r where r.sid=s.sid and r.task=a.task)) v from ny_attempts a where a.sid=s.sid group by a.task) x)) order by s.seen_at desc),'[]') from ny_students s),
   'feed',(select coalesce(jsonb_agg(f),'[]') from (select a.id,a.sid,s.name,s.grp as "group",a.task,a.answer,a.ok,a.at from ny_attempts a join ny_students s using(sid) order by a.id desc limit 40) f));
end $$;

revoke all on function public.ny_party_on(), public.ny_show_party(text,boolean) from public;
do $$
declare role_name text;
begin
  foreach role_name in array array['anon','authenticated'] loop
    if exists(select 1 from pg_roles where rolname=role_name) then
      execute format('revoke all on function public.ny_party_on(), public.ny_show_party(text,boolean) from %I',role_name);
    end if;
  end loop;
  if exists(select 1 from pg_roles where rolname='anon') then
    grant execute on function public.ny_show_party(text,boolean) to anon;
  end if;
end $$;
