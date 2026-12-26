-- Задания 1, 3, 4, 7, 11, 12 и 18 решают и без программы, код к ним можно не прикладывать.
-- В адаптации это 11 (граф) и 12 (код Фано), остальные задачи там на программирование.
create or replace function public.ny_check(p_key text, p_sid uuid, p_task text, p_answer text, p_code text) returns jsonb
language plpgsql security definer set search_path=public,pg_temp as $$
declare t ny_tasks; good boolean; bad int; recent int;
begin
  perform ny_guard(p_key);
  perform 1 from ny_students where sid=p_sid for update;
  if not found then raise exception 'unknown student'; end if;
  if exists(select 1 from ny_reveals where sid=p_sid and task=p_task) then
    return jsonb_build_object('ok',false,'revealed',true);
  end if;
  select * into t from ny_tasks where id=p_task;
  if not found then raise exception 'unknown task'; end if;
  if t.level like 'lesson-%' and not exists(
    select 1 from ny_students s where s.sid=p_sid and t.level=case
      when s.grp in ('1','2','3','4','5','6') then 'lesson-1'
      when s.grp in ('7','8') then 'lesson-'||s.grp end
  ) then raise exception 'unknown task'; end if;
  if p_task !~ '^lesson-(1-exam4|9-povt4)-(1|3|4|7|11|12|18)$|^lesson-[78]-adapt-(11|12)$'
    and length(regexp_replace(coalesce(p_code,''),'\s','','g'))<10 then return jsonb_build_object('error','code'); end if;
  if ny_clean(p_answer)='' then return jsonb_build_object('error','answer'); end if;
  select count(*) into recent from ny_attempts where sid=p_sid and at>now()-interval '12 seconds';
  if recent>=6 then return jsonb_build_object('error','slow'); end if;
  good := case
    when t.id ~ '^lesson-[78]-adapt-(6|8)$' then btrim(p_answer)=btrim(t.answer)
    when t.id ~ '^lesson-[78]-adapt-(9|10)$' then
      regexp_replace(btrim(p_answer),'\s*([\[\],])\s*','\1','g')=
      regexp_replace(btrim(t.answer),'\s*([\[\],])\s*','\1','g')
    else ny_clean(p_answer)=ny_clean(t.answer) end;
  insert into ny_attempts(sid,task,answer,code,ok) values(p_sid,p_task,left(p_answer,200),left(coalesce(p_code,''),20000),good);
  update ny_students set seen_at=now(), playing_at=now(), task=p_task, level=t.level where sid=p_sid;
  select count(*) into bad from ny_attempts where sid=p_sid and task=p_task and not ok;
  return jsonb_build_object('ok',good,'misses',bad,'pending',ny_target(p_sid),'canReveal',not good and
    case when jsonb_typeof(t.solution)='array' then jsonb_array_length(t.solution)>0 else false end);
end $$;
