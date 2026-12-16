-- Reader poll storage (Supabase / Postgres). Tables sit in a private schema that the public API cannot read;
-- the site reaches them only through the two functions below. Set the shared secret separately:
--   insert into camilot.config values ('poll_secret', '<same value as the POLL_SECRET env var on Vercel>');
create schema if not exists camilot;
revoke all on schema camilot from public, anon, authenticated;
create table if not exists camilot.config (k text primary key, v text not null);
create table if not exists camilot.votes (
  forecast_id text not null check (forecast_id ~ '^[0-9]{3}$'),
  client_hash text not null check (length(client_hash) = 64),
  ip_hash text not null check (length(ip_hash) = 64),
  choice boolean not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  primary key (forecast_id, client_hash)
);
create index if not exists votes_ip on camilot.votes (forecast_id, ip_hash, created_at);
create table if not exists camilot.vote_log (ip_hash text not null, at timestamptz not null default now());
create index if not exists vote_log_ip on camilot.vote_log (ip_hash, at);
alter table camilot.config enable row level security;
alter table camilot.votes enable row level security;
alter table camilot.vote_log enable row level security;

create or replace function public.camilot_vote(p_secret text, p_forecast text, p_client text, p_ip text, p_choice boolean)
returns json language plpgsql security definer set search_path = '' as $$
declare v_yes int; v_no int;
begin
  if p_secret is null or p_secret is distinct from (select v from camilot.config where k = 'poll_secret') then
    return json_build_object('error', 'forbidden');
  end if;
  if p_forecast !~ '^[0-9]{3}$' or length(p_client) <> 64 or length(p_ip) <> 64 or p_choice is null then
    return json_build_object('error', 'bad');
  end if;
  if random() < 0.02 then delete from camilot.vote_log where at < now() - interval '2 days'; end if;
  if (select count(*) from camilot.vote_log where ip_hash = p_ip and at > now() - interval '1 hour') >= 60 then
    return json_build_object('error', 'limit');
  end if;
  insert into camilot.vote_log (ip_hash) values (p_ip);
  if exists (select 1 from camilot.votes where forecast_id = p_forecast and client_hash = p_client) then
    update camilot.votes set choice = p_choice, updated_at = now() where forecast_id = p_forecast and client_hash = p_client;
  else
    if (select count(*) from camilot.votes where forecast_id = p_forecast and ip_hash = p_ip and created_at > now() - interval '1 day') >= 20 then
      return json_build_object('error', 'limit');
    end if;
    insert into camilot.votes (forecast_id, client_hash, ip_hash, choice) values (p_forecast, p_client, p_ip, p_choice);
  end if;
  select count(*) filter (where choice), count(*) filter (where not choice) into v_yes, v_no from camilot.votes where forecast_id = p_forecast;
  return json_build_object('yes', v_yes, 'no', v_no);
end $$;

create or replace function public.camilot_counts(p_ids text[])
returns table (forecast_id text, yes int, no int) language sql stable security definer set search_path = '' as $$
  select v.forecast_id, (count(*) filter (where v.choice))::int, (count(*) filter (where not v.choice))::int
  from camilot.votes v where v.forecast_id = any (p_ids[1:40]) group by v.forecast_id
$$;

revoke all on function public.camilot_vote(text, text, text, text, boolean) from public;
revoke all on function public.camilot_counts(text[]) from public;
grant execute on function public.camilot_vote(text, text, text, text, boolean) to anon, authenticated;
grant execute on function public.camilot_counts(text[]) to anon, authenticated;
