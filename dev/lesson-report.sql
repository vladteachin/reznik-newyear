-- Сводка для Влада. Замените обе границы на время занятия с явным часовым поясом.
-- Пример ввода вместо null: timestamptz '2026-12-26 15:00:00+05'.
-- Без обеих границ строки не выдаются. Конец интервала не включён.
with bounds as (
  select null::timestamptz as starts, null::timestamptz as ends
), events as (
  select e.sid,e.entered_at as ts from public.ny_entries e,bounds b
    where e.entered_at>=b.starts and e.entered_at<b.ends
  union all
  select a.sid,a.at from public.ny_attempts a,bounds b where a.at>=b.starts and a.at<b.ends
  union all
  select r.sid,r.opened_at from public.ny_reveals r,bounds b where r.opened_at>=b.starts and r.opened_at<b.ends
), active as (
  select sid,min(ts) as first_event,max(ts) as last_event from events group by sid
), attempts as (
  select a.sid,count(*) as tries,
    count(distinct a.task) filter (where a.ok and exists(select 1 from public.ny_attempts w
      where w.sid=a.sid and w.task=a.task and not w.ok)) as halves,
    array_agg(distinct a.task order by a.task) filter (where a.ok) as solved
  from public.ny_attempts a,bounds b
  where a.at>=b.starts and a.at<b.ends group by a.sid
), reviews as (
  select r.sid,array_agg(r.task order by r.task) as reviewed from public.ny_reveals r,bounds b
  where r.opened_at>=b.starts and r.opened_at<b.ends group by r.sid
)
select s.name,s.grp,e.first_event,e.last_event,
       coalesce(a.tries,0) as tries,coalesce(cardinality(a.solved),0)-0.5*coalesce(a.halves,0) as points,
       coalesce(a.solved,array[]::text[]) as solved_tasks,
       coalesce(r.reviewed,array[]::text[]) as reviewed_tasks,
       count(*) over(partition by s.grp,replace(lower(s.name),'ё','е')) > 1 as check_duplicate
from active e join public.ny_students s on s.sid=e.sid
left join attempts a on a.sid=s.sid left join reviews r on r.sid=s.sid
order by s.grp,s.name,e.first_event;
