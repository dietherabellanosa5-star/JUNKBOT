-- In-app notifications for moderation outcomes and creator account actions.
-- Extend the existing saved-listing notification inbox; do not recreate it.
alter table public.notifications
 add column if not exists notification_type text not null default 'saved_listing',
 add column if not exists href text not null default '/notifications';
alter table public.notifications alter column listing_id drop not null;
alter table public.notifications alter column version_id drop not null;
drop policy if exists "Users mark their own notifications read" on public.notifications;
alter table public.notifications drop constraint if exists notification_title_length;
alter table public.notifications add constraint notification_title_length check(char_length(title) between 1 and 160);
alter table public.notifications drop constraint if exists notification_message_length;
alter table public.notifications add constraint notification_message_length check(char_length(message)<=1000);
alter table public.notifications add constraint notifications_type_check
 check(notification_type in ('saved_listing','report_update','copyright_update','appeal_update','creator_moderation'));

create or replace function public.mark_notification_read(p_notification_id uuid)
returns void language plpgsql security definer set search_path=public as $$
begin
 if auth.uid() is null then raise exception 'Sign in is required'; end if;
 update public.notifications set read_at=coalesce(read_at,now())
 where id=p_notification_id and user_id=auth.uid();
end; $$;

create or replace function public.mark_all_notifications_read()
returns void language plpgsql security definer set search_path=public as $$
begin
 if auth.uid() is null then raise exception 'Sign in is required'; end if;
 update public.notifications set read_at=now()
 where user_id=auth.uid() and read_at is null;
end; $$;
revoke all on function public.mark_notification_read(uuid) from public,anon;
revoke all on function public.mark_all_notifications_read() from public,anon;
grant execute on function public.mark_notification_read(uuid) to authenticated;
grant execute on function public.mark_all_notifications_read() to authenticated;

create or replace function public.notify_reporter_of_report_update()
returns trigger language plpgsql security definer set search_path=public as $$
begin
 if new.status is distinct from old.status then
  insert into public.notifications(user_id,notification_type,title,message,href)
  values(new.reporter_id,'report_update','Your content report was updated',
   'The status of your report is now: '||replace(new.status,'_',' ')||'.',
   '/reports');
 end if;
 return new;
end; $$;
create trigger reports_notify_status after update of status on public.reports
 for each row execute function public.notify_reporter_of_report_update();

create or replace function public.notify_copyright_reporter_of_update()
returns trigger language plpgsql security definer set search_path=public as $$
begin
 if new.status is distinct from old.status or new.admin_note is distinct from old.admin_note then
  insert into public.notifications(user_id,notification_type,title,message,href)
  values(new.reporter_id,'copyright_update','Your copyright concern was updated',
   'The status of your copyright concern is now: '||replace(new.status,'_',' ')||'.'||case when coalesce(new.admin_note,'')<>'' then ' Moderator response: '||left(new.admin_note,700) else '' end,
   '/reports');
 end if;
 return new;
end; $$;
create trigger copyright_reports_notify_update after update of status,admin_note on public.copyright_reports
 for each row execute function public.notify_copyright_reporter_of_update();

create or replace function public.notify_creator_of_appeal_update()
returns trigger language plpgsql security definer set search_path=public as $$
begin
 if new.status is distinct from old.status or new.admin_note is distinct from old.admin_note then
  insert into public.notifications(user_id,notification_type,title,message,href)
  values(new.creator_id,'appeal_update','Your listing appeal was updated',
   'The appeal status is now: '||replace(new.status,'_',' ')||'.'||case when coalesce(new.admin_note,'')<>'' then ' Moderator response: '||left(new.admin_note,700) else '' end,
   '/creators/dashboard');
 end if;
 return new;
end; $$;
create trigger creator_appeals_notify_update after update of status,admin_note on public.creator_appeals
 for each row execute function public.notify_creator_of_appeal_update();

create or replace function public.notify_creator_of_moderation_event()
returns trigger language plpgsql security definer set search_path=public as $$
declare heading text; body text;
begin
 heading:=case new.event_type when 'warning' then 'Creator account warning'
  when 'suspension' then 'Creator account suspended' else 'Creator suspension lifted' end;
 body:=new.reason||case when new.expires_at is not null then ' Expires: '||to_char(new.expires_at at time zone 'UTC','YYYY-MM-DD HH24:MI')||' UTC.' else '' end;
 insert into public.notifications(user_id,notification_type,title,message,href)
 values(new.creator_id,'creator_moderation',heading,left(body,1000),'/creators/dashboard');
 return new;
end; $$;
create trigger creator_moderation_notify after insert on public.creator_moderation_events
 for each row execute function public.notify_creator_of_moderation_event();
