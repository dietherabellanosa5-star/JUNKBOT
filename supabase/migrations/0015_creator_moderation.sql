-- Creator warnings and temporary/permanent publishing suspensions.
create table public.creator_moderation_events (
 id uuid primary key default gen_random_uuid(),
 creator_id uuid not null references public.profiles(id) on delete restrict,
 admin_id uuid not null references public.profiles(id) on delete restrict,
 event_type text not null check(event_type in ('warning','suspension','suspension_lifted')),
 reason text not null check(char_length(btrim(reason)) between 5 and 2000),
 expires_at timestamptz,
 created_at timestamptz not null default timezone('utc',now()),
 constraint suspension_expiry_type check (
  (event_type='suspension' and (expires_at is null or expires_at>created_at))
  or (event_type<>'suspension' and expires_at is null)
 )
);
create index creator_moderation_events_creator_created_idx on public.creator_moderation_events(creator_id,created_at desc);
alter table public.creator_moderation_events enable row level security;
create policy "Creators and admins read moderation events" on public.creator_moderation_events
 for select to authenticated using(creator_id=auth.uid() or public.is_admin());

create or replace function public.creator_is_suspended(p_creator_id uuid)
returns boolean language sql stable security definer set search_path=public as $$
 select exists(select 1 from public.creator_moderation_events e
  where e.creator_id=p_creator_id and e.event_type='suspension'
   and (e.expires_at is null or e.expires_at>now())
   and not exists(select 1 from public.creator_moderation_events lift
    where lift.creator_id=e.creator_id and lift.event_type='suspension_lifted'
     and lift.created_at>e.created_at));
$$;

create or replace function public.admin_record_creator_moderation(
 p_creator_id uuid,p_event_type text,p_reason text,p_expires_at timestamptz default null
) returns uuid language plpgsql security definer set search_path=public as $$
declare new_id uuid;
begin
 if not public.is_admin() then raise exception 'Administrator access is required'; end if;
 if p_event_type not in ('warning','suspension','suspension_lifted') then raise exception 'Invalid moderation action'; end if;
 if char_length(btrim(coalesce(p_reason,''))) not between 5 and 2000 then raise exception 'Reason must be 5 to 2000 characters'; end if;
 if p_event_type='suspension' and p_expires_at is not null and p_expires_at<=now() then raise exception 'Suspension expiry must be in the future'; end if;
 if p_event_type<>'suspension' and p_expires_at is not null then raise exception 'Only suspensions can have an expiry'; end if;
 if not exists(select 1 from public.profiles where id=p_creator_id and role='creator') then raise exception 'Approved creator account not found'; end if;
 if p_event_type='suspension_lifted' and not public.creator_is_suspended(p_creator_id) then raise exception 'Creator has no active suspension'; end if;
 insert into public.creator_moderation_events(creator_id,admin_id,event_type,reason,expires_at)
 values(p_creator_id,auth.uid(),p_event_type,btrim(p_reason),p_expires_at) returning id into new_id;
 insert into public.moderation_actions(admin_id,action,notes)
 values(auth.uid(),'creator_'||p_event_type,'Creator '||p_creator_id::text||': '||left(btrim(p_reason),1800));
 return new_id;
end; $$;
revoke all on function public.admin_record_creator_moderation(uuid,text,text,timestamptz) from public,anon;
grant execute on function public.admin_record_creator_moderation(uuid,text,text,timestamptz) to authenticated;

create or replace function public.guard_suspended_creator_submission()
returns trigger language plpgsql security definer set search_path=public as $$
begin
 if new.status='pending_review' and old.status is distinct from new.status
  and public.creator_is_suspended(new.creator_id) then
  raise exception 'Creator account is suspended from submitting listings';
 end if;
 return new;
end; $$;
drop trigger if exists listings_suspension_guard on public.listings;
create trigger listings_suspension_guard before update of status on public.listings
 for each row execute function public.guard_suspended_creator_submission();
