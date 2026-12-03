begin;

-- Preserve existing three-study libraries. The counter can still represent them,
-- but new inserts require fewer than two saved studies for that component.
create or replace function public.nuance_form_study_quota() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
    if tg_op = 'DELETE' then
        update public.form_study_quotas set saved_count = greatest(saved_count - 1, 0)
        where owner_id = old.owner_id and setting = old.setting;
        return old;
    end if;
    insert into public.form_study_quotas (owner_id, setting) values (new.owner_id, new.setting)
        on conflict (owner_id, setting) do nothing;
    update public.form_study_quotas set saved_count = saved_count + 1
        where owner_id = new.owner_id and setting = new.setting and saved_count < 2;
    if not found then
        raise exception using errcode = '23514', message = 'You can save up to two studies per Form component. Replace or delete one to make room.';
    end if;
    return new;
end;
$$;
revoke all on function public.nuance_form_study_quota() from public, anon, authenticated;

commit;
