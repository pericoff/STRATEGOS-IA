-- STRATEGOS IA | Historical archive of completed and in-progress game snapshots.
-- This migration does NOT change or reset public.cbc_game.
-- Only verified teachers may list, retrieve, archive or reset game data.
create table if not exists public.cbc_game_archives (
  archive_id bigint generated always as identity primary key,
  game_version bigint not null unique,
  game_name text not null check (length(game_name) between 1 and 120),
  saved_at timestamptz not null default now(),
  saved_by text not null,
  game_state jsonb not null
);
alter table public.cbc_game_archives enable row level security;
revoke all on public.cbc_game_archives from public, anon, authenticated;

create or replace function public.cbc_archive_current(p_name text default null)
returns jsonb language plpgsql security definer set search_path = ''
as $$
declare
 g public.cbc_game%rowtype;
 label text;
 v_archive_id bigint;
 has_activity boolean;
begin
 if not public.cbc_is_teacher() then
  raise exception 'Solo el profesorado autorizado puede guardar partidas';
 end if;
 select * into g from public.cbc_game where id=1 for update;
 if not found then raise exception 'No existe ninguna partida activa'; end if;
 label := coalesce(
   nullif(btrim(p_name),''),
   nullif(btrim(g.state->>'gameName'),''),
   'Partida ' || to_char(now() at time zone 'Europe/Madrid','YYYY-MM-DD HH24:MI')
 );
 if length(label) > 120 then raise exception 'El nombre de la partida supera 120 caracteres'; end if;
 has_activity :=
   coalesce(jsonb_array_length(g.state->'results'),0) > 0
   or coalesce((g.state->>'round')::integer,1) > 1
   or exists (
      select 1 from jsonb_array_elements(coalesce(g.state->'teams','[]'::jsonb)) as t
      where coalesce((t->>'submitted')::boolean,false)
         or coalesce(jsonb_array_length(coalesce(t->'history','[]'::jsonb)),0)>0
   );
 if not has_activity then
   return jsonb_build_object('ok',true,'archived',false,'reason','La partida aún no tiene decisiones ni resultados');
 end if;
 insert into public.cbc_game_archives(game_version,game_name,saved_by,game_state)
 values (g.version,label,lower(coalesce(auth.jwt()->>'email','profesor')),g.state)
 on conflict (game_version) do update
    set game_name = excluded.game_name
 returning archive_id into v_archive_id;
 return jsonb_build_object('ok',true,'archived',true,'id',v_archive_id,'name',label);
end $$;

create or replace function public.cbc_archive_and_reset(p_name text default null)
returns jsonb language plpgsql security definer set search_path = ''
as $$
declare
 archived jsonb;
 new_version bigint;
begin
 if not public.cbc_is_teacher() then
  raise exception 'Solo el profesorado autorizado puede reiniciar';
 end if;
 -- Snapshot and reset are atomic: a failed archive aborts the reset.
 archived:=public.cbc_archive_current(p_name);
 update public.cbc_game
 set state=public.cbc_new_state(),version=version+1,updated_at=now()
 where id=1
 returning version into new_version;
 if new_version is null then raise exception 'La partida no existe'; end if;
 return jsonb_build_object('ok',true,'archive',archived,'version',new_version);
end $$;

-- Existing old clients also archive automatically when they call the legacy reset.
create or replace function public.cbc_reset()
returns jsonb language plpgsql security definer set search_path = ''
as $$
begin
 return public.cbc_archive_and_reset(null);
end $$;

create or replace function public.cbc_list_archives()
returns jsonb language plpgsql stable security definer set search_path = ''
as $$
declare data jsonb;
begin
 if not public.cbc_is_teacher() then raise exception 'Solo el profesorado puede consultar el histórico'; end if;
 select coalesce(jsonb_agg(
    jsonb_build_object(
      'id',a.archive_id,
      'name',a.game_name,
      'savedAt',a.saved_at,
      'savedBy',a.saved_by,
      'rounds',coalesce(jsonb_array_length(a.game_state->'results'),0),
      'complete',coalesce((a.game_state->>'round')::integer,1)=4
         and a.game_state->>'phase'='results',
      'teams',(
        select jsonb_agg(jsonb_build_object('id',t->'id','name',t->'name','active',t->'active')
                         order by (t->>'id')::integer)
        from jsonb_array_elements(coalesce(a.game_state->'teams','[]'::jsonb)) t
      )
    ) order by a.saved_at desc,a.archive_id desc
 ),'[]'::jsonb)
 into data
 from public.cbc_game_archives a;
 return data;
end $$;

create or replace function public.cbc_get_archive(p_archive_id bigint)
returns jsonb language plpgsql stable security definer set search_path = ''
as $$
declare
 a public.cbc_game_archives%rowtype;
 state_clean jsonb;
begin
 if not public.cbc_is_teacher() then raise exception 'Solo el profesorado puede consultar el histórico'; end if;
 select * into a from public.cbc_game_archives where archive_id=p_archive_id;
 if not found then raise exception 'Partida archivada no encontrada'; end if;
 -- Team login codes are never sent back from historical records.
 select jsonb_set(a.game_state,'{teams}',coalesce((
    select jsonb_agg(t-'code' order by (t->>'id')::integer)
    from jsonb_array_elements(coalesce(a.game_state->'teams','[]'::jsonb)) t
 ),'[]'::jsonb))
 into state_clean;
 return jsonb_build_object(
   'id',a.archive_id,'name',a.game_name,'savedAt',a.saved_at,
   'savedBy',a.saved_by,'version',a.game_version,'state',state_clean
 );
end $$;

revoke all on function public.cbc_archive_current(text) from public,anon,authenticated;
revoke all on function public.cbc_archive_and_reset(text) from public,anon,authenticated;
revoke all on function public.cbc_list_archives() from public,anon,authenticated;
revoke all on function public.cbc_get_archive(bigint) from public,anon,authenticated;
revoke all on function public.cbc_reset() from public,anon,authenticated;
grant execute on function public.cbc_archive_current(text) to authenticated;
grant execute on function public.cbc_archive_and_reset(text) to authenticated;
grant execute on function public.cbc_list_archives() to authenticated;
grant execute on function public.cbc_get_archive(bigint) to authenticated;
grant execute on function public.cbc_reset() to authenticated;