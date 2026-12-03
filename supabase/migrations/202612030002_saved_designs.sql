begin;

create table public.designs (
    owner_id uuid not null references auth.users (id) on delete cascade,
    id uuid not null,
    document jsonb not null,
    created_at timestamptz not null default now(),
    updated_at timestamptz not null default now(),
    primary key (owner_id, id),
    check ((jsonb_typeof(document) = 'object'
        and document->'schemaVersion' = '1'::jsonb
        and document->>'id' = id::text
        and jsonb_typeof(document->'name') = 'string'
        and char_length(btrim(document->>'name')) between 1 and 80
        and document->>'template' in ('landing', 'dashboard')
        and jsonb_typeof(document->'color') = 'object'
        and document->'color'->'schemaVersion' = '1'::jsonb
        and jsonb_typeof(document->'typeface') = 'object'
        and jsonb_typeof(document->'typeface'->'fontId') = 'string'
        and case when jsonb_typeof(document->'forms') = 'array'
            then jsonb_array_length(document->'forms') between 1 and 20 else false end) is true),
    check (octet_length(document::text) <= 131072)
);
create index designs_owner_updated on public.designs (owner_id, updated_at desc, id);
alter table public.designs enable row level security;
revoke all on public.designs from public, anon, authenticated;
grant select, insert, delete on public.designs to authenticated;
grant update (document) on public.designs to authenticated;
create policy designs_select on public.designs for select to authenticated using ((select auth.uid()) = owner_id);
create policy designs_insert on public.designs for insert to authenticated with check ((select auth.uid()) = owner_id);
create policy designs_update on public.designs for update to authenticated using ((select auth.uid()) = owner_id) with check ((select auth.uid()) = owner_id);
create policy designs_delete on public.designs for delete to authenticated using ((select auth.uid()) = owner_id);

create table public.design_quotas (
    owner_id uuid primary key references auth.users (id) on delete cascade,
    saved_count integer not null default 0 check (saved_count between 0 and 4)
);
alter table public.design_quotas enable row level security;
revoke all on public.design_quotas from public, anon, authenticated;
create function public.nuance_design_quota() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
    if tg_op = 'DELETE' then
        update public.design_quotas set saved_count = greatest(saved_count - 1, 0) where owner_id = old.owner_id;
        return old;
    end if;
    insert into public.design_quotas (owner_id) values (new.owner_id) on conflict (owner_id) do nothing;
    update public.design_quotas set saved_count = saved_count + 1 where owner_id = new.owner_id and saved_count < 4;
    if not found then
        raise exception using errcode = '23514', message = 'You can save up to four designs. Delete one to make room.';
    end if;
    return new;
end;
$$;
revoke all on function public.nuance_design_quota() from public, anon, authenticated;
create trigger designs_quota after insert or delete on public.designs for each row execute function public.nuance_design_quota();
create trigger designs_updated before update on public.designs for each row execute function public.nuance_set_updated_at();

commit;
