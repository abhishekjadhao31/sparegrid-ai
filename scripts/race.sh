#!/usr/bin/env bash
# Run only in a newly initialized, Unix-socket-only cluster.
set -euo pipefail
dir=$(mktemp -d /tmp/sparegrid.XXXXXXXX)
export PGHOST="$dir" PGUSER=postgres PGDATABASE=postgres PGPORT=5432
unset PGSERVICE PGHOSTADDR PGOPTIONS
initdb -U postgres -D "$dir/data" --auth-local=trust --auth-host=reject --locale=C -E UTF8 > /dev/null
pg_ctl -D "$dir/data" -o "-c listen_addresses='' -k $dir -c jit=off" -l "$dir/log" -w start
trap 'pg_ctl -D "$dir/data" -m immediate -w stop; rm -rf -- "$dir"' EXIT
sql(){ psql -X -qAt -v ON_ERROR_STOP=1 "$@"; }
for f in scripts/test-auth.sql supabase/migrations/*.sql supabase/evaluation.sql scripts/race.sql; do sql -f "$f"; done
accept(){
 PGAPPNAME="buyer$1" sql <<SQL
begin;
select set_config('request.jwt.claim.sub',md5('$1')::uuid::text,true);
select jsonb_build_object('action','accept','validated','on','request',request_id,'quote',id)::text as args from quotations where quantity=$2 \gset
set local role authenticated;
select orders(:'args'::jsonb);
select pg_sleep($3);
commit;
SQL
}
accept A 3 3 >"$dir/a" 2>&1 & first=$!
for n in {1..50};do
 if [[ $(sql -c "select count(*) from pg_stat_activity where application_name='buyerA' and wait_event='PgSleep'") == 1 ]];then break;fi
 sleep .04
done
accept B 4 0 >"$dir/b" 2>&1 & second=$!
sleep .5
blocked=$(sql -c "select count(*) from pg_stat_activity where application_name='buyerB' and cardinality(pg_blocking_pids(pid))>0")
wait "$first" || { cat "$dir/a"; exit 1; }
if wait "$second";then echo "Unexpected second allocation";exit 1;fi
grep 'Insufficient stock' "$dir/b" || { cat "$dir/b"; exit 1; }
result=$(sql -c "select on_hand,reserved,on_hand-reserved,(select count(*) from reservations),(select count(*) from quotations where status='accepted'),(select count(*) from part_requests where status='quoted') from inventory")
echo "Blocked B sessions: $blocked. On-hand|reserved|available|reservations|accepted|still quoted: $result"
[[ $blocked == 1 && "$result" == '5|3|2|1|1|1' ]]
