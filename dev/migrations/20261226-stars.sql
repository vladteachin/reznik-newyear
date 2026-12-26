-- Звёзды: с первого раза 1, после ошибки 0,5, открытый разбор 0. Данные не меняются.
create or replace function public.ny_start_finale(p_key text,p_sid uuid,p_task text) returns jsonb
language plpgsql security definer set search_path=public,pg_temp as $$
declare goal int; winners numeric; finished int; total int; issued boolean;
        cohort text; lesson text; pattern text; required int;
begin
  perform ny_guard(p_key);
  select case when s.grp='1' then 15 when s.grp='3' then 12
              when s.grp in ('2','4','5','6') then 9
              when s.grp='7' then 6 when s.grp='8' then 8 end, s.grp
    into goal,cohort from ny_students s where s.sid=p_sid for update;
  if not found or not (exists(select 1 from ny_attempts where sid=p_sid and task=p_task and ok)
      or exists(select 1 from ny_reveals where sid=p_sid and task=p_task))
    then return jsonb_build_object('start',false); end if;
  if exists(select 1 from ny_finales where sid=p_sid and shown_at is not null)
    then return jsonb_build_object('start',false,'seen',true); end if;

  if ny_target(p_sid) is distinct from p_task then
    -- Считаем только задачи своего варианта. Решение с первого раза даёт звезду,
    -- после ошибки 0,5 звезды. Разбор завершает задачу без звезды.
    lesson:=case when cohort in ('7','8') then 'lesson-'||cohort else 'lesson-1' end;
    pattern:=case when cohort in ('7','8') then lesson||'-adapt-%' else 'lesson-1-exam4-%' end;
    required:=case cohort when '7' then 12 when '8' then 16 else 27 end;
    if goal is null or not exists(select 1 from ny_tasks where id=p_task
           and level=lesson and id like pattern) then
      return jsonb_build_object('start',false);
    end if;
    select coalesce(sum(case when won and missed then 0.5 when won then 1 else 0 end),0),
           count(*) filter(where won or reviewed),count(*)
      into winners,finished,total from (
       select exists(select 1 from ny_attempts a where a.sid=p_sid and a.task=t.id and a.ok) as won,
              exists(select 1 from ny_attempts a where a.sid=p_sid and a.task=t.id and not a.ok) as missed,
              exists(select 1 from ny_reveals r where r.sid=p_sid and r.task=t.id) as reviewed
       from ny_tasks t where t.level=lesson and t.id like pattern
      ) progress;
    if winners<goal and (total<>required or finished<>total) then
      return jsonb_build_object('start',false);
    end if;
  end if;
  insert into ny_finales(sid,task,shown_at) values(p_sid,p_task,now())
    on conflict(sid) do update set task=excluded.task,shown_at=excluded.shown_at
      where ny_finales.shown_at is null;
  issued:=found;
  return jsonb_build_object('start',issued,'seen',true);
end $$;
