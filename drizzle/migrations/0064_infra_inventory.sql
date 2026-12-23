-- Quantities never share a unit implicitly. The SKU, purchase lot, serialized
-- asset and physical address have independent identities. Authorization is
-- enforced by the RPC gateway, never by direct access to these relations.
create table infra.depots (
  context_id uuid not null references infra.contexts, id uuid default gen_random_uuid(),
  code text not null, label text not null, kind text not null, parent_id uuid,
  owner_id uuid not null references public.commission_people, access_rule text not null,
  active boolean not null default true, version integer not null default 1,
  author uuid not null default auth.uid(), created_at timestamptz not null default clock_timestamp(),
  updated_at timestamptz not null default clock_timestamp(), updated_by uuid not null default auth.uid(),
  primary key(context_id,id), unique(context_id,code),
  foreign key(context_id,parent_id) references infra.depots,
  check(kind in ('depot','room','box','shelf','bin')),
  check((kind='depot')=(parent_id is null)), check(id<>parent_id)
);
create index infra_depot_parent on infra.depots(context_id,parent_id);
create table infra.item_catalog (
  context_id uuid not null references infra.contexts, id uuid default gen_random_uuid(),
  label text not null, category text not null, kind text not null, unit text not null,
  digits smallint not null check(digits between 0 and 3), serialized boolean not null,
  author uuid not null default auth.uid(), created_at timestamptz not null default clock_timestamp(),
  primary key(context_id,id), unique(context_id,label,category,kind,unit),
  check(kind in ('consumable','reusable','tool','equipment')),
  check(not serialized or (digits=0 and kind<>'consumable'))
);
create table infra.items (
  context_id uuid not null, id uuid default gen_random_uuid(), catalog_id uuid not null,
  code text not null, specification text not null, active boolean not null default true,
  author uuid not null default auth.uid(), created_at timestamptz not null default clock_timestamp(),
  primary key(context_id,id), unique(context_id,code), unique(context_id,catalog_id,specification),
  foreign key(context_id,catalog_id) references infra.item_catalog
);
-- An asset may be carried into a subsequent edition, without relabeling
-- history or creating two usable copies of the same serial number.
create table infra.asset_registry (
  project_id uuid not null references public.map_projects, id uuid default gen_random_uuid(),
  code text not null, serial text,
  primary key(id), unique(project_id,code), unique(project_id,serial)
);
create table infra.assets (
  context_id uuid not null, id uuid not null references infra.asset_registry, item_id uuid not null,
  code text not null, serial text, meter_type text, capacity numeric(14,3), capacity_unit text,
  condition text not null, custody text not null, depot_id uuid, location_id uuid,
  value numeric(15,2), version integer not null default 1, current_edition boolean not null default true,
  author uuid not null default auth.uid(), created_at timestamptz not null default clock_timestamp(),
  updated_at timestamptz not null default clock_timestamp(),
  primary key(context_id,id), unique(context_id,item_id,id), unique(context_id,code),
  foreign key(context_id,item_id) references infra.items,
  foreign key(context_id,depot_id) references infra.depots,
  foreign key(context_id,location_id) references infra.locations,
  check(meter_type is null or (serial is not null and capacity is not null and capacity_unit is not null)),
  check((capacity_unit is null)=(capacity is null)),
  check(capacity>0 and capacity<'Infinity'), check(value>=0 and value<'Infinity'),
  check(condition in ('fit','inspection','damaged','lost','written_off')),
  check(custody in ('depot','field','loan','installed','lost','written_off','returned','previous')),
  check((custody='depot')=(depot_id is not null))
);
create unique index infra_asset_current on infra.assets(id) where current_edition;
create index infra_asset_meters on infra.assets(context_id,meter_type,condition,custody);
create index infra_asset_depot on infra.assets(context_id,depot_id,item_id);
create table infra.stock_counts (
  context_id uuid not null, id uuid default gen_random_uuid(), item_id uuid not null, depot_id uuid not null,
  cutoff timestamptz not null, expected numeric(14,3) not null check(expected>=0),
  counted numeric(14,3) not null check(counted>=0 and counted<'Infinity'),
  difference numeric(14,3) generated always as (counted-expected) stored,
  reason text not null, value numeric(15,4) check(value>=0 and value<'Infinity'),
  state text not null default 'pending' check(state in ('pending','approved','rejected')),
  review_reason text, reviewed_by uuid, reviewed_at timestamptz,
  author uuid not null default auth.uid(), created_at timestamptz not null default clock_timestamp(),
  version integer not null default 1, primary key(context_id,id),
  foreign key(context_id,item_id) references infra.items, foreign key(context_id,depot_id) references infra.depots,
  check((state='pending')=(reviewed_at is null))
);
create unique index infra_one_pending_count on infra.stock_counts(context_id,item_id,depot_id) where state='pending';
create index infra_stock_coverage on infra.stock_counts(context_id,depot_id,item_id,cutoff desc) where state='approved';
create table infra.requisitions (
  context_id uuid not null, id uuid default gen_random_uuid(), item_id uuid not null, quantity numeric(14,3) not null,
  phase text not null check(phase in ('plan','request')), needed_on date,
  work_id uuid, request_id uuid, reason text not null, version integer not null default 1,
  author uuid not null default auth.uid(), created_at timestamptz not null default clock_timestamp(),
  requested_at timestamptz, requested_by uuid,
  primary key(context_id,id), unique(context_id,item_id,id),
  foreign key(context_id,item_id) references infra.items,
  foreign key(context_id,work_id) references infra.works, foreign key(context_id,request_id) references infra.requests,
  check(quantity>0 and quantity<'Infinity'), check(num_nonnulls(work_id,request_id)<=1)
);
create index infra_materials_need on infra.requisitions(context_id,work_id,needed_on);
create table infra.orders (
  context_id uuid not null, id uuid default gen_random_uuid(), supplier_id uuid not null, document text not null,
  due date not null, quote_id uuid, work_id uuid, request_id uuid,
  author uuid not null default auth.uid(), created_at timestamptz not null default clock_timestamp(),
  primary key(context_id,id), unique(context_id,supplier_id,document), unique(context_id,quote_id),
  foreign key(context_id,supplier_id) references infra.suppliers,
  foreign key(context_id,quote_id) references infra.quote_choices(context_id,quote_id),
  foreign key(context_id,work_id) references infra.works, foreign key(context_id,request_id) references infra.requests,
  check(num_nonnulls(work_id,request_id)<=1)
);
create index infra_order_due on infra.orders(context_id,due);
create index infra_order_work on infra.orders(context_id,work_id);
create table infra.order_items (
  context_id uuid not null, id uuid default gen_random_uuid(), order_id uuid not null, item_id uuid not null,
  quantity numeric(14,3) not null, unit_price numeric(15,4) not null,
  discount numeric(15,2) not null, freight numeric(15,2) not null,
  amount numeric(15,2) generated always as (round(quantity*unit_price-discount+freight,2)) stored,
  commitment_id uuid, requisition_id uuid, quote_item_id uuid,
  primary key(context_id,id), unique(context_id,item_id,id), unique(context_id,commitment_id), unique(context_id,quote_item_id),
  foreign key(context_id,order_id) references infra.orders,
  foreign key(context_id,item_id) references infra.items,
  foreign key(context_id,commitment_id) references infra.commitments,
  foreign key(context_id,item_id,requisition_id) references infra.requisitions(context_id,item_id,id),
  foreign key(context_id,quote_item_id) references infra.quote_items,
  check(quantity>0 and quantity<'Infinity'), check(unit_price>=0 and unit_price<'Infinity'),
  check(discount>=0 and discount<=quantity*unit_price), check(freight>=0 and freight<'Infinity')
);
create index infra_order_lines on infra.order_items(context_id,order_id);
create index infra_order_requisition on infra.order_items(context_id,requisition_id);
-- A receipt identifies exactly one accepted line in a delivery document.
create table infra.receipts (
  context_id uuid not null, id uuid default gen_random_uuid(), order_item_id uuid not null,
  item_id uuid not null, depot_id uuid not null, quantity numeric(14,3) not null,
  document text not null, lot_code text, cost_id uuid, fingerprint bytea not null,
  author uuid not null default auth.uid(), at timestamptz not null default clock_timestamp(),
  primary key(context_id,id), unique(context_id,order_item_id,document), unique(context_id,cost_id),
  foreign key(context_id,item_id,order_item_id) references infra.order_items(context_id,item_id,id),
  foreign key(context_id,depot_id) references infra.depots,
  foreign key(context_id,cost_id) references infra.cost_entries, check(quantity>0 and quantity<'Infinity')
);
create table infra.purchase_returns (
  context_id uuid not null, id uuid default gen_random_uuid(), receipt_id uuid not null, document text not null,
  quantity numeric(14,3) not null, cost_id uuid, reason text not null,
  author uuid not null default auth.uid(), at timestamptz not null default clock_timestamp(),
  primary key(context_id,id), unique(context_id,receipt_id,document), unique(context_id,cost_id),
  foreign key(context_id,receipt_id) references infra.receipts,
  foreign key(context_id,cost_id) references infra.cost_entries, check(quantity>0 and quantity<'Infinity')
);
create table infra.stock_lots (
  context_id uuid not null, id uuid default gen_random_uuid(), item_id uuid not null,
  origin text not null check(origin in ('asset','count','receipt','carry')), receipt_id uuid, count_id uuid,
  initial_quantity numeric(14,3) not null check(initial_quantity>0 and initial_quantity<'Infinity'),
  -- Legacy or carried value is a managerial basis, never a disbursement.
  value numeric(15,2) check(value>=0 and value<'Infinity'),
  created_at timestamptz not null default clock_timestamp(), author uuid not null default auth.uid(),
  primary key(context_id,id), unique(context_id,item_id,id), unique(context_id,receipt_id), unique(context_id,count_id),
  foreign key(context_id,item_id) references infra.items, foreign key(context_id,receipt_id) references infra.receipts,
  foreign key(context_id,count_id) references infra.stock_counts
);
create table infra.loans (
  context_id uuid not null references infra.contexts, id uuid default gen_random_uuid(),
  code text not null, borrower text not null, recipient text not null, contact text not null,
  purpose text not null, due_at timestamptz not null, work_id uuid, request_id uuid, location_id uuid,
  state text not null default 'draft' check(state in ('draft','issued','closed','cancelled')),
  template_id uuid, file_id uuid, issued_by uuid, issued_at timestamptz, closed_at timestamptz,
  version integer not null default 1, author uuid not null default auth.uid(), created_at timestamptz not null default clock_timestamp(),
  primary key(context_id,id), unique(context_id,code), unique(context_id,file_id),
  foreign key(context_id,work_id) references infra.works, foreign key(context_id,request_id) references infra.requests,
  foreign key(context_id,location_id) references infra.locations,
  foreign key(context_id,template_id) references infra.templates, foreign key(context_id,file_id) references infra.files,
  check(num_nonnulls(work_id,request_id)<=1),
  check((state in ('issued','closed'))=(template_id is not null and file_id is not null and issued_at is not null))
);
create index infra_loan_due on infra.loans(context_id,state,due_at);
create table infra.loan_items (
  context_id uuid not null, id uuid default gen_random_uuid(), loan_id uuid not null,
  item_id uuid not null, asset_id uuid, depot_id uuid not null, quantity numeric(14,3) not null,
  notes text, primary key(context_id,id),
  foreign key(context_id,loan_id) references infra.loans, foreign key(context_id,item_id) references infra.items,
  foreign key(context_id,item_id,asset_id) references infra.assets(context_id,item_id,id),
  foreign key(context_id,depot_id) references infra.depots,
  check(quantity>0 and quantity<'Infinity'), check(asset_id is null or quantity=1)
);
create index infra_loan_lines on infra.loan_items(context_id,loan_id);
create table infra.loan_notes (
  context_id uuid not null, id uuid default gen_random_uuid(), loan_id uuid not null, reason text not null,
  author uuid not null default auth.uid(), at timestamptz not null default clock_timestamp(),
  primary key(context_id,id), foreign key(context_id,loan_id) references infra.loans
);
create index infra_loan_notes on infra.loan_notes(context_id,loan_id,at);
create table infra.reservations (
  context_id uuid not null, id uuid default gen_random_uuid(), item_id uuid not null, depot_id uuid not null,
  asset_id uuid, quantity numeric(14,3) not null, starts_at timestamptz not null, ends_at timestamptz,
  purpose text not null check(purpose in ('work','loan','meter')),
  work_id uuid, request_id uuid, loan_item_id uuid, assignment_id uuid, reason text not null,
  author uuid not null default auth.uid(), at timestamptz not null default clock_timestamp(),
  released_at timestamptz, released_by uuid, release_reason text,
  primary key(context_id,id), unique(context_id,loan_item_id), unique(context_id,assignment_id),
  foreign key(context_id,item_id) references infra.items, foreign key(context_id,depot_id) references infra.depots,
  foreign key(context_id,item_id,asset_id) references infra.assets(context_id,item_id,id),
  foreign key(context_id,work_id) references infra.works, foreign key(context_id,request_id) references infra.requests,
  foreign key(context_id,loan_item_id) references infra.loan_items,
  check((purpose='loan')=(loan_item_id is not null)), check((purpose='meter')=(assignment_id is not null)),
  check(quantity>0 and quantity<'Infinity'), check(starts_at<ends_at), check(num_nonnulls(work_id,request_id)<=1),
  check(asset_id is null or (quantity=1 and ends_at is not null))
);
create index infra_reserved_quantity on infra.reservations(context_id,item_id,depot_id) where released_at is null;
create index infra_reserved_asset on infra.reservations(context_id,asset_id,starts_at,ends_at) where released_at is null;
-- Ledger. Every effect is captured by one header and immutable, lot-specific
-- legs. Positions are its transactional projection, never client-written.
create table infra.stock_movements (
  context_id uuid not null, id uuid default gen_random_uuid(), item_id uuid not null,
  asset_id uuid, kind text not null, quantity numeric(14,3) not null,
  depot_id uuid, destination_id uuid, location_id uuid,
  work_id uuid, request_id uuid, loan_item_id uuid, assignment_id uuid,
  receipt_id uuid, purchase_return_id uuid, count_id uuid, reservation_id uuid, pickup_id uuid, source_id uuid, reversed_id uuid,
  prior text, condition text, reason text not null, document text, custodian text,
  operation_key uuid not null default current_setting('infra.operation_key',true)::uuid,
  author uuid not null default auth.uid(), at timestamptz not null default clock_timestamp(),
  primary key(context_id,id), unique(context_id,reversed_id), unique(context_id,reservation_id),
  foreign key(context_id,item_id) references infra.items,
  foreign key(context_id,item_id,asset_id) references infra.assets(context_id,item_id,id),
  foreign key(context_id,depot_id) references infra.depots, foreign key(context_id,destination_id) references infra.depots,
  foreign key(context_id,location_id) references infra.locations, foreign key(context_id,work_id) references infra.works,
  foreign key(context_id,request_id) references infra.requests, foreign key(context_id,loan_item_id) references infra.loan_items,
  foreign key(context_id,receipt_id) references infra.receipts, foreign key(context_id,purchase_return_id) references infra.purchase_returns,
  foreign key(context_id,count_id) references infra.stock_counts, foreign key(context_id,reservation_id) references infra.reservations,
  foreign key(context_id,pickup_id) references infra.reservations,
  check(pickup_id is null or (kind='transfer' and asset_id is not null)),
  foreign key(context_id,source_id) references infra.stock_movements, foreign key(context_id,reversed_id) references infra.stock_movements,
  check(quantity>0 and quantity<'Infinity'), check(num_nonnulls(work_id,request_id)<=1),
  check(kind in ('asset','count','receipt','return','transfer','consume','field','condition','write_off','collect',
    'loan','return_loan','install','remove','reverse','carry_out','carry_in'))
);
create index infra_stock_item on infra.stock_movements(context_id,item_id,at desc);
create index infra_stock_asset on infra.stock_movements(context_id,asset_id,at desc);
create index infra_stock_site on infra.stock_movements(context_id,location_id,at desc);
create index infra_stock_work on infra.stock_movements(context_id,work_id,at desc);
create index infra_stock_request on infra.stock_movements(context_id,request_id,at desc);
create index infra_stock_custody on infra.stock_movements(context_id,source_id);
create index infra_stock_time on infra.stock_movements(context_id,at desc,id);
create unique index infra_loan_delivery on infra.stock_movements(context_id,loan_item_id) where kind='loan';
create unique index infra_meter_flow on infra.stock_movements(context_id,assignment_id,kind) where assignment_id is not null;
create table infra.stock_positions (
  context_id uuid not null, id uuid default gen_random_uuid(), item_id uuid not null,
  lot_id uuid not null, asset_id uuid, custody text not null, condition text not null, depot_id uuid, held_by uuid,
  quantity numeric(14,3) not null default 0,
  primary key(context_id,id),
  unique nulls not distinct(context_id,lot_id,asset_id,custody,condition,depot_id,held_by),
  foreign key(context_id,item_id,lot_id) references infra.stock_lots(context_id,item_id,id),
  foreign key(context_id,item_id,asset_id) references infra.assets(context_id,item_id,id),
  foreign key(context_id,depot_id) references infra.depots, foreign key(context_id,held_by) references infra.stock_movements,
  check(quantity>=0 and quantity<'Infinity'), check(asset_id is null or quantity<=1),
  check(custody in ('depot','field','loan','installed','lost','consumed','written_off')),
  check(condition in ('fit','inspection','damaged','lost','consumed','written_off')),
  check((custody='depot')=(depot_id is not null)),
  check((custody in ('field','loan','installed'))=(held_by is not null)),
  check((custody in ('lost','consumed','written_off') and condition=custody) or
    (custody='depot' and condition in ('fit','inspection','damaged')) or
    (custody in ('field','loan','installed') and condition='fit'))
);
create unique index infra_single_asset_position on infra.stock_positions(context_id,asset_id) where quantity>0 and asset_id is not null;
create index infra_stock_balance on infra.stock_positions(context_id,item_id,depot_id,condition) where quantity>0;
create index infra_stock_held on infra.stock_positions(context_id,held_by) where quantity>0;
create table infra.movement_parts (
  context_id uuid not null, movement_id uuid not null, lot_id uuid not null,
  from_position uuid, to_position uuid, quantity numeric(14,3) not null check(quantity>0 and quantity<'Infinity'),
  basis numeric(15,2), allocation_id uuid,
  -- Each carry-in leg inherits exactly one source lot. Do not combine a
  -- known purchase basis with an unvalued count or a different unit cost.
  carried_context uuid, carried_movement uuid, carried_lot uuid,
  primary key(context_id,movement_id,lot_id),
  foreign key(carried_context,carried_movement,carried_lot) references infra.movement_parts match full,
  check(carried_context<>context_id),
  foreign key(context_id,movement_id) references infra.stock_movements,
  foreign key(context_id,lot_id) references infra.stock_lots, foreign key(context_id,allocation_id) references infra.cost_allocations,
  foreign key(context_id,from_position) references infra.stock_positions,
  foreign key(context_id,to_position) references infra.stock_positions,
  check(num_nonnulls(from_position,to_position)>0), check(from_position<>to_position)
);
create unique index infra_carry_origin on infra.movement_parts(carried_context,carried_movement,carried_lot)
  where carried_context is not null;
create index infra_stock_from on infra.movement_parts(context_id,from_position);
create index infra_stock_to on infra.movement_parts(context_id,to_position);
create index infra_stock_lot_basis on infra.movement_parts(context_id,lot_id) where basis is not null;
create table infra.loan_returns (
  context_id uuid not null, id uuid default gen_random_uuid(), loan_item_id uuid not null, movement_id uuid not null,
  quantity numeric(14,3) not null check(quantity>0 and quantity<'Infinity'), condition text not null, depot_id uuid,
  notes text, author uuid not null default auth.uid(), at timestamptz not null default clock_timestamp(),
  primary key(context_id,id), unique(context_id,movement_id),
  foreign key(context_id,loan_item_id) references infra.loan_items,
  foreign key(context_id,movement_id) references infra.stock_movements,
  foreign key(context_id,depot_id) references infra.depots
);
create index infra_loan_returns on infra.loan_returns(context_id,loan_item_id);
create table infra.edition_carries (
  context_id uuid not null, movement_id uuid not null, destination uuid not null, destination_movement_id uuid not null,
  primary key(context_id,movement_id), unique(destination,destination_movement_id),
  foreign key(context_id,movement_id) references infra.stock_movements,
  foreign key(destination,destination_movement_id) references infra.stock_movements,
  check(context_id<>destination)
);
alter table infra.files
  add column item_id uuid, add column asset_id uuid, add column loan_id uuid,
  add column movement_id uuid, add column order_id uuid, add column receipt_id uuid,
  add foreign key(context_id,item_id) references infra.items,
  add foreign key(context_id,asset_id) references infra.assets,
  add foreign key(context_id,loan_id) references infra.loans,
  add foreign key(context_id,movement_id) references infra.stock_movements,
  add foreign key(context_id,order_id) references infra.orders,
  add foreign key(context_id,receipt_id) references infra.receipts;
create index infra_files_item on infra.files(context_id,item_id,created_at desc) where item_id is not null;
create index infra_files_asset on infra.files(context_id,asset_id,created_at desc) where asset_id is not null;
create index infra_files_loan on infra.files(context_id,loan_id,created_at desc) where loan_id is not null;

-- One lock per variant keeps balances, reservations and lot allocations
-- consistent. Commands touching several variants acquire them in UUID order.
create function infra.lock_item(c uuid, i uuid) returns infra.item_catalog
language plpgsql set search_path='' as $$
declare k infra.item_catalog;
begin
  select cat.* into k from infra.items it join infra.item_catalog cat
    on cat.context_id=it.context_id and cat.id=it.catalog_id
    where it.context_id=c and it.id=i and it.active for update of it;
  perform infra.require(found,'Confira a variante nesta edição.');
  return k;
end $$;
create function infra.stock_quantity(n numeric, digits integer, zero_allowed boolean default false) returns numeric
language plpgsql immutable set search_path='' as $$
begin
  perform infra.require((n>0 or (zero_allowed and n=0)) and n<100000000000 and n=round(n,digits),
    'Confira a quantidade e a precisão da unidade.');
  return n;
end $$;
create function infra.active_address(c uuid, depot uuid) returns void
language plpgsql set search_path='' as $$
begin
  perform 1 from infra.depots where context_id=c and id=depot and active for share;
  perform infra.require(found,'Endereço inativo ou indisponível nesta edição.');
end $$;
create function infra.stock_check_link(c uuid,w uuid,t uuid,loc uuid) returns void
language plpgsql set search_path='' as $$
begin
  perform infra.require(num_nonnulls(w,t)<=1,'Vincule a operação à obra ou à demanda.');
  if w is not null then
    perform 1 from infra.works where context_id=c and id=w and state not in ('done','cancelled') for share;
    perform infra.require(found,'Escolha uma obra aberta desta edição.');
  end if;
  if t is not null then
    perform 1 from infra.requests where context_id=c and id=t and state not in ('done','cancelled','refused','merged') for share;
    perform infra.require(found,'Escolha uma demanda aberta desta edição.');
  end if;
  if loc is not null then
    perform infra.require(exists(select from infra.locations where context_id=c and id=loc),'Confira a localização nesta edição.');
  end if;
end $$;
create function infra.free_assets(c uuid,starts timestamptz,ends timestamptz) returns table(id uuid)
language sql stable set search_path='' as $$
  select a.id from infra.assets a join infra.depots d on d.context_id=c and d.id=a.depot_id and d.active
  where a.context_id=c and a.current_edition and a.condition='fit' and a.custody='depot'
    and not exists(select from infra.reservations r where r.context_id=c and r.asset_id=a.id and r.released_at is null
      and r.starts_at<coalesce(ends,'infinity'::timestamptz) and coalesce(r.ends_at,'infinity'::timestamptz)>starts)
$$;
create function infra.bulk_free(c uuid,i uuid,depot uuid) returns numeric
language sql stable set search_path='' as $$
  select coalesce((select sum(p.quantity) from infra.stock_positions p where p.context_id=c and p.item_id=i
    and p.depot_id=depot and p.condition='fit' and p.quantity>0),0)
  - coalesce((select sum(h.quantity) from infra.reservations h where h.context_id=c and h.item_id=i
    and h.depot_id=depot and h.released_at is null and (h.ends_at is null or h.ends_at>now())),0)
$$;
create function infra.hold_stock(c uuid,i uuid,depot uuid,n numeric,asset uuid,
  starts timestamptz,ends timestamptz,why text,w uuid default null,t uuid default null,
  loan_line uuid default null,assignment uuid default null)
returns uuid language plpgsql set search_path='' as $$
declare k infra.item_catalog; hold_id uuid;
begin
  k:=infra.lock_item(c,i);
  perform infra.stock_quantity(n,k.digits);
  perform infra.active_address(c,depot);
  perform infra.require(isfinite(starts) and (ends is null or (isfinite(ends) and ends>starts and ends>now())),
    'Revise a janela da reserva.');
  perform infra.require(k.serialized=(asset is not null),'Confira o patrimônio da variante.');
  if k.serialized then
    perform infra.require(n=1 and ends is not null and exists(
      select from infra.assets a join infra.free_assets(c,starts,ends) f on f.id=a.id
      where a.context_id=c and a.id=asset and a.item_id=i and a.depot_id=depot),
      'Patrimônio indisponível no período ou endereço informado.');
  else
    perform infra.require(n<=infra.bulk_free(c,i,depot),'Saldo livre insuficiente para reservar.');
  end if;
  insert into infra.reservations(context_id,item_id,depot_id,asset_id,quantity,starts_at,ends_at,purpose,
    work_id,request_id,loan_item_id,assignment_id,reason)
    values(c,i,depot,asset,n,starts,ends,case when assignment is not null then 'meter'
      when loan_line is not null then 'loan' else 'work' end,w,t,loan_line,assignment,why)
    returning id into hold_id;
  return hold_id;
end $$;
create function infra.register_asset(c uuid,i uuid,depot uuid,details jsonb,value_at_entry numeric,cond text)
returns uuid language plpgsql set search_path='' as $$
declare k infra.item_catalog; identifier uuid; tag text:=upper(infra.required(details,'code',80));
  serial_num text:=upper(nullif(trim(details->>'serial'),''));
begin
  k:=infra.lock_item(c,i);
  perform infra.require(k.serialized and cond in ('fit','inspection','damaged'),'Confira o cadastro individual e a condição.');
  perform infra.active_address(c,depot);
  insert into infra.asset_registry(project_id,code,serial)
    select project_id,tag,serial_num from infra.contexts where id=c returning id into identifier;
  insert into infra.assets(context_id,id,item_id,code,serial,meter_type,capacity,capacity_unit,condition,custody,depot_id,value)
    values(c,identifier,i,tag,serial_num,nullif(trim(details->>'meter_type'),''),(details->>'capacity')::numeric,
      nullif(trim(details->>'capacity_unit'),''),cond,'depot',depot,value_at_entry);
  return identifier;
end $$;
create function infra.stock_credit(c uuid,i uuid,lot uuid,asset uuid,target text,cond text,
  depot uuid,holder uuid,n numeric) returns uuid
language plpgsql set search_path='' as $$
declare pos uuid;
begin
  insert into infra.stock_positions as p(context_id,item_id,lot_id,asset_id,custody,condition,depot_id,held_by,quantity)
    values(c,i,lot,asset,target,cond,depot,holder,n)
    on conflict(context_id,lot_id,asset_id,custody,condition,depot_id,held_by) do update set quantity=p.quantity+excluded.quantity
    returning id into pos;
  return pos;
end $$;

-- Calculate each fractional cost against the remaining quantity and value,
-- so a last cut consumes the final cent. Reversals restore the original
-- signed legs. Supplier credits already reduce both unit balance and basis.
create function infra.stock_basis(c uuid,lot uuid,n numeric) returns numeric
language sql stable set search_path='' as $$
  select round((l.value-applied.amount-returned.amount)*n/nullif(l.initial_quantity-applied.qty-returned.qty,0),2)
  from infra.stock_lots l
  cross join lateral (
    select coalesce(sum(p.basis),0) amount,
      coalesce(sum(case when m.kind='reverse' then -p.quantity else p.quantity end),0) qty
    from infra.movement_parts p join infra.stock_movements m on m.context_id=c and m.id=p.movement_id
    where p.context_id=c and p.lot_id=l.id and p.basis is not null
  ) applied
  cross join lateral (
    select -coalesce(sum(cost.amount),0) amount,coalesce(sum(r.quantity),0) qty
    from infra.purchase_returns r left join infra.cost_entries cost on cost.context_id=c and cost.id=r.cost_id
    where r.context_id=c and r.receipt_id=l.receipt_id
  ) returned
  where l.context_id=c and l.id=lot
$$;

-- One physical movement can span several purchase lots. Consume the oldest
-- first. Applying material recognizes no new spend; an amount already
-- recognized on receipt can only be allocated up to its remaining basis.
create function infra.post_stock(c uuid,m infra.stock_movements,lot uuid default null,
  previous_context uuid default null,previous_movement uuid default null)
returns uuid language plpgsql set search_path='' as $$
declare
  k infra.item_catalog; a infra.assets; hold infra.reservations; src infra.stock_positions;
  carried infra.movement_parts;
  target text; holder uuid; loc uuid; to_pos uuid; amount_left numeric:=m.quantity; n numeric;
  cost infra.cost_entries; split_id uuid; split_value numeric; capacity_left numeric; legacy_value numeric;
  owning_work uuid; new_stock boolean:=m.kind in ('asset','count','receipt','carry_in') and m.destination_id is not null;
begin
  k:=infra.lock_item(c,m.item_id);
  perform infra.stock_quantity(m.quantity,k.digits);
  perform infra.require(k.serialized=(m.asset_id is not null) and (not k.serialized or m.quantity=1),
    'Informe uma única unidade com o patrimônio correto.');
  if m.depot_id is not null then perform infra.active_address(c,m.depot_id); end if;
  if m.destination_id is not null then perform infra.active_address(c,m.destination_id); end if;
  if m.reservation_id is not null then
    select * into hold from infra.reservations h where h.context_id=c and h.id=m.reservation_id
      and h.item_id=m.item_id and h.depot_id=m.depot_id and h.quantity=m.quantity
      and h.asset_id is not distinct from m.asset_id and h.loan_item_id is not distinct from m.loan_item_id
      and h.assignment_id is not distinct from m.assignment_id and h.released_at is null
      and (h.work_id is null or h.work_id=m.work_id) and (h.request_id is null or h.request_id=m.request_id)
      and h.starts_at<=now() and (h.ends_at is null or h.ends_at>now()) for update;
    perform infra.require(found,'Reserva ausente, vencida ou incompatível com a retirada.');
    update infra.reservations set released_at=clock_timestamp(),released_by=auth.uid(),release_reason='Retirada confirmada'
      where context_id=c and id=hold.id;
  end if;
  if k.serialized then
    select * into a from infra.assets where context_id=c and id=m.asset_id and item_id=m.item_id and current_edition for update;
    perform infra.require(found,'Patrimônio indisponível na edição.');
    if not new_stock and m.depot_id is not null then
      -- A return may arrive somewhere other than the next pickup address.
      -- Keep the reservation intact. Only an inspection restoring fitness
      -- or a transfer to that next pickup may prepare the reserved unit.
      perform infra.require(a.depot_id=m.depot_id and a.condition=m.prior and a.custody='depot'
        and (not exists(select from infra.reservations h where h.context_id=c and h.asset_id=a.id
          and h.released_at is null and h.ends_at>now()
          and (hold.ends_at is null or h.starts_at<hold.ends_at))
          or (m.kind='condition' and m.condition='fit')
          or (m.kind='transfer' and m.destination_id=(
            select h.depot_id from infra.reservations h where h.context_id=c and h.asset_id=a.id
              and h.released_at is null and h.ends_at>now() order by h.starts_at,h.id limit 1))),
        'Patrimônio indisponível, reservado ou em outro endereço.');
    end if;
  elsif m.depot_id is not null and m.prior='fit' then
    perform infra.require(m.quantity<=infra.bulk_free(c,m.item_id,m.depot_id),'Saldo livre insuficiente neste endereço.');
  end if;
  target:=case when m.kind in ('return','carry_out') or (m.kind='count' and not new_stock) then null
    when m.kind='install' then 'installed' when m.kind in ('field','loan') then m.kind
    when m.condition in ('lost','consumed','written_off') then m.condition else 'depot' end;
  perform infra.require(not k.serialized or target is distinct from 'consumed','Patrimônio individual exige recolhimento ou baixa.');
  if m.kind in ('field','loan','install') then
    -- A justified reopening of a temporary work starts a fresh collection
    -- cycle when material is issued again. The closed event remains intact.
    if m.work_id is not null then
      update infra.works set collection='pending',version=version+1,updated_at=clock_timestamp()
        where context_id=c and id=m.work_id and mode='temporary' and collection='done';
    end if;
    loc:=coalesce(m.location_id,
      (select location_id from infra.works where context_id=c and id=m.work_id),
      (select location_id from infra.requests where context_id=c and id=m.request_id));
    m.location_id:=loc;
  end if;
  insert into infra.stock_movements(context_id,item_id,asset_id,kind,quantity,depot_id,destination_id,
    location_id,work_id,request_id,loan_item_id,assignment_id,receipt_id,purchase_return_id,
    count_id,reservation_id,pickup_id,source_id,prior,condition,reason,document,custodian)
    values(c,m.item_id,m.asset_id,m.kind,m.quantity,m.depot_id,m.destination_id,
      m.location_id,m.work_id,m.request_id,m.loan_item_id,m.assignment_id,m.receipt_id,m.purchase_return_id,
      m.count_id,m.reservation_id,m.pickup_id,m.source_id,m.prior,m.condition,m.reason,m.document,m.custodian)
    returning * into m;
  if target in ('field','loan','installed') then holder:=m.id; end if;
  if m.kind='carry_in' then
    for carried in
      select p.* from infra.movement_parts p
        join infra.stock_movements old on old.context_id=p.context_id and old.id=p.movement_id
        join infra.stock_lots origin on origin.context_id=p.context_id and origin.id=p.lot_id
      where p.context_id=previous_context and p.movement_id=previous_movement and old.kind='carry_out'
      order by origin.created_at,origin.id
    loop
      insert into infra.stock_lots(context_id,item_id,origin,initial_quantity,value)
        values(c,m.item_id,'carry',carried.quantity,carried.basis) returning id into lot;
      to_pos:=infra.stock_credit(c,m.item_id,lot,m.asset_id,target,m.condition,m.destination_id,holder,carried.quantity);
      insert into infra.movement_parts(context_id,movement_id,lot_id,to_position,quantity,
        carried_context,carried_movement,carried_lot)
        values(c,m.id,lot,to_pos,carried.quantity,carried.context_id,carried.movement_id,carried.lot_id);
      amount_left:=amount_left-carried.quantity;
    end loop;
    perform infra.require(amount_left=0,'A quantidade transferida difere dos lotes da edição anterior.');
  elsif new_stock then
    to_pos:=infra.stock_credit(c,m.item_id,lot,m.asset_id,target,m.condition,m.destination_id,holder,m.quantity);
    insert into infra.movement_parts(context_id,movement_id,lot_id,to_position,quantity)
      values(c,m.id,lot,to_pos,m.quantity);
  else
    for src in select p.* from infra.stock_positions p join infra.stock_lots l on l.context_id=c and l.id=p.lot_id
      where p.context_id=c and p.item_id=m.item_id and p.quantity>0
        and (lot is null or p.lot_id=lot) and p.asset_id is not distinct from m.asset_id
        and p.depot_id is not distinct from m.depot_id and p.condition=m.prior
        and p.held_by is not distinct from m.source_id and p.custody=case
          when m.source_id is not null then case m.kind when 'return_loan' then 'loan' when 'collect' then 'field' when 'remove' then 'installed' end
          when m.prior='lost' then 'lost' else 'depot' end
      order by l.created_at,l.id for update of p
    loop
      n:=least(amount_left,src.quantity);
      update infra.stock_positions set quantity=quantity-n where context_id=c and id=src.id;
      if target is not null then
        to_pos:=infra.stock_credit(c,m.item_id,src.lot_id,m.asset_id,target,m.condition,m.destination_id,holder,n);
      end if;
      legacy_value:=null; split_id:=null;
      if target='consumed' or m.kind in ('carry_out','count','write_off') then
        legacy_value:=case when k.serialized then a.value else infra.stock_basis(c,src.lot_id,n) end;
      end if;
      if target='consumed' and legacy_value>0 then
        owning_work:=coalesce(m.work_id,(select work_id from infra.work_requests where context_id=c and request_id=m.request_id));
        if owning_work is not null then
          select e.* into cost from infra.stock_lots l join infra.receipts r on r.context_id=c and r.id=l.receipt_id
            join infra.cost_entries e on e.context_id=c and e.id=r.cost_id
            where l.context_id=c and l.id=src.lot_id for update of e;
          if found and cost.work_id is distinct from owning_work then
            select cost.amount+coalesce((select sum(amount) from infra.cost_entries where context_id=c and reversed_id=cost.id),0)
              -coalesce((select sum(amount) from infra.cost_allocations where context_id=c and cost_id=cost.id),0)
              into capacity_left;
            split_value:=least(legacy_value,capacity_left);
            if split_value>0 then
              insert into infra.cost_allocations(context_id,cost_id,destination,work_id,amount,reason)
                values(c,cost.id,c,owning_work,split_value,'Aplicação de material · '||m.id) returning id into split_id;
            end if;
          end if;
        end if;
      end if;
      insert into infra.movement_parts(context_id,movement_id,lot_id,from_position,to_position,quantity,basis,allocation_id)
        values(c,m.id,src.lot_id,src.id,to_pos,n,legacy_value,split_id);
      amount_left:=amount_left-n;
      exit when amount_left=0;
    end loop;
    perform infra.require(amount_left=0,'Quantidade superior à posse ou ao saldo deste lote.');
  end if;
  if k.serialized then
    update infra.assets set custody=coalesce(target,case when m.kind='carry_out' then 'previous' else 'returned' end),
      depot_id=m.destination_id,condition=coalesce(m.condition,condition),location_id=loc,version=version+1,updated_at=clock_timestamp(),
      current_edition=(target is not null)
      where context_id=c and id=m.asset_id;
  end if;
  return m.id;
end $$;

-- Called only by the technical assignment transaction. A meter is the same
-- asset in the warehouse, the installation record and the annual inventory.
create function infra.meter_stock(c uuid,asset uuid,assignment uuid,operation text,
  starts timestamptz,ends timestamptz,place uuid,depot uuid default null,condition_after text default 'fit')
returns uuid language plpgsql set search_path='' as $$
declare i uuid; a infra.assets; m infra.stock_movements; h infra.reservations;
begin
  perform infra.authorize(c,'technical');
  select item_id into i from infra.assets where context_id=c and id=asset and meter_type is not null and current_edition;
  perform infra.require(i is not null and assignment is not null,'Confira o patrimônio do medidor.');
  perform infra.lock_item(c,i);
  select * into strict a from infra.assets where context_id=c and id=asset and current_edition for update;
  perform infra.require(exists(select from infra.locations where context_id=c and id=place),'Confira o local da instalação.');
  select * into h from infra.reservations where context_id=c and assignment_id=assignment and released_at is null for update;
  if operation='cancel' then
    perform infra.require(h.asset_id=asset and h.purpose='meter','Reserva de medidor não encontrada.');
    update infra.reservations set released_at=clock_timestamp(),released_by=auth.uid(),release_reason='Plano cancelado'
      where context_id=c and id=h.id;
    return h.id;
  end if;
  m.item_id:=i; m.asset_id:=asset; m.quantity:=1; m.assignment_id:=assignment; m.prior:='fit'; m.location_id:=place;
  if operation in ('reserve','install') then
    if h.id is null then
      h.id:=infra.hold_stock(c,i,a.depot_id,1,asset,starts,ends,'Reserva para entrada de energia',null,null,null,assignment);
    else
      perform infra.require(h.asset_id=asset and h.purpose='meter' and h.starts_at=starts and h.ends_at=ends,
        'A janela ou o patrimônio da reserva mudou. Confira a atribuição.');
    end if;
    if operation='reserve' then return h.id; end if;
    m.kind:='install'; m.condition:='fit'; m.depot_id:=a.depot_id;
    m.reservation_id:=h.id; m.reason:='Instalação em entrada de energia';
  elsif operation='remove' then
    select id into m.source_id from infra.stock_movements
      where context_id=c and assignment_id=assignment and asset_id=asset and location_id=place and kind='install';
    perform infra.require(m.source_id is not null and a.custody='installed' and a.location_id=place,
      'A instalação já foi removida ou pertence a outra entrada.');
    perform infra.require(condition_after in ('fit','inspection','damaged','lost'),'Informe a condição na retirada.');
    m.kind:='remove'; m.condition:=condition_after; m.reason:='Retirada de medidor';
    if condition_after<>'lost' then perform infra.active_address(c,depot); m.destination_id:=depot; end if;
  else raise exception 'Ação de medição inválida.';
  end if;
  return infra.post_stock(c,m);
end $$;

create function infra.configure_stock(c uuid,a text,d jsonb) returns jsonb
language plpgsql set search_path='' as $$
declare
  i uuid:=(d->>'id')::uuid; addr uuid:=(d->>'depot_id')::uuid; sku uuid:=(d->>'item_id')::uuid;
  pid uuid:=(d->>'parent_id')::uuid; owner_id_value uuid:=(d->>'owner_id')::uuid;
  cat uuid:=(d->>'catalog_id')::uuid; w uuid:=(d->>'work_id')::uuid; t uuid:=(d->>'request_id')::uuid;
  addr_row infra.depots; k infra.item_catalog; m infra.stock_movements; req infra.requisitions;
  lot uuid; cond text:=coalesce(d->>'condition','fit'); amt numeric:=(d->>'value')::numeric;
  label text; spec text; phase_value text:=coalesce(d->>'phase','request'); v int; movement uuid;
begin
  if a='depot' then
    if i is null then
      perform infra.require(infra.person(c,owner_id_value),'Escolha o responsável institucional pelo endereço.');
      if pid is not null then perform infra.active_address(c,pid); end if;
      insert into infra.depots(context_id,code,label,kind,parent_id,owner_id,access_rule)
        values(c,upper(infra.required(d,'code',80)),infra.required(d,'label'),infra.required(d,'kind'),
          pid,owner_id_value,infra.required(d,'access_rule',500)) returning id,version into i,v;
    else
      select * into addr_row from infra.depots where context_id=c and id=i for update;
      perform infra.version(addr_row.version,d);
      perform infra.required(d,'reason',500);
      if (d->>'active')::boolean then
        if addr_row.parent_id is not null then perform infra.active_address(c,addr_row.parent_id); end if;
      else
        perform infra.require(not exists(select from infra.depots where context_id=c and parent_id=i and active)
          and not exists(select from infra.stock_positions where context_id=c and depot_id=i and quantity>0)
          and not exists(select from infra.reservations where context_id=c and depot_id=i and released_at is null
            and (ends_at is null or ends_at>now()))
          and not exists(select from infra.stock_counts where context_id=c and depot_id=i and state='pending'),
          'Transfira os saldos, revise as reservas e contagens e desative os endereços internos primeiro.');
      end if;
      update infra.depots set active=(d->>'active')::boolean,version=version+1,updated_at=clock_timestamp(),updated_by=auth.uid()
        where context_id=c and id=i returning version into v;
    end if;
  elsif a='item' then
    if cat is null then
      label:=infra.required(d,'label');
      insert into infra.item_catalog(context_id,label,category,kind,unit,digits,serialized)
        values(c,label,infra.required(d,'category',100),infra.required(d,'kind',30),infra.required(d,'unit',16),
          (d->>'digits')::int,coalesce((d->>'serialized')::boolean,false)) returning id into cat;
    end if;
    spec:=infra.required(d,'specification',500);
    insert into infra.items(context_id,catalog_id,code,specification) values(c,cat,upper(infra.required(d,'code',80)),spec) returning id into i;
  elsif a='asset' then
    perform infra.authorize(c,'adjust');
    perform infra.require((d->>'confirmed')::boolean,'Confirme a entrada inicial do patrimônio.');
    if amt is not null then perform infra.authorize(c,'cost'); end if;
    i:=infra.register_asset(c,sku,addr,d,amt,cond);
    insert into infra.stock_lots(context_id,item_id,origin,initial_quantity,value)
      values(c,sku,'asset',1,amt) returning id into lot;
    m.item_id:=sku; m.asset_id:=i; m.kind:='asset'; m.quantity:=1;
    m.destination_id:=addr; m.condition:=cond; m.reason:=infra.required(d,'reason',500);
    movement:=infra.post_stock(c,m,lot);
    select version into v from infra.assets where context_id=c and id=i;
  elsif a='requisition' then
    if i is null then
      k:=infra.lock_item(c,sku);
      perform infra.stock_check_link(c,w,t,null);
      insert into infra.requisitions(context_id,item_id,quantity,needed_on,phase,work_id,request_id,reason,requested_at,requested_by)
        values(c,sku,infra.stock_quantity((d->>'quantity')::numeric,k.digits),(d->>'needed_on')::date,phase_value,
          w,t,infra.required(d,'reason',500),case when phase_value='request' then clock_timestamp() end,
          case when phase_value='request' then auth.uid() end) returning id,version into i,v;
    else
      select * into req from infra.requisitions where context_id=c and id=i for update;
      perform infra.version(req.version,d);
      perform infra.require(req.phase='plan' and phase_value='request','Esta previsão já foi requisitada.');
      perform infra.stock_check_link(c,req.work_id,req.request_id,null);
      update infra.requisitions set phase='request',requested_at=clock_timestamp(),requested_by=auth.uid(),
        reason=infra.required(d,'reason',500),version=version+1 where context_id=c and id=i returning version into v;
    end if;
  else raise exception 'Ação de cadastro indisponível.';
  end if;
  return jsonb_strip_nulls(jsonb_build_object('id',i,'version',v,'catalog_id',cat,'movement_id',movement));
end $$;

-- The cutoff cannot silently drift. An intervening movement requires a new
-- count. Old inventory may carry a managerial value but no purchase entry.
create function infra.count_stock(c uuid,a text,d jsonb) returns jsonb
language plpgsql set search_path='' as $$
declare
  i uuid:=(d->>'id')::uuid; sku uuid:=(d->>'item_id')::uuid; addr uuid:=(d->>'depot_id')::uuid;
  at_cutoff timestamptz:=coalesce((d->>'cutoff')::timestamptz,clock_timestamp()); newer boolean;
  k infra.item_catalog; counted_row infra.stock_counts; m infra.stock_movements; lot uuid; movement uuid;
  qty numeric; actual numeric; price numeric:=(d->>'value')::numeric;
  approved boolean:=coalesce((d->>'approve')::boolean,true);
begin
  if a='approve_count' then
    select * into counted_row from infra.stock_counts where context_id=c and id=i for update;
    perform infra.version(counted_row.version,d);
    perform infra.require(counted_row.state='pending' and (d->>'confirmed')::boolean,'Confira o ajuste antes de aprovar.');
    sku:=counted_row.item_id; addr:=counted_row.depot_id; at_cutoff:=counted_row.cutoff;
  end if;
  k:=infra.lock_item(c,sku);
  perform infra.active_address(c,addr);
  perform infra.require(isfinite(at_cutoff) and at_cutoff<=clock_timestamp(),'Informe um corte já ocorrido.');
  select exists(select from infra.stock_movements where context_id=c and item_id=sku and at>at_cutoff
    and (depot_id=addr or destination_id=addr)) into newer;
  perform infra.require(not newer or (a='approve_count' and not approved),
    'Houve movimentação após o corte. Devolva a contagem e conte novamente.');
  select coalesce(sum(quantity),0) into actual from infra.stock_positions
    where context_id=c and item_id=sku and depot_id=addr and condition='fit' and quantity>0;
  if a='count' then
    if price is not null then perform infra.authorize(c,'cost'); end if;
    qty:=infra.stock_quantity((d->>'counted')::numeric,k.digits,true);
    perform infra.require(not k.serialized or qty=actual,'Confira o patrimônio individual antes de aprovar o conjunto.');
    insert into infra.stock_counts(context_id,item_id,depot_id,cutoff,expected,counted,reason,value)
      values(c,sku,addr,at_cutoff,actual,qty,infra.required(d,'reason',500),price) returning * into counted_row;
  elsif a='approve_count' then
    if approved and counted_row.difference<>0 then
      perform infra.require(counted_row.expected=actual,'Saldo alterado durante a revisão. Solicite recontagem.');
      m.item_id:=sku; m.kind:='count'; m.count_id:=i; m.quantity:=abs(counted_row.difference);
      m.reason:=infra.required(d,'reason',500);
      if counted_row.difference>0 then
        insert into infra.stock_lots(context_id,item_id,origin,count_id,initial_quantity,value)
          values(c,sku,'count',i,m.quantity,round(counted_row.value*m.quantity,2)) returning id into lot;
        m.destination_id:=addr; m.condition:='fit';
      else m.depot_id:=addr; m.prior:='fit';
      end if;
      movement:=infra.post_stock(c,m,lot);
    end if;
    update infra.stock_counts set state=case when approved then 'approved' else 'rejected' end,
      version=version+1,reviewed_by=auth.uid(),reviewed_at=clock_timestamp(),review_reason=infra.required(d,'reason',500)
      where context_id=c and id=i returning * into counted_row;
  else raise exception 'Ação de contagem indisponível.';
  end if;
  return jsonb_strip_nulls(jsonb_build_object('id',counted_row.id,'version',counted_row.version,
    'state',counted_row.state,'difference',counted_row.difference,'movement_id',movement));
end $$;

create function infra.stock_command(c uuid,a text,d jsonb) returns jsonb
language plpgsql set search_path='' as $$
begin
  case
    when a in ('item','asset','depot','requisition') then return infra.configure_stock(c,a,d);
    when a in ('count','approve_count') then return infra.count_stock(c,a,d);
    when a in ('receive','return_purchase') then return infra.receive_stock(c,a,d);
    when a in ('loan','issue_loan','return_loan','cancel_loan','loan_note') then return infra.loan_stock(c,a,d);
    when a in ('move','reserve','release','collect','transfer','reverse_move','condition','write_off') then
      return infra.move_stock(c,a,d);
    else raise exception 'Operação de estoque indisponível.';
  end case;
end $$;

create function infra.stock_price(n numeric, scale integer) returns numeric
language plpgsql immutable set search_path='' as $$
begin
  perform infra.require(n>=0 and n<'Infinity' and round(n,scale)=n,'Confira os valores, descontos e casas decimais.');
  return n;
end $$;

-- Purchase authorization and physical delivery are deliberately separate.
-- A line commits only once. The accepted quantity later converts the same
-- commitment into recognized spend; a partial return reopens the remainder.
create function infra.order_command(c uuid,d jsonb) returns jsonb
language plpgsql set search_path='' as $$
declare
  rec infra.orders; q infra.quotes; line infra.quote_items; req infra.requisitions; k infra.item_catalog;
  quoted uuid:=(d->>'quote_id')::uuid; sid uuid:=(d->>'supplier_id')::uuid;
  w uuid:=(d->>'work_id')::uuid; t uuid:=(d->>'request_id')::uuid;
  item uuid; part jsonb; qty numeric; unit_value numeric; freight_value numeric; rebate numeric; line_total numeric;
  freight_so_far numeric:=0; subtotal numeric:=0; quote_total numeric; quote_count int; line_number int:=0;
  commitment uuid; ref uuid; sku_code text;
begin
  perform infra.authorize(c,'cost');
  perform infra.require((d->>'confirmed')::boolean and jsonb_array_length(d->'lines') between 1 and 200,
    'Revise as linhas e confirme o registro interno do pedido.');
  if quoted is not null then
    select x.* into q from infra.quotes x join infra.quote_choices chosen on chosen.context_id=c and chosen.quote_id=x.id
      where x.context_id=c and x.id=quoted and x.valid_until>=infra.today();
    perform infra.require(found and q.supplier_id=sid and q.work_id=w,'Confira a escolha, a validade, a obra e o fornecedor.');
    select sum(amount),count(*) into quote_total,quote_count from infra.quote_items where context_id=c and quote_id=quoted;
    perform infra.require(quote_count=jsonb_array_length(d->'lines'),'Associe todas as linhas da proposta escolhida.');
  end if;
  perform 1 from infra.items it where it.context_id=c and it.id in
    (select (v->>'item_id')::uuid from jsonb_array_elements(d->'lines') v) order by it.id for update;
  perform infra.stock_check_link(c,w,t,null);
  insert into infra.orders(context_id,supplier_id,document,due,quote_id,work_id,request_id)
    values(c,sid,infra.required(d,'document'),(d->>'due')::date,quoted,w,t) returning * into rec;
  for part in select value from jsonb_array_elements(d->'lines') loop
    item:=(part->>'item_id')::uuid; ref:=(part->>'requisition_id')::uuid;
    k:=infra.lock_item(c,item);
    select code into sku_code from infra.items where context_id=c and id=item;
    line_number:=line_number+1;
    line.id:=null; commitment:=null;
    if quoted is not null then
      select * into line from infra.quote_items where context_id=c and id=(part->>'quote_item_id')::uuid and quote_id=quoted;
      perform infra.require(found and line.unit=k.unit,'A linha ou unidade difere da proposta escolhida.');
      qty:=infra.stock_quantity(line.quantity,k.digits);
      unit_value:=infra.stock_price(line.unit_price,4); rebate:=infra.stock_price(line.discount,2);
      perform infra.require(rebate<=qty*unit_value,'Desconto incompatível com o item.');
      subtotal:=subtotal+line.amount;
      freight_value:=case when line_number=quote_count then q.freight-freight_so_far
        when quote_total>0 then round(q.freight*subtotal/quote_total,2)-freight_so_far
        else round(q.freight*line_number/quote_count,2)-freight_so_far end;
      freight_so_far:=freight_so_far+freight_value;
    else
      qty:=infra.stock_quantity((part->>'quantity')::numeric,k.digits);
      unit_value:=infra.stock_price((part->>'unit_price')::numeric,4);
      rebate:=infra.stock_price(coalesce((part->>'discount')::numeric,0),2);
      freight_value:=infra.stock_price(coalesce((part->>'freight')::numeric,0),2);
      perform infra.require(rebate<=qty*unit_value,'Desconto incompatível com o item.');
    end if;
    if ref is not null then
      select * into req from infra.requisitions where context_id=c and id=ref and item_id=item and phase='request' for update;
      perform infra.require(found and req.work_id is not distinct from w and req.request_id is not distinct from t
        and qty+coalesce((select sum(quantity) from infra.order_items where context_id=c and requisition_id=ref),0)<=req.quantity,
        'Quantidade ou destino incompatível com o saldo da requisição.');
    end if;
    line_total:=round(qty*unit_value-rebate+freight_value,2);
    if line_total>0 then
      insert into infra.commitments(context_id,work_id,request_id,supplier_id,label,amount,competence,source,document,ordered)
        values(c,w,t,sid,k.label||' · '||sku_code,line_total,infra.today(),
          'Pedido '||rec.id||' · '||line_number,rec.document,true) returning id into commitment;
    end if;
    insert into infra.order_items(context_id,order_id,item_id,quantity,unit_price,discount,freight,
      commitment_id,requisition_id,quote_item_id)
    values(c,rec.id,item,qty,unit_value,rebate,freight_value,commitment,ref,line.id);
  end loop;
  insert into infra.supplier_events(context_id,supplier_id,work_id,event,description)
    values(c,sid,w,'Pedido registrado',rec.document);
  return jsonb_build_object('id',rec.id);
end $$;

-- Each lot has one delivery and zero or more supplier returns. Aggregate
-- those returns before joining any other dimension.
create function infra.line_supply(c uuid,cutoff timestamptz default 'infinity')
returns table(id uuid,order_id uuid,item_id uuid,requisition_id uuid,quantity numeric,
  gross numeric,returned numeric,received numeric,outstanding numeric)
language sql stable set search_path='' as $$
  with credits as (
    select r.order_item_id,sum(r.quantity) received,sum(coalesce(v.returned,0)) returned
    from infra.receipts r left join (
      select receipt_id,sum(quantity) returned from infra.purchase_returns where context_id=c and at<cutoff group by receipt_id
    ) v on v.receipt_id=r.id
    where r.context_id=c and r.at<cutoff group by r.order_item_id
  )
  select l.id,l.order_id,l.item_id,l.requisition_id,l.quantity,coalesce(t.received,0),coalesce(t.returned,0),
      coalesce(t.received-t.returned,0),l.quantity-coalesce(t.received-t.returned,0)
    from infra.order_items l left join credits t on t.order_item_id=l.id where l.context_id=c
$$;

create function infra.receive_stock(c uuid,a text,d jsonb) returns jsonb
language plpgsql set search_path='' as $$
declare
  i uuid:=(d->>'id')::uuid; line_id uuid:=(d->>'order_item_id')::uuid; addr uuid:=(d->>'depot_id')::uuid;
  line infra.order_items; head infra.orders; k infra.item_catalog; accepted infra.receipts; origin infra.cost_entries;
  m infra.stock_movements; new_cost uuid; lot uuid; supplier_return uuid; item uuid; asset_data jsonb;
  qty numeric; delivered numeric; realized numeric; diff numeric; total_back numeric; credited numeric; asset_index int:=0;
  doc text:=infra.required(d,'document'); why text; tag text; fingerprint_value bytea:=infra.digest(d::text);
begin
  perform infra.require((d->>'confirmed')::boolean,'Confira os itens e confirme a entrega ou devolução.');
  if a='return_purchase' then
    select order_item_id into line_id from infra.receipts where context_id=c and id=i;
  end if;
  select item_id into item from infra.order_items where context_id=c and id=line_id;
  k:=infra.lock_item(c,item);
  select * into strict line from infra.order_items where context_id=c and id=line_id for update;
  select * into strict head from infra.orders where context_id=c and id=line.order_id;
  qty:=infra.stock_quantity((d->>'quantity')::numeric,k.digits);
  select code into tag from infra.items where context_id=c and id=item;
  m.item_id:=item; m.quantity:=qty; m.work_id:=head.work_id; m.request_id:=head.request_id; m.document:=doc;
  if a='receive' then
    select * into accepted from infra.receipts where context_id=c and order_item_id=line_id and document=doc;
    if found then
      perform infra.require(accepted.fingerprint=fingerprint_value,'Esta entrada já foi confirmada com outros dados.');
      return jsonb_build_object('id',accepted.id,'duplicate',true,'cost_id',accepted.cost_id);
    end if;
    perform infra.active_address(c,addr);
    select x.received into delivered from infra.line_supply(c) x where x.id=line_id;
    perform infra.require(delivered+qty<=line.quantity,'Quantidade superior ao que falta receber.');
    if k.serialized then
      perform infra.require(qty<=200 and jsonb_array_length(d->'assets')=qty,
        'Informe um patrimônio por unidade recebida, até 200 por conferência.');
    else
      perform infra.require(coalesce(jsonb_array_length(d->'assets'),0)=0,'Esta variante usa saldo por quantidade.');
    end if;
    select coalesce(sum(amount),0) into realized from infra.cost_entries where context_id=c and commitment_id=line.commitment_id;
    -- Cumulative rounding reconciles the final cent even after installments.
    diff:=greatest(round(line.amount*(delivered+qty)/line.quantity,2)-realized,0);
    if diff>0 then
      insert into infra.cost_entries(context_id,work_id,request_id,supplier_id,commitment_id,
        origin,source_key,amount,label,competence,document)
      values(c,head.work_id,head.request_id,head.supplier_id,line.commitment_id,
        'receipt',line_id||'/'||doc,diff,k.label||' · '||tag,infra.today(),doc)
      returning id into new_cost;
    end if;
    insert into infra.receipts(context_id,order_item_id,item_id,depot_id,quantity,document,lot_code,cost_id,fingerprint)
      values(c,line_id,item,addr,qty,doc,nullif(btrim(d->>'lot_code'),''),new_cost,fingerprint_value)
      returning * into accepted;
    insert into infra.stock_lots(context_id,item_id,origin,receipt_id,initial_quantity,value)
      values(c,item,'receipt',accepted.id,qty,diff) returning id into lot;
    m.kind:='receipt'; m.receipt_id:=accepted.id; m.destination_id:=addr; m.condition:='fit'; m.reason:='Recebimento conferido';
    if k.serialized then
      m.quantity:=1;
      for asset_data in select value from jsonb_array_elements(d->'assets') order by upper(value->>'code') loop
        asset_index:=asset_index+1;
        m.asset_id:=infra.register_asset(c,item,addr,asset_data,
          round(diff*asset_index/qty,2)-round(diff*(asset_index-1)/qty,2),'fit');
        perform infra.post_stock(c,m,lot);
      end loop;
    else perform infra.post_stock(c,m,lot);
    end if;
    i:=accepted.id;
  elsif a='return_purchase' then
    why:=infra.required(d,'reason',500);
    select * into strict accepted from infra.receipts where context_id=c and id=i for update;
    select id into strict lot from infra.stock_lots where context_id=c and receipt_id=i;
    select coalesce(sum(quantity),0) into total_back from infra.purchase_returns where context_id=c and receipt_id=i;
    perform infra.require(total_back+qty<=accepted.quantity,'A devolução ultrapassa o saldo da entrega.');
    if accepted.cost_id is not null then
      select * into strict origin from infra.cost_entries where context_id=c and id=accepted.cost_id for update;
      select coalesce(-sum(amount),0) into credited from infra.cost_entries where context_id=c and reversed_id=origin.id;
      diff:=case when k.serialized then (select value from infra.assets
        where context_id=c and item_id=item and id=(d->>'asset_id')::uuid)
        else infra.stock_basis(c,lot,qty) end;
      perform infra.require(credited+diff+coalesce((select sum(amount) from infra.cost_allocations where context_id=c and cost_id=origin.id),0)
        <=origin.amount,'A devolução excede o custo livre. Confira as apropriações do recebimento.');
      if diff>0 then
        insert into infra.cost_entries(context_id,work_id,request_id,supplier_id,commitment_id,origin,source_key,
          reversed_id,amount,label,competence,document)
          values(c,head.work_id,head.request_id,head.supplier_id,line.commitment_id,'return',i||'/'||doc,
            origin.id,-diff,'Devolução · '||tag,infra.today(),doc) returning id into new_cost;
      end if;
    end if;
    insert into infra.purchase_returns(context_id,receipt_id,document,quantity,cost_id,reason)
      values(c,i,doc,qty,new_cost,why) returning id into supplier_return;
    m.kind:='return'; m.receipt_id:=i; m.purchase_return_id:=supplier_return; m.depot_id:=addr;
    m.asset_id:=(d->>'asset_id')::uuid; m.prior:=coalesce(d->>'prior','fit'); m.reason:=why;
    perform infra.require(m.prior in ('fit','inspection','damaged'),'Confira a condição da devolução.');
    perform infra.post_stock(c,m,lot);
    i:=supplier_return;
  else raise exception 'Operação de entrega indisponível.';
  end if;
  insert into infra.supplier_events(context_id,supplier_id,work_id,event,description)
    values(c,head.supplier_id,head.work_id,case when a='receive' then 'Recebimento' else 'Devolução' end,
      doc||' · '||tag||' · '||qty||' '||k.unit);
  return jsonb_build_object('id',i,'cost_id',new_cost);
end $$;

create function infra.orders_read(c uuid,f jsonb,r text[]) returns jsonb
language plpgsql stable set search_path='' as $$
begin
  perform infra.require(r && array['coord','stock','audit','cost'],'Consulta de pedidos restrita.');
  return (
    with supply as materialized (select * from infra.line_supply(c)),
    orders as materialized (
      select o.id,o.supplier_id,v.name supplier,o.work_id,w.title work,o.request_id,o.document,o.due,
        x.open,o.due<infra.today() and x.open late
      from infra.orders o join infra.suppliers v on v.context_id=c and v.id=o.supplier_id
      left join infra.works w on w.context_id=c and w.id=o.work_id
      join (select order_id,bool_or(outstanding>0) open from supply group by order_id) x on x.order_id=o.id
      where o.context_id=c and (f->>'id' is null or o.id=(f->>'id')::uuid)
        and (f->>'supplier_id' is null or o.supplier_id=(f->>'supplier_id')::uuid)
        and (f->>'work_id' is null or o.work_id=(f->>'work_id')::uuid)
        and (f->>'request_id' is null or o.request_id=(f->>'request_id')::uuid)
        and (f->>'sector' is null or w.sector=f->>'sector')
        and (f->>'item_id' is null or o.id in (select order_id from supply where item_id=(f->>'item_id')::uuid))
        and (f->>'q' is null or concat_ws(' ',o.document,v.name,w.title) ilike '%'||(f->>'q')||'%')
        and case coalesce(f->>'state','all') when 'open' then x.open when 'done' then not x.open
          when 'late' then x.open and o.due<infra.today() else true end
    ), page as (select * from orders order by open desc,due,id
      limit least(150,coalesce((f->>'limit')::int,30)) offset coalesce((f->>'offset')::int,0))
    select jsonb_build_object('total',(select count(*) from orders),'rows',coalesce(jsonb_agg(
      to_jsonb(p)||jsonb_build_object('lines',(
        select jsonb_agg(jsonb_build_object('id',s.id,'item_id',s.item_id,'code',i.code,'label',k.label,
          'unit',k.unit,'quantity',s.quantity,'serialized',k.serialized,'received',s.received,'outstanding',s.outstanding,
          'amount',case when 'cost'=any(r) then l.amount end,'receipts',(
            select coalesce(jsonb_agg(jsonb_build_object('id',b.id,'document',b.document,'quantity',b.quantity,
              'depot_id',b.depot_id,'lot_code',b.lot_code,'at',b.at,'returned',
              coalesce((select sum(z.quantity) from infra.purchase_returns z where z.context_id=c and z.receipt_id=b.id),0))
              order by b.at desc,b.id),'[]') from infra.receipts b where b.context_id=c and b.order_item_id=s.id
          )) order by i.code,s.id)
        from supply s join infra.order_items l on l.context_id=c and l.id=s.id
        join infra.items i on i.context_id=c and i.id=s.item_id
        join infra.item_catalog k on k.context_id=c and k.id=i.catalog_id
        where s.order_id=p.id
      )) order by p.open desc,p.due,p.id),'[]')) from page p
  );
end $$;

-- A correction creates a second movement with the original lot legs reversed.
-- No historical row or counter is edited in lieu of an auditable event.
create function infra.reverse_stock(c uuid,i uuid,d jsonb) returns uuid
language plpgsql set search_path='' as $$
declare m infra.stock_movements; rev uuid; leg infra.movement_parts; p infra.stock_positions;
  pos infra.stock_positions; reverse_split uuid; why text:=infra.required(d,'reason',500);
begin
  select * into m from infra.stock_movements where context_id=c and id=i;
  perform infra.lock_item(c,m.item_id);
  perform infra.require((d->>'confirmed')::boolean and m.kind in ('transfer','field','consume','condition')
    and not exists(select from infra.stock_movements where context_id=c and reversed_id=i),
    'Este movimento já foi corrigido ou exige o fluxo de origem.');
  if m.depot_id is not null then perform infra.active_address(c,m.depot_id); end if;
  if m.asset_id is not null then
    perform infra.require(not exists(select from infra.reservations r where r.context_id=c and r.asset_id=m.asset_id
      and r.released_at is null and r.ends_at>now()),'Revise as reservas posteriores do patrimônio.');
  elsif m.destination_id is not null and m.condition='fit' then
    perform infra.require(infra.bulk_free(c,m.item_id,m.destination_id)>=m.quantity,
      'O contramovimento atingiria saldo reservado.');
  end if;
  insert into infra.stock_movements(context_id,item_id,asset_id,kind,quantity,depot_id,destination_id,
    location_id,work_id,request_id,source_id,reversed_id,prior,condition,reason,document)
    values(c,m.item_id,m.asset_id,'reverse',m.quantity,m.destination_id,m.depot_id,m.location_id,
      m.work_id,m.request_id,m.id,m.id,m.condition,m.prior,why,d->>'document') returning id into rev;
  for leg in select * from infra.movement_parts where context_id=c and movement_id=m.id order by lot_id loop
    select * into strict p from infra.stock_positions where context_id=c and id=leg.to_position for update;
    perform infra.require(p.quantity>=leg.quantity,'O saldo mudou. Refaça a conferência antes de estornar.');
    update infra.stock_positions set quantity=quantity-leg.quantity where context_id=c and id=p.id;
    update infra.stock_positions set quantity=quantity+leg.quantity where context_id=c and id=leg.from_position returning * into strict pos;
    if m.asset_id is not null then
      update infra.assets set custody=pos.custody,condition=pos.condition,depot_id=pos.depot_id,
        location_id=null,version=version+1,updated_at=clock_timestamp() where context_id=c and id=m.asset_id;
    end if;
    reverse_split:=null;
    if leg.allocation_id is not null then
      perform 1 from infra.cost_entries e join infra.cost_allocations ca on ca.context_id=c and ca.cost_id=e.id
        where e.context_id=c and ca.id=leg.allocation_id for update of e;
      insert into infra.cost_allocations(context_id,cost_id,destination,work_id,reversed_id,amount,reason)
        select c,cost_id,destination,work_id,id,-amount,why from infra.cost_allocations where context_id=c and id=leg.allocation_id
        returning id into reverse_split;
    end if;
    insert into infra.movement_parts(context_id,movement_id,lot_id,from_position,to_position,quantity,basis,allocation_id)
      values(c,rev,leg.lot_id,p.id,pos.id,leg.quantity,-leg.basis,reverse_split);
  end loop;
  return rev;
end $$;

-- Explicit, one-way transfer inside the same park to a newer edition.
-- The carrying basis is separated from the next edition's disbursements.
create function infra.carry_stock(c uuid,d jsonb) returns jsonb
language plpgsql set search_path='' as $$
declare
  dest uuid:=(d->>'destination')::uuid; sku uuid:=(d->>'item_id')::uuid; target_sku uuid:=(d->>'destination_item_id')::uuid;
  addr uuid:=(d->>'destination_id')::uuid; prev infra.stock_movements; next_move infra.stock_movements;
  source_cat infra.item_catalog; target_cat infra.item_catalog;
begin
  perform infra.authorize(dest,'stock');
  perform infra.require((d->>'confirmed')::boolean and exists(select from infra.contexts x
    join infra.contexts y on y.project_id=x.project_id and y.org_id=x.org_id and y.edition>x.edition
    where x.id=c and y.id=dest),'Confira a edição seguinte e a autorização de transporte.');
  perform 1 from infra.items where (context_id=c and id=sku) or (context_id=dest and id=target_sku)
    order by context_id,id for update;
  source_cat:=infra.lock_item(c,sku); target_cat:=infra.lock_item(dest,target_sku);
  perform infra.require(source_cat.unit=target_cat.unit and source_cat.kind=target_cat.kind
    and source_cat.serialized=target_cat.serialized and source_cat.digits=target_cat.digits
    and exists(select from infra.items x join infra.items y on y.code=x.code and y.specification=x.specification
      where x.context_id=c and x.id=sku and y.context_id=dest and y.id=target_sku),
    'A variante, a unidade ou o código difere entre as edições.');
  perform infra.active_address(dest,addr);
  prev.item_id:=sku; prev.depot_id:=(d->>'depot_id')::uuid; prev.asset_id:=(d->>'asset_id')::uuid;
  prev.kind:='carry_out'; prev.quantity:=infra.stock_quantity((d->>'quantity')::numeric,source_cat.digits);
  prev.reason:=infra.required(d,'reason',500); prev.prior:='fit'; prev.document:=d->>'document';
  prev.id:=infra.post_stock(c,prev);
  if prev.asset_id is not null then
    insert into infra.assets(context_id,id,item_id,code,serial,meter_type,capacity,capacity_unit,condition,custody,depot_id,value)
      select dest,id,target_sku,code,serial,meter_type,capacity,capacity_unit,'fit','depot',addr,value
      from infra.assets where context_id=c and id=prev.asset_id;
  end if;
  next_move.item_id:=target_sku; next_move.destination_id:=addr; next_move.asset_id:=prev.asset_id; next_move.kind:='carry_in';
  next_move.quantity:=prev.quantity; next_move.reason:=prev.reason; next_move.condition:='fit'; next_move.document:=prev.document;
  next_move.id:=infra.post_stock(dest,next_move,null,c,prev.id);
  insert into infra.edition_carries(context_id,movement_id,destination,destination_movement_id)
    values(c,prev.id,dest,next_move.id);
  insert into infra.audit_events(context_id,operation,command_id,resource,reason)
    values(dest,'carry_in',current_setting('infra.operation_key')::uuid,next_move.id,prev.reason);
  update infra.contexts set revision=revision+1,updated_at=clock_timestamp() where id=dest;
  return jsonb_build_object('id',prev.id,'destination_movement_id',next_move.id);
end $$;

create function infra.move_stock(c uuid,a text,d jsonb) returns jsonb
language plpgsql set search_path='' as $$
declare
  i uuid:=(d->>'id')::uuid; sku uuid:=(d->>'item_id')::uuid; addr uuid:=(d->>'depot_id')::uuid;
  w uuid:=(d->>'work_id')::uuid; t uuid:=(d->>'request_id')::uuid; loc uuid:=(d->>'location_id')::uuid;
  asset uuid:=(d->>'asset_id')::uuid; n numeric:=(d->>'quantity')::numeric;
  m infra.stock_movements; source infra.stock_movements; k infra.item_catalog; project infra.works;
  cond text:=d->>'condition'; old_cond text:=coalesce(d->>'prior','fit'); why text:=infra.required(d,'reason',500);
  held uuid:=(d->>'reservation_id')::uuid; pickup uuid:=(d->>'pickup_id')::uuid; v integer;
begin
  if a='transfer' and d->>'destination' is not null then return infra.carry_stock(c,d); end if;
  if a='reverse_move' then return jsonb_build_object('id',infra.reverse_stock(c,i,d)); end if;
  if a='release' then
    select item_id into sku from infra.reservations where context_id=c and id=i and purpose='work';
    perform infra.lock_item(c,sku);
    update infra.reservations set released_at=clock_timestamp(),released_by=auth.uid(),release_reason=why
      where context_id=c and id=i and purpose='work' and released_at is null;
    perform infra.require(found,'A reserva não está mais ativa.');
    return jsonb_build_object('id',i);
  end if;
  if a='collect' and i is null then
    select * into project from infra.works where context_id=c and id=w for update;
    perform infra.version(project.version,d);
    perform infra.require((d->>'confirmed')::boolean and project.mode='temporary' and project.state in ('done','cancelled')
      and project.collection<>'done','Confira a obra provisória e a conclusão da execução.');
    perform infra.require(not exists(select from infra.stock_positions p
      join infra.stock_movements sm on sm.context_id=c and sm.id=p.held_by
      where p.context_id=c and sm.work_id=w and p.quantity>0)
      and not exists(select from infra.loans where context_id=c and work_id=w and state in ('draft','issued'))
      and not exists(select from infra.reservations where context_id=c and work_id=w and released_at is null
        and (ends_at is null or ends_at>now())),'Existem materiais, reservas ou empréstimos pendentes na frente.');
    update infra.works set collection='done',version=version+1,updated_at=clock_timestamp()
      where context_id=c and id=w returning version into v;
    insert into infra.work_events(context_id,work_id,action,state,reason,result)
      values(c,w,'collect',project.state,why,'Recolhimento conferido');
    return jsonb_build_object('id',w,'version',v,'collection','done');
  end if;
  if a='collect' then
    select * into source from infra.stock_movements where context_id=c and id=i and kind='field';
    perform infra.require(found,'Confira a saída provisória.');
    sku:=source.item_id; asset:=source.asset_id;
  end if;
  k:=infra.lock_item(c,sku);
  perform infra.stock_quantity(n,k.digits);
  if a='reserve' then
    perform infra.stock_check_link(c,w,t,null);
    return jsonb_build_object('id',infra.hold_stock(c,sku,addr,n,asset,
      coalesce((d->>'starts_at')::timestamptz,now()),(d->>'ends_at')::timestamptz,why,w,t));
  end if;
  m.item_id:=sku; m.asset_id:=asset; m.quantity:=n; m.reason:=why; m.document:=d->>'document';
  m.prior:='fit'; m.condition:='fit';
  if a='move' then
    perform infra.require(d->>'mode' in ('consume','field') and num_nonnulls(w,t,loc)>0,
      'Informe o tipo de uso e seu destino.');
    perform infra.stock_check_link(c,w,t,loc);
    m.kind:=d->>'mode'; m.depot_id:=addr; m.work_id:=w; m.request_id:=t; m.location_id:=loc; m.reservation_id:=held;
    if m.kind='field' then m.custodian:=infra.required(d,'custodian');
    else m.condition:='consumed';
    end if;
  elsif a='transfer' then
    m.kind:='transfer'; m.depot_id:=addr; m.destination_id:=(d->>'destination_id')::uuid;
    perform infra.require(m.destination_id<>addr,'Escolha um endereço de destino diferente da origem.');
    if pickup is not null then
      m.pickup_id:=pickup;
      perform infra.require(pickup=(
        select h.id from infra.reservations h where h.context_id=c and h.item_id=sku and h.asset_id=asset
          and h.depot_id=m.destination_id and h.released_at is null and h.ends_at>now()
          order by h.starts_at,h.id limit 1),
        'A reserva mudou. Confira o endereço de retirada antes de transferir.');
    end if;
  elsif a='condition' then
    perform infra.require((d->>'confirmed')::boolean and old_cond in ('fit','inspection','damaged','lost')
      and cond in ('fit','inspection','damaged','lost') and cond<>old_cond,
      'Confira a condição anterior e a nova condição.');
    perform infra.active_address(c,addr);
    m.kind:='condition'; m.condition:=cond; m.prior:=old_cond;
    if old_cond<>'lost' then m.depot_id:=addr; end if;
    if cond<>'lost' then m.destination_id:=addr; end if;
  elsif a='write_off' then
    perform infra.require((d->>'confirmed')::boolean and old_cond in ('damaged','lost'),'Confirme a baixa da avaria ou perda.');
    m.kind:='write_off'; m.prior:=old_cond; m.condition:='written_off';
    if old_cond='damaged' then m.depot_id:=addr; end if;
  elsif a='collect' then
    perform infra.require((d->>'confirmed')::boolean and cond in ('fit','inspection','damaged','lost','consumed'),
      'Confira a condição de retorno e o destino.');
    m.kind:='collect'; m.source_id:=i; m.work_id:=source.work_id; m.request_id:=source.request_id;
    m.location_id:=source.location_id; m.condition:=cond;
    if cond in ('fit','inspection','damaged') then perform infra.active_address(c,addr); m.destination_id:=addr; end if;
  else raise exception 'Movimentação indisponível.';
  end if;
  i:=infra.post_stock(c,m);
  if a='collect' and source.work_id is not null then
    update infra.works set collection='checking',updated_at=clock_timestamp(),version=version+1
      where context_id=c and id=source.work_id and collection='pending';
    insert into infra.work_events(context_id,work_id,action,state,reason,result)
      select c,id,'collect',state,why,n||' '||k.unit||' · '||k.label from infra.works where context_id=c and id=source.work_id;
  end if;
  return jsonb_build_object('id',i);
end $$;

-- A signed artifact is supplied by the authorized parties. Issuing the loan
-- records only that the operator verified it against this exact version.
create table infra.loan_acceptances (
  context_id uuid not null, loan_id uuid not null, template_id uuid not null, file_id uuid not null,
  template_version integer not null, title text not null, body text not null, file_checksum bytea not null,
  verified_by uuid not null default auth.uid(), verified_at timestamptz not null default clock_timestamp(),
  primary key(context_id,loan_id), unique(context_id,file_id),
  foreign key(context_id,loan_id) references infra.loans,
  foreign key(context_id,template_id) references infra.templates, foreign key(context_id,file_id) references infra.files
);

create function infra.loan_stock(c uuid,a text,d jsonb) returns jsonb
language plpgsql set search_path='' as $$
declare
  i uuid:=(d->>'id')::uuid; h infra.loans; l infra.loan_items; accepted infra.templates; f infra.files;
  row_data jsonb; k infra.item_catalog; item uuid; depot uuid; asset uuid; n numeric;
  m infra.stock_movements; mid uuid; note text; cond text; deadline timestamptz:=(d->>'due_at')::timestamptz;
  w uuid:=(d->>'work_id')::uuid; t uuid:=(d->>'request_id')::uuid; loc uuid:=(d->>'location_id')::uuid;
begin
  if a='loan' then
    perform infra.require(deadline>clock_timestamp() and isfinite(deadline) and jsonb_array_length(d->'lines') between 1 and 100,
      'Confira a previsão de devolução e os itens do empréstimo.');
    perform 1 from infra.items it where it.context_id=c and it.id in
      (select (v->>'item_id')::uuid from jsonb_array_elements(d->'lines') v) order by it.id for update;
    perform infra.stock_check_link(c,w,t,loc);
    i:=gen_random_uuid();
    insert into infra.loans(context_id,id,code,borrower,recipient,contact,purpose,due_at,work_id,request_id,location_id)
      values(c,i,'EMP-'||upper(left(replace(i::text,'-',''),12)),infra.required(d,'borrower'),
        infra.required(d,'recipient'),infra.required(d,'contact'),infra.required(d,'purpose',800),
        deadline,w,t,loc) returning * into h;
    for row_data in select value from jsonb_array_elements(d->'lines') loop
      item:=(row_data->>'item_id')::uuid; depot:=(row_data->>'depot_id')::uuid; asset:=(row_data->>'asset_id')::uuid;
      k:=infra.lock_item(c,item);
      perform infra.require(k.kind<>'consumable','Consumível exige aplicação ou envio provisório com destino.');
      n:=infra.stock_quantity((row_data->>'quantity')::numeric,k.digits);
      insert into infra.loan_items(context_id,loan_id,item_id,depot_id,asset_id,quantity,notes)
        values(c,i,item,depot,asset,n,nullif(btrim(row_data->>'notes'),'')) returning * into l;
      perform infra.hold_stock(c,item,depot,n,asset,now(),deadline,'Preparação · '||h.code,w,t,l.id);
    end loop;
  else
    select * into h from infra.loans where context_id=c and id=i for update;
    perform infra.version(h.version,d);
    perform 1 from infra.items it where it.context_id=c and it.id in
      (select item_id from infra.loan_items where context_id=c and loan_id=i) order by it.id for update;
    if a='issue_loan' then
      perform infra.require(h.state='draft' and h.due_at>clock_timestamp() and (d->>'confirmed')::boolean,
        'Confira a minuta, o aceite e a data de devolução.');
      perform infra.stock_check_link(c,h.work_id,h.request_id,h.location_id);
      perform pg_advisory_xact_lock(hashtextextended('infra/template/'||c||'/loan',0));
      select * into accepted from infra.templates where context_id=c and kind='loan' and approved_at is not null
        order by version desc limit 1 for share;
      perform infra.require(found and accepted.id=(d->>'template_id')::uuid,
        'Confira a versão homologada do termo antes de registrar a entrega.');
      select * into f from infra.files where context_id=c and id=(d->>'file_id')::uuid and kind='loan'
        and mime='application/pdf' and loan_id=i and not restricted and confirmed_at>=accepted.approved_at for share;
      perform infra.require(found,'Anexe o PDF do termo aceito para este empréstimo e versão.');
      insert into infra.loan_acceptances(context_id,loan_id,template_id,file_id,template_version,title,body,file_checksum)
        select c,i,accepted.id,f.id,accepted.version,accepted.title,accepted.body,b.checksum
        from infra.blobs b where b.context_id=c and b.id=f.blob_id;
      for l in select * from infra.loan_items where context_id=c and loan_id=i order by item_id,id loop
        m.item_id:=l.item_id; m.asset_id:=l.asset_id; m.quantity:=l.quantity; m.depot_id:=l.depot_id;
        m.kind:='loan'; m.prior:='fit'; m.condition:='fit'; m.work_id:=h.work_id; m.request_id:=h.request_id;
        m.location_id:=h.location_id; m.loan_item_id:=l.id; m.document:=h.code; m.reason:='Entrega conferida';
        select id into strict m.reservation_id from infra.reservations where context_id=c and loan_item_id=l.id;
        perform infra.post_stock(c,m);
      end loop;
      update infra.loans set state='issued',template_id=accepted.id,file_id=f.id,issued_by=auth.uid(),
        issued_at=clock_timestamp(),version=version+1 where context_id=c and id=i returning * into h;
    elsif a='cancel_loan' then
      perform infra.require(h.state='draft' and (d->>'confirmed')::boolean,'Só é possível cancelar a preparação pendente.');
      note:=infra.required(d,'reason',500);
      update infra.reservations set released_at=clock_timestamp(),released_by=auth.uid(),release_reason=note
        where context_id=c and loan_item_id in (select id from infra.loan_items where context_id=c and loan_id=i)
          and released_at is null;
      insert into infra.loan_notes(context_id,loan_id,reason) values(c,i,note);
      update infra.loans set state='cancelled',closed_at=clock_timestamp(),version=version+1
        where context_id=c and id=i returning * into h;
    elsif a='loan_note' then
      perform infra.require(h.state='issued','A cobrança exige saldo em poder do tomador.');
      insert into infra.loan_notes(context_id,loan_id,reason) values(c,i,infra.required(d,'reason',500));
      update infra.loans set version=version+1 where context_id=c and id=i returning * into h;
    elsif a='return_loan' then
      perform infra.require(h.state='issued' and jsonb_array_length(d->'lines') between 1 and 300 and (d->>'confirmed')::boolean,
        'Confira a retirada, a devolução e as quantidades.');
      for row_data in select value from jsonb_array_elements(d->'lines') loop
        select * into l from infra.loan_items where context_id=c and loan_id=i and id=(row_data->>'loan_item_id')::uuid;
        perform infra.require(found,'Confira a linha do empréstimo.');
        k:=infra.lock_item(c,l.item_id);
        n:=infra.stock_quantity((row_data->>'quantity')::numeric,k.digits);
        cond:=row_data->>'condition'; note:=nullif(trim(row_data->>'notes'),'');
        perform infra.require(cond in ('fit','inspection','damaged','lost'),'Informe a condição na chegada.');
        if cond='lost' then
          perform infra.require(note is not null,'Registre a ocorrência da perda antes de retirar a custódia.');
          depot:=null;
        else
          depot:=(row_data->>'depot_id')::uuid;
          perform infra.active_address(c,depot);
        end if;
        m.item_id:=l.item_id; m.asset_id:=l.asset_id; m.quantity:=n; m.destination_id:=depot;
        m.kind:='return_loan'; m.prior:='fit'; m.condition:=cond; m.work_id:=h.work_id; m.request_id:=h.request_id;
        m.location_id:=h.location_id; m.loan_item_id:=l.id; m.document:=h.code; m.reason:=coalesce(note,'Devolução conferida');
        select id into strict m.source_id from infra.stock_movements where context_id=c and loan_item_id=l.id and kind='loan';
        mid:=infra.post_stock(c,m);
        insert into infra.loan_returns(context_id,loan_item_id,movement_id,quantity,condition,depot_id,notes)
          values(c,l.id,mid,n,cond,depot,note);
      end loop;
      if exists(select from infra.stock_positions p join infra.stock_movements sm on sm.context_id=c and sm.id=p.held_by
          join infra.loan_items li on li.context_id=c and li.id=sm.loan_item_id
          where p.context_id=c and p.quantity>0 and li.loan_id=i) then
        update infra.loans set version=version+1 where context_id=c and id=i returning * into h;
      else
        update infra.loans set state='closed',closed_at=clock_timestamp(),version=version+1
          where context_id=c and id=i returning * into h;
      end if;
      if h.work_id is not null then
        insert into infra.work_events(context_id,work_id,action,state,result)
          select c,id,'collect',state,'Conferência de empréstimo · '||h.code from infra.works where context_id=c and id=h.work_id;
      end if;
    else raise exception 'Operação de empréstimo indisponível.';
    end if;
  end if;
  return jsonb_build_object('id',h.id,'code',h.code,'version',h.version,'state',h.state);
end $$;

create function infra.loan_read(c uuid,a text,f jsonb,r text[]) returns jsonb
language plpgsql stable set search_path='' as $$
declare i uuid:=(f->>'id')::uuid; h infra.loans; version_data jsonb;
begin
  perform infra.require(r && array['stock','audit'],'Os dados do tomador exigem acesso a empréstimos.');
  if a='loans' then
    return (with list as materialized (
      select id,code,borrower,recipient,due_at,issued_at,closed_at,state,work_id,request_id,version,
        state='issued' and due_at<now() overdue
      from infra.loans where context_id=c and (i is null or id=i)
        and (f->>'work_id' is null or work_id=(f->>'work_id')::uuid)
        and (f->>'request_id' is null or request_id=(f->>'request_id')::uuid)
        and (f->>'q' is null or concat_ws(' ',code,borrower,recipient) ilike '%'||(f->>'q')||'%')
        and case coalesce(f->>'state','all') when 'overdue' then state='issued' and due_at<now()
          when 'all' then true else state=f->>'state' end
      ), page as (select * from list order by overdue desc,due_at,id
        limit least(150,coalesce((f->>'limit')::int,30)) offset coalesce((f->>'offset')::int,0))
      select jsonb_build_object('total',(select count(*) from list),'rows',coalesce(jsonb_agg(page order by overdue desc,due_at,id),'[]')) from page);
  end if;
  select * into h from infra.loans where context_id=c and id=i;
  perform infra.require(found,'Empréstimo indisponível nesta edição.');
  if h.template_id is not null then
    select jsonb_build_object('id',t.id,'title',s.title,'body',s.body,'version',s.template_version,
      'approved_at',t.approved_at,'verified_at',s.verified_at)
      into version_data from infra.loan_acceptances s join infra.templates t on t.context_id=c and t.id=s.template_id
      where s.context_id=c and s.loan_id=i;
  elsif h.state='draft' then
    select jsonb_build_object('id',id,'title',title,'body',body,'version',version,'approved_at',approved_at)
      into version_data from infra.templates where context_id=c and kind='loan' and approved_at is not null order by version desc limit 1;
  end if;
  return to_jsonb(h)||jsonb_build_object('overdue',h.state='issued' and h.due_at<now(),'template',version_data,
    'lines',(select jsonb_agg(jsonb_build_object('id',l.id,'item_id',l.item_id,'code',it.code,'label',cat.label,
      'specification',it.specification,'unit',cat.unit,'quantity',l.quantity,'remaining',case when h.state='issued' then
        l.quantity-coalesce((select sum(quantity) from infra.loan_returns where context_id=c and loan_item_id=l.id),0)
        else 0 end,'asset_id',l.asset_id,'asset_code',asset.code,'depot_id',l.depot_id,'depot',p.label,
        'notes',l.notes) order by it.code,l.id)
      from infra.loan_items l join infra.items it on it.context_id=c and it.id=l.item_id
        join infra.item_catalog cat on cat.context_id=c and cat.id=it.catalog_id
        join infra.depots p on p.context_id=c and p.id=l.depot_id
        left join infra.assets asset on asset.context_id=c and asset.id=l.asset_id where l.context_id=c and l.loan_id=i),
    'returns',(select coalesce(jsonb_agg(jsonb_build_object('id',ret.id,'loan_item_id',li.id,'quantity',ret.quantity,
      'condition',ret.condition,'depot',p.label,'notes',ret.notes,'at',ret.at,'author',person.nome_exibicao)
      order by ret.at,ret.id),'[]') from infra.loan_returns ret join infra.loan_items li on li.context_id=c and li.id=ret.loan_item_id
      join infra.contexts x on x.id=c left join public.org_members person on person.org_id=x.org_id and person.user_id=ret.author
      left join infra.depots p on p.context_id=c and p.id=ret.depot_id where ret.context_id=c and li.loan_id=i),
    'notes',(select coalesce(jsonb_agg(jsonb_build_object('reason',n.reason,'at',n.at,'author',person.nome_exibicao)
      order by n.at desc,n.id),'[]') from infra.loan_notes n join infra.contexts x on x.id=c
      left join public.org_members person on person.org_id=x.org_id and person.user_id=n.author where n.context_id=c and n.loan_id=i));
end $$;

create function infra.stock_paths(c uuid) returns table(id uuid,path text,ancestors uuid[])
language sql stable set search_path='' as $$
  with recursive tree as (
    select d.id,d.label as path,array[d.id] as ancestors
      from infra.depots d where d.context_id=c and d.parent_id is null
    union all
    select d.id,t.path||' / '||d.label,t.ancestors||d.id
      from infra.depots d join tree t on t.id=d.parent_id
      where d.context_id=c and not d.id=any(t.ancestors)
  )
  select * from tree
$$;

-- Live pages read the projection. A historical cutoff instead replays the
-- signed legs, including opening balances created before the chosen period.
create function infra.stock_at(c uuid,hi timestamptz)
returns table(id uuid,item_id uuid,lot_id uuid,asset_id uuid,custody text,condition text,depot_id uuid,held_by uuid,quantity numeric)
language sql stable set search_path='' as $$
  select p.id,p.item_id,p.lot_id,p.asset_id,p.custody,p.condition,p.depot_id,p.held_by,p.quantity
    from infra.stock_positions p where c=p.context_id and p.quantity>0 and hi>=statement_timestamp()
  union all
  select p.id,p.item_id,p.lot_id,p.asset_id,p.custody,p.condition,p.depot_id,p.held_by,b.qty
    from infra.stock_positions p join (
      select x.position_id,sum(x.qty) qty
      from infra.movement_parts l join infra.stock_movements m on m.context_id=c and m.id=l.movement_id
        cross join lateral(values(l.from_position,-l.quantity),(l.to_position,l.quantity)) x(position_id,qty)
      where l.context_id=c and hi<statement_timestamp() and m.at<hi and x.position_id is not null
      group by x.position_id having sum(x.qty)>0
    ) b on b.position_id=p.id where p.context_id=c
$$;

create function infra.stock_activity(c uuid,f jsonb)
returns table(id uuid,item_id uuid,ordered_at timestamptz,kind text,quantity numeric,condition text,
  change_held numeric,change_consumed numeric,change_lost numeric,change_collected numeric,change_received numeric)
language sql stable set search_path='' as $$
  select m.id,m.item_id,m.at,m.kind,m.quantity,m.condition,
    case m.kind when 'field' then m.quantity when 'loan' then m.quantity when 'install' then m.quantity
      when 'collect' then -m.quantity when 'return_loan' then -m.quantity when 'remove' then -m.quantity
      when 'reverse' then case when original.kind='field' then -m.quantity else 0 end else 0 end,
    case when m.condition='consumed' then m.quantity when m.prior='consumed' then -m.quantity else 0 end,
    case when m.condition='lost' then m.quantity when m.prior='lost' and m.condition<>'written_off' then -m.quantity else 0 end,
    case when m.kind in ('collect','return_loan','remove') and m.destination_id is not null then m.quantity else 0 end,
    case m.kind when 'receipt' then m.quantity when 'return' then -m.quantity else 0 end
  from infra.stock_movements m
    left join infra.stock_movements original on original.context_id=c and original.id=m.reversed_id
    left join infra.works w on w.context_id=c and w.id=m.work_id
    left join infra.disciplines b on b.context_id=c and b.id=w.discipline_id
    left join infra.requests t on t.context_id=c and t.id=m.request_id
    left join infra.locations l on l.context_id=c and l.id=m.location_id
  where m.context_id=c and (f->>'item_id' is null or m.item_id=(f->>'item_id')::uuid)
    and (f->>'work_id' is null or m.work_id=(f->>'work_id')::uuid)
    and (f->>'request_id' is null or m.request_id=(f->>'request_id')::uuid)
    and (f->>'depot_id' is null or (m.depot_id=(f->>'depot_id')::uuid or m.destination_id=(f->>'depot_id')::uuid))
    and (f->>'sector' is null or coalesce(l.sector,w.sector,t.sector)=f->>'sector')
    and (f->>'mode' is null or w.mode=f->>'mode')
    and (f->>'discipline' is null or b.label=f->>'discipline')
    and m.at>=coalesce((f->>'from')::timestamptz,'-infinity')
    and m.at<coalesce((f->>'to')::timestamptz,'infinity')
$$;

-- Available serialized units are counted once even with multiple future
-- bookings. A reservation used for an issue is no longer deducted.
create function infra.stock_holds(c uuid,hi timestamptz)
returns table(id uuid,item_id uuid,depot_id uuid,asset_id uuid,quantity numeric,work_id uuid,request_id uuid,
  purpose text,starts_at timestamptz,ends_at timestamptz,held numeric)
language sql stable set search_path='' as $$
  select h.id,h.item_id,h.depot_id,h.asset_id,h.quantity,h.work_id,h.request_id,h.purpose,h.starts_at,h.ends_at,
    case when h.asset_id is null then h.quantity
      when row_number() over(partition by h.asset_id order by h.starts_at,h.id)=1 then 1 else 0 end
    from infra.reservations h where h.context_id=c and h.at<hi
      and (h.released_at is null or h.released_at>=hi)
      and (h.ends_at is null or h.ends_at>=least(statement_timestamp(),hi))
$$;

create function infra.stock_totals(c uuid,f jsonb)
returns table(id uuid,catalog_id uuid,code text,label text,category text,kind text,unit text,digits smallint,
  specification text,serialized boolean,planned numeric,requested numeric,ordered numeric,received numeric,
  outstanding numeric,physical numeric,reserved numeric,free numeric,field numeric,loaned numeric,installed numeric,
  inspection numeric,damaged numeric,lost numeric,written_off numeric,consumed numeric,collected numeric,overdue numeric,
  needed numeric,covered bigint,expected_depots bigint,next_due timestamptz)
-- A generic plan estimated a single variant and re-aggregated every balance
-- once per SKU. Plan the optional date/depot filters for the actual request.
language plpgsql stable set search_path='' set plan_cache_mode='force_custom_plan' as $$
#variable_conflict use_column
begin
  return query
  with bounds as (
    select coalesce((f->>'to')::timestamptz,'infinity') hi,(f->>'depot_id')::uuid depot
  ), activity as (
    select a.item_id,sum(a.change_consumed) consumed,sum(a.change_collected) collected,sum(a.change_received) received
    from infra.stock_activity(c,f) a group by a.item_id
  ), pos as materialized (
    select p.* from bounds b cross join lateral infra.stock_at(c,b.hi) p
  ), current_balance as (
    select p.item_id,sum(p.quantity) filter(where p.custody='depot' and p.condition='fit') physical,
      sum(p.quantity) filter(where p.custody='field') field,
      sum(p.quantity) filter(where p.custody='installed') installed,
      sum(p.quantity) filter(where p.custody='loan') loaned,
      sum(p.quantity) filter(where p.condition='inspection') inspection,
      sum(p.quantity) filter(where p.condition='damaged') damaged,
      sum(p.quantity) filter(where p.condition='lost') lost,
      sum(p.quantity) filter(where p.condition='written_off') written_off,
      sum(p.quantity) filter(where p.custody='loan' and lh.due_at<least(b.hi,statement_timestamp())) overdue,
      min(lh.due_at) next_due
    from pos p cross join bounds b
      left join infra.stock_movements sm on sm.context_id=c and sm.id=p.held_by
      left join infra.loan_items li on li.context_id=c and li.id=sm.loan_item_id
      left join infra.loans lh on lh.context_id=c and lh.id=li.loan_id
      left join infra.works w on w.context_id=c and w.id=sm.work_id
      left join infra.requests t on t.context_id=c and t.id=sm.request_id
      left join infra.locations l on l.context_id=c and l.id=sm.location_id
    where (b.depot is null or coalesce(p.depot_id,sm.depot_id)=b.depot)
      and (f->>'sector' is null or p.custody='depot' or coalesce(l.sector,w.sector,t.sector)=f->>'sector')
      and (f->>'work_id' is null or p.custody='depot' or sm.work_id=(f->>'work_id')::uuid)
      and (f->>'request_id' is null or p.custody='depot' or sm.request_id=(f->>'request_id')::uuid)
    group by p.item_id
  ), booked as (
    select h.item_id,sum(h.held) reserved
    from bounds b cross join lateral infra.stock_holds(c,b.hi) h
      left join pos p on p.asset_id=h.asset_id and p.custody='depot' and p.condition='fit'
    where (b.depot is null or coalesce(p.depot_id,h.depot_id)=b.depot)
      and (h.asset_id is null or p.depot_id is not null)
    group by h.item_id
  ), needs as (
    select r.item_id,sum(r.quantity) total,
      sum(r.quantity) filter(where r.requested_at is null or r.requested_at>=b.hi) planned,
      sum(r.quantity) filter(where r.requested_at<b.hi) requested
    from infra.requisitions r cross join bounds b
      left join infra.works w on w.context_id=c and w.id=r.work_id
      left join infra.requests t on t.context_id=c and t.id=r.request_id
      left join infra.disciplines d on d.context_id=c and d.id=w.discipline_id
    where r.context_id=c and r.created_at<b.hi
      and (f->>'sector' is null or coalesce(w.sector,t.sector)=f->>'sector')
      and (f->>'mode' is null or w.mode=f->>'mode')
      and (f->>'discipline' is null or d.label=f->>'discipline')
      and (f->>'work_id' is null or r.work_id=(f->>'work_id')::uuid)
      and (f->>'request_id' is null or r.request_id=(f->>'request_id')::uuid)
    group by r.item_id
  ), committed as (
    -- A line linked to a requisition already belongs to its quantity.
    -- An independent order adds its own need, never covers another job.
    select oi.item_id,sum(oi.quantity) ordered,
      sum(oi.quantity) filter(where oi.requisition_id is null) independent
    from infra.order_items oi join infra.orders o on o.context_id=c and o.id=oi.order_id cross join bounds b
      left join infra.works w on w.context_id=c and w.id=o.work_id
      left join infra.requests t on t.context_id=c and t.id=o.request_id
      left join infra.disciplines d on d.context_id=c and d.id=w.discipline_id
    where oi.context_id=c and o.created_at<b.hi
      and (f->>'sector' is null or coalesce(w.sector,t.sector)=f->>'sector')
      and (f->>'mode' is null or w.mode=f->>'mode')
      and (f->>'discipline' is null or d.label=f->>'discipline')
      and (f->>'work_id' is null or o.work_id=(f->>'work_id')::uuid)
      and (f->>'request_id' is null or o.request_id=(f->>'request_id')::uuid)
    group by oi.item_id
  ), delivered as (
    select a.item_id,sum(a.change_received) qty
    from infra.stock_activity(c,(f-'from')-'depot_id') a where a.kind in ('receipt','return') group by a.item_id
  ), coverage as (
    select sc.item_id,count(distinct sc.depot_id) counted
    from infra.stock_counts sc join infra.depots dep on dep.context_id=c and dep.id=sc.depot_id and dep.active cross join bounds b
    where sc.context_id=c and sc.state='approved' and sc.reviewed_at<b.hi
      and (b.depot is null or sc.depot_id=b.depot) group by sc.item_id
  )
  select it.id,it.catalog_id,it.code,k.label,k.category,k.kind,k.unit,k.digits,it.specification,k.serialized,
    coalesce(n.planned,0),coalesce(n.requested,0),coalesce(o.ordered,0),coalesce(a.received,0),
    greatest(coalesce(o.ordered,0)-coalesce(v.qty,0),0),
    coalesce(p.physical,0),coalesce(h.reserved,0),coalesce(p.physical,0)-coalesce(h.reserved,0),
    coalesce(p.field,0),coalesce(p.loaned,0),coalesce(p.installed,0),coalesce(p.inspection,0),
    coalesce(p.damaged,0),coalesce(p.lost,0),coalesce(p.written_off,0),coalesce(a.consumed,0),
    coalesce(a.collected,0),coalesce(p.overdue,0),
    greatest(coalesce(n.total,0)+coalesce(o.independent,0)-coalesce(v.qty,0),0),
    coalesce(cov.counted,0),(select count(*) from infra.depots dep where dep.context_id=c and dep.active
      and (b.depot is null or dep.id=b.depot)),p.next_due
  from infra.items it join infra.item_catalog k on k.context_id=c and k.id=it.catalog_id cross join bounds b
    left join current_balance p on p.item_id=it.id left join booked h on h.item_id=it.id
    left join needs n on n.item_id=it.id left join activity a on a.item_id=it.id
    left join committed o on o.item_id=it.id left join delivered v on v.item_id=it.id
    left join coverage cov on cov.item_id=it.id
  where it.context_id=c and it.created_at<b.hi
    and (f->>'id' is null or it.id=(f->>'id')::uuid)
    and (f->>'item_id' is null or it.id=(f->>'item_id')::uuid)
    and (f->>'asset_id' is null or it.id=(select x.item_id from infra.assets x where x.context_id=c and x.id=(f->>'asset_id')::uuid))
    and (f->>'category' is null or k.category=f->>'category') and (f->>'kind' is null or k.kind=f->>'kind')
    and (f->>'unit' is null or k.unit=f->>'unit')
    and (f->>'serialized' is null or k.serialized=(f->>'serialized')::boolean)
    and (f->>'q' is null or it.code=upper(f->>'q') or concat_ws(' ',it.code,k.label,k.category,it.specification) ilike '%'||(f->>'q')||'%'
      or exists(select from infra.assets x where x.context_id=c and x.item_id=it.id
        and concat_ws(' ',x.code,x.serial,x.meter_type) ilike '%'||(f->>'q')||'%')
      or exists(select from infra.stock_positions pos1 join infra.depots dep on dep.context_id=c and dep.id=pos1.depot_id
        where pos1.context_id=c and pos1.item_id=it.id and pos1.quantity>0 and concat_ws(' ',dep.code,dep.label) ilike '%'||(f->>'q')||'%'));
end $$;
create function infra.stock_summary(c uuid,f jsonb) returns jsonb language sql stable set search_path='' as $$
  with s as materialized (select * from infra.stock_totals(c,f)),
  grouped as (
    select unit,sum(needed) needed,sum(received) received,sum(consumed) consumed,sum(field) field,sum(installed) installed,
      sum(collected) collected,sum(damaged) damaged,sum(loaned) loaned,sum(overdue) overdue,sum(lost) lost,
      sum(physical) physical,sum(reserved) reserved,sum(free) free from s group by unit
  )
  select jsonb_build_object('pending',count(*) filter(where needed>0),'overdue',count(*) filter(where overdue>0),
    'field',count(*) filter(where field+installed+loaned>0),
    'unreviewed',count(*) filter(where covered<expected_depots or expected_depots=0),
    'by_unit',coalesce((select jsonb_agg(grouped order by unit) from grouped),'[]')) from s
$$;

create function infra.stock_page(c uuid,f jsonb,r text[]) returns jsonb
language sql stable set search_path='' as $$
  with bounds as (
    select coalesce((f->>'to')::timestamptz,'infinity') hi,(f->>'depot_id')::uuid depot
  ), entries as materialized (
    select * from infra.stock_totals(c,f) s where case coalesce(f->>'state','all')
      when 'short' then s.needed>0 when 'uncounted' then s.covered<s.expected_depots or s.expected_depots=0
      when 'overdue' then s.overdue>0 when 'field' then s.field+s.installed+s.loaned>0 else true end
  ), page as materialized (
    select * from entries order by (needed>0) desc,(overdue>0) desc,category,label,code,id
      limit least(150,coalesce((f->>'limit')::int,30)) offset coalesce((f->>'offset')::int,0)
  ), pos as materialized (
    select p.* from bounds b cross join lateral infra.stock_at(c,b.hi) p where p.item_id in (select id from page)
  ), reservations as materialized (
    select h.*,a.code asset_code,p.depot_id current_depot_id,d.path pickup,
      (h.asset_id is null or (p.custody='depot' and p.condition='fit')) in_stock,
      (b.hi>=statement_timestamp() and h.held=1 and p.condition='fit' and p.depot_id<>h.depot_id) needs_transfer,
      (b.hi>=statement_timestamp() and h.starts_at<=statement_timestamp() and (h.ends_at is null or h.ends_at>statement_timestamp())
        and (h.asset_id is null or (p.condition='fit' and p.depot_id=h.depot_id))) ready
    from bounds b cross join lateral infra.stock_holds(c,b.hi) h
      left join pos p on p.asset_id=h.asset_id
      left join infra.assets a on a.context_id=c and a.id=h.asset_id
      join infra.stock_paths(c) d on d.id=h.depot_id
    where h.item_id in (select id from page)
      and (b.depot is null or h.depot_id=b.depot or p.depot_id=b.depot)
  ), held as (
    select h.item_id,coalesce(h.current_depot_id,h.depot_id) depot_id,sum(h.held) reserved
    from reservations h where h.in_stock
    group by h.item_id,coalesce(h.current_depot_id,h.depot_id)
  ), available as (
    select p.item_id,p.depot_id,sum(p.quantity) filter(where p.condition='fit') physical,
      sum(p.quantity) filter(where p.condition='inspection') inspection,
      sum(p.quantity) filter(where p.condition='damaged') damaged
    from pos p where p.custody='depot' group by p.item_id,p.depot_id
  ), counted as (
    select sc.item_id,sc.depot_id,max(sc.cutoff) cutoff from infra.stock_counts sc cross join bounds b
      where sc.context_id=c and sc.state='approved' and sc.reviewed_at<b.hi and sc.item_id in (select id from page)
      group by sc.item_id,sc.depot_id
  ), addresses as (
    select p.id,jsonb_agg(jsonb_build_object('depot_id',d.id,'label',path.path,'code',d.code,
      'physical',coalesce(av.physical,0),'reserved',coalesce(h.reserved,0),
      'free',coalesce(av.physical,0)-coalesce(h.reserved,0),'inspection',coalesce(av.inspection,0),
      'damaged',coalesce(av.damaged,0),'counted',sc.cutoff is not null,'cutoff',sc.cutoff)
      order by path.path,d.code) rows
    from page p cross join bounds b join infra.depots d on d.context_id=c and d.active and (b.depot is null or d.id=b.depot)
    join infra.stock_paths(c) path on path.id=d.id
    left join available av on av.item_id=p.id and av.depot_id=d.id
    left join held h on h.item_id=p.id and h.depot_id=d.id
    left join counted sc on sc.item_id=p.id and sc.depot_id=d.id
    where av.item_id is not null or h.item_id is not null or sc.item_id is not null or b.depot is not null
    group by p.id
  ), holds as (
    select item_id,jsonb_agg(to_jsonb(h)-'held'-'item_id' order by starts_at,id) rows from reservations h group by item_id
  )
  select jsonb_build_object('total',(select count(*) from entries),
    'rows',coalesce(jsonb_agg(to_jsonb(p)||jsonb_build_object('addresses',coalesce(ad.rows,'[]'),
      'reservations',coalesce(h.rows,'[]'),'last_photo_id',case when r && array['stock','audit'] then
        (select x.id from infra.files x where x.context_id=c and x.item_id=p.id and x.kind='stock'
          and not x.restricted and x.mime like 'image/%' and x.confirmed_at is not null order by x.created_at desc limit 1) end)
      order by (p.needed>0) desc,(p.overdue>0) desc,p.category,p.label,p.code,p.id),'[]'))
    from page p left join addresses ad on ad.id=p.id left join holds h on h.item_id=p.id
$$;

create function infra.stock_collection(c uuid,f jsonb,r text[]) returns jsonb
language sql stable set search_path='' as $$
  with held as (
    select p.held_by,sum(p.quantity) quantity,p.custody
    from infra.stock_at(c,coalesce((f->>'to')::timestamptz,'infinity')) p where p.held_by is not null
      group by p.held_by,p.custody
  ), rows as (
    select sm.id,p.custody kind,it.id item_id,it.code,k.label,p.quantity,k.unit,
      coalesce(l.sector,w.sector,'A conferir') sector,coalesce(l.label,w.place,'A conferir') place,
      sm.work_id,sm.request_id,sm.location_id,sm.asset_id,asset.code asset_code,li.loan_id,sm.assignment_id,
      case when r && array['stock','audit'] then coalesce(sm.custodian,lh.recipient,owner.display_name) end custodian
    from held p join infra.stock_movements sm on sm.context_id=c and sm.id=p.held_by
      join infra.items it on it.context_id=c and it.id=sm.item_id
      join infra.item_catalog k on k.context_id=c and k.id=it.catalog_id
      left join infra.works w on w.context_id=c and w.id=sm.work_id
      left join public.commission_people owner on owner.id=w.owner_id
      left join infra.requests t on t.context_id=c and t.id=sm.request_id
      left join infra.locations l on l.context_id=c and l.id=coalesce(sm.location_id,w.location_id,t.location_id)
      left join infra.assets asset on asset.context_id=c and asset.id=sm.asset_id
      left join infra.loan_items li on li.context_id=c and li.id=sm.loan_item_id
      left join infra.loans lh on lh.context_id=c and lh.id=li.loan_id
    where (f->>'id' is null or sm.id=(f->>'id')::uuid)
      and (f->>'work_id' is null or sm.work_id=(f->>'work_id')::uuid)
      and (f->>'request_id' is null or sm.request_id=(f->>'request_id')::uuid)
      and (f->>'item_id' is null or sm.item_id=(f->>'item_id')::uuid)
      and (f->>'asset_id' is null or sm.asset_id=(f->>'asset_id')::uuid)
      and (f->>'kind' is null or p.custody=f->>'kind')
  ), list as materialized (
    select * from rows where (f->>'sector' is null or sector=f->>'sector')
      and (f->>'q' is null or concat_ws(' ',code,label,sector,place,asset_code,custodian) ilike '%'||(f->>'q')||'%')
  ), page as (
    select * from list order by sector,place,code,id
      limit least(150,coalesce((f->>'limit')::int,30)) offset coalesce((f->>'offset')::int,0)
  )
  select jsonb_build_object('total',(select count(*) from list),'rows',coalesce(jsonb_agg(page order by sector,place,code,id),'[]')) from page
$$;

create function infra.stock_forecast(c uuid,f jsonb) returns jsonb
language plpgsql stable set search_path='' as $$
declare
  source_id uuid:=coalesce((f->>'source')::uuid,c); item uuid:=(f->>'item_id')::uuid; historic uuid;
  margin numeric:=coalesce((f->>'margin')::numeric,0); early numeric:=(f->>'early_percent')::numeric;
  lead integer:=coalesce((f->>'lead_days')::integer,0); due_on date:=(f->>'due')::date;
  lo timestamptz:=coalesce((f->>'from')::timestamptz,'-infinity'); hi timestamptz:=coalesce((f->>'to')::timestamptz,'infinity');
  request jsonb; stock record; scale_factor numeric; order_total numeric;
  peak numeric; moved numeric; applied numeric; recovered numeric; lost numeric; wanted numeric; needed numeric; purchase numeric;
begin
  perform infra.require(infra.authorize(source_id) && array['coord','stock','cost','audit']
    and exists(select from infra.contexts x join infra.contexts y on y.project_id=x.project_id and y.org_id=x.org_id
      where x.id=c and y.id=source_id),'Confira a edição de referência e o acesso à projeção.');
  perform infra.require(margin between 0 and 10000 and lead between 0 and 3650 and (early is null or early between 0 and 100)
    and lo<hi,'Confira a margem, a antecedência e o período de análise.');
  select * into stock from infra.stock_totals(c,jsonb_build_object('item_id',item));
  perform infra.require(item is not null and stock.id is not null,'Escolha uma variante deste ciclo.');
  select i.id into historic from infra.items i join infra.item_catalog k on k.context_id=source_id and k.id=i.catalog_id
    where i.context_id=source_id and i.code=stock.code and i.specification=stock.specification and k.unit=stock.unit
      and k.serialized=stock.serialized and k.kind=stock.kind;
  perform infra.require(historic is not null,'Variante ou unidade sem correspondência na edição histórica.');
  request:=jsonb_build_object('item_id',historic,'to',hi,'mode',f->>'mode','discipline',f->>'discipline','sector',f->>'sector');
  with data as (
    select x.*,sum(x.change_held) over(order by x.ordered_at,x.id rows unbounded preceding) as held
      from infra.stock_activity(source_id,request) x
  )
  select coalesce(sum(x.quantity) filter(where x.ordered_at>=lo),0),
    coalesce(sum(x.change_consumed) filter(where x.ordered_at>=lo),0),
    coalesce(sum(x.change_collected) filter(where x.ordered_at>=lo),0),
    coalesce(sum(x.change_lost) filter(where x.ordered_at>=lo),0),
    greatest(coalesce(max(x.held) filter(where x.ordered_at>=lo),0),
      coalesce(sum(x.change_held) filter(where x.ordered_at<lo),0))
    into moved,applied,recovered,lost,peak from data x;
  select coalesce(sum(s.outstanding),0) into order_total from infra.line_supply(c) s
    join infra.orders o on o.context_id=c and o.id=s.order_id
    where s.item_id=item and o.due<=due_on and o.due>=infra.today();
  scale_factor:=power(10::numeric,stock.digits::numeric);
  wanted:=coalesce((f->>'demand')::numeric,greatest(0,case when stock.kind='consumable' then applied+lost
    else greatest(peak,applied+lost) end));
  perform infra.stock_quantity(wanted,stock.digits,true);
  needed:=ceil(wanted*(1+margin/100)*scale_factor)/scale_factor;
  purchase:=greatest(0,needed-stock.free-order_total);
  return jsonb_build_object('item_id',item,'code',stock.code,'label',stock.label,'unit',stock.unit,'source',source_id,
    'physical',stock.physical,'held',stock.reserved,'free',stock.free,'firm',order_total,
    'applied',applied,'recovered',recovered,'lost',lost,'moved',moved,'peak',peak,
    'demand',wanted,'margin',margin,'required',needed,'buy',purchase,'early',ceil(purchase*early/100*scale_factor)/scale_factor,
    'lead_days',lead,'quote_by',due_on-lead,'coverage_complete',stock.expected_depots>0 and stock.covered=stock.expected_depots);
end $$;

create function infra.stock_read(c uuid,a text,f jsonb,r text[]) returns jsonb
language plpgsql stable set search_path='' as $$
declare
  i uuid:=(f->>'id')::uuid; sku uuid:=(f->>'item_id')::uuid; addr uuid:=(f->>'depot_id')::uuid;
  asset uuid:=(f->>'asset_id')::uuid; work uuid:=(f->>'work_id')::uuid; req uuid:=(f->>'request_id')::uuid;
  take integer:=least(150,coalesce((f->>'limit')::integer,30)); skip integer:=coalesce((f->>'offset')::integer,0);
  query_text text:='%'||(f->>'q')||'%'; state_filter text:=f->>'state';
  lo timestamptz:=coalesce((f->>'from')::timestamptz,'-infinity');
  hi timestamptz:=coalesce((f->>'to')::timestamptz,'infinity');
begin
  perform infra.require(r && array['stock','adjust','coord','cost','technical','audit'],'Consulta restrita a materiais.');
  perform infra.require(lo<hi,'Confira as datas da consulta.');
  if a='stock' then return infra.stock_page(c,f,r);
  elsif a='stock_summary' then return infra.stock_summary(c,f);
  elsif a in ('loan','loans') then return infra.loan_read(c,a,f,r);
  elsif a='collection' then
    perform infra.require(r && array['stock','coord','audit'],'Recolhimento restrito.');
    return infra.stock_collection(c,f,r);
  elsif a='forecast' then
    perform infra.require(r && array['stock','coord','cost','audit'],'Planejamento restrito.');
    return infra.stock_forecast(c,f);
  elsif a='depots' then
    return (
      with totals as (
        select depot_id,count(distinct item_id) covered from infra.stock_counts
        where context_id=c and state='approved' group by depot_id
      ), rows as materialized (
        select d.id,d.code,d.label,d.kind,d.parent_id,d.owner_id,p.display_name owner,
          d.access_rule,d.active,d.version,path.path,coalesce(x.covered,0) covered,
          x.covered>0 is true counted,(select count(*) from infra.items where context_id=c and active) expected
        from infra.depots d join infra.stock_paths(c) path on path.id=d.id
          join public.commission_people p on p.id=d.owner_id left join totals x on x.depot_id=d.id
        where d.context_id=c and (i is null or d.id=i)
          and (f->>'active' is null or d.active=(f->>'active')::boolean)
          and (query_text is null or concat_ws(' ',d.code,path.path,p.display_name) ilike query_text)
      ), page as (select * from rows order by active desc,path,code limit take offset skip)
      select jsonb_build_object('total',(select count(*) from rows),'rows',coalesce(jsonb_agg(page order by active desc,path,code),'[]')) from page
    );
  elsif a='assets' then
    return (
      with free as (select * from infra.free_assets(c,coalesce((f->>'from')::timestamptz,now()),hi)),
      rows as materialized (
        select x.id,x.item_id,x.code,k.label,it.specification,x.serial,x.condition,x.custody,x.depot_id,p.path depot,
          x.location_id,x.version,x.meter_type,x.capacity,x.capacity_unit,free.id is not null available,
          case when 'cost'=any(r) then x.value end value,
          case when r && array['stock','audit'] then (select fi.id from infra.files fi where fi.context_id=c and fi.asset_id=x.id
            and fi.kind='stock' and fi.confirmed_at is not null and not fi.restricted and fi.mime like 'image/%'
            order by fi.created_at desc limit 1) end last_photo_id
        from infra.assets x join infra.items it on it.context_id=c and it.id=x.item_id
          join infra.item_catalog k on k.context_id=c and k.id=it.catalog_id
          left join infra.stock_paths(c) p on p.id=x.depot_id left join free on free.id=x.id
        where x.context_id=c and (i is null or x.id=i) and (sku is null or x.item_id=sku)
          and (addr is null or x.depot_id=addr) and (f->>'meter_type' is null or x.meter_type=f->>'meter_type')
          and (f->>'available' is null or (free.id is not null)=(f->>'available')::boolean)
          and (query_text is null or concat_ws(' ',x.code,x.serial,k.label,it.code,x.meter_type,p.path) ilike query_text)
      ), page as (select * from rows order by available desc,code limit take offset skip)
      select jsonb_build_object('total',(select count(*) from rows),'rows',coalesce(jsonb_agg(page order by available desc,code),'[]')) from page
    );
  elsif a='counts' then
    perform infra.require(r && array['stock','adjust','audit','coord'],'Revisão de inventário restrita.');
    return (
      with rows as materialized (
        select sc.id,sc.item_id,k.label,k.unit,it.code,sc.depot_id,d.label depot,sc.counted,sc.expected,sc.difference,
          sc.cutoff,sc.reason,sc.state,sc.version,sc.review_reason,sc.reviewed_at,
          case when 'cost'=any(r) then sc.value end value
        from infra.stock_counts sc join infra.depots d on d.context_id=c and d.id=sc.depot_id
          join infra.items it on it.context_id=c and it.id=sc.item_id
          join infra.item_catalog k on k.context_id=c and k.id=it.catalog_id
        where sc.context_id=c and (i is null or sc.id=i) and (sku is null or sc.item_id=sku)
          and (addr is null or sc.depot_id=addr) and (state_filter is null or sc.state=state_filter)
          and sc.cutoff>=lo and sc.cutoff<hi
          and (query_text is null or concat_ws(' ',k.label,it.code,d.label) ilike query_text)
      ), page as (select * from rows order by (state='pending') desc,cutoff desc,id limit take offset skip)
      select jsonb_build_object('total',(select count(*) from rows),'rows',coalesce(jsonb_agg(page order by (state='pending') desc,cutoff desc,id),'[]')) from page
    );
  elsif a='requisitions' then
    return (
      with supply as (
        select requisition_id,sum(quantity) ordered,sum(received) received from infra.line_supply(c) group by requisition_id
      ), rows as materialized (
        select x.id,x.item_id,k.label,it.code,k.unit,x.quantity,x.phase,x.needed_on,x.reason,x.work_id,x.request_id,
          w.title work,coalesce(b.ordered,0) ordered,coalesce(b.received,0) received,
          x.quantity-coalesce(b.received,0) outstanding,x.version
        from infra.requisitions x join infra.items it on it.context_id=c and it.id=x.item_id
          join infra.item_catalog k on k.context_id=c and k.id=it.catalog_id
          left join infra.works w on w.context_id=c and w.id=x.work_id left join supply b on b.requisition_id=x.id
        where x.context_id=c and (i is null or x.id=i) and (sku is null or x.item_id=sku)
          and (work is null or x.work_id=work) and (req is null or x.request_id=req)
          and (f->>'phase' is null or x.phase=f->>'phase')
          and (query_text is null or concat_ws(' ',k.label,w.title,it.code) ilike query_text)
      ), page as (select * from rows order by (outstanding>0) desc,needed_on,id limit take offset skip)
      select jsonb_build_object('total',(select count(*) from rows),'rows',coalesce(jsonb_agg(page order by (outstanding>0) desc,needed_on,id),'[]')) from page
    );
  elsif a='movements' then
    return (
      with rows as materialized (
        select m.id,m.item_id,k.label,it.code,k.unit,m.quantity,m.kind,m.asset_id,pat.code asset_code,
          m.depot_id,src.label depot,m.destination_id,dest.label destination,m.work_id,m.request_id,m.location_id,
          case when r && array['stock','audit'] or m.kind not in ('loan','return_loan') then m.reason end reason,
          case when r && array['stock','audit','cost'] then m.document end document,
          case when r && array['stock','audit'] then li.loan_id end loan_id,
          person.nome_exibicao author,m.at,m.prior,m.condition,m.reversed_id,m.source_id,
          m.kind in ('consume','transfer','condition','field')
          and (m.asset_id is null or not exists(
            select from infra.reservations h where h.context_id=c and h.asset_id=m.asset_id
              and h.released_at is null and h.ends_at>statement_timestamp()))
          and not exists(
            select from infra.stock_movements later where later.context_id=c and (later.reversed_id=m.id or later.source_id=m.id)
          ) reversible,
          totals.basis,totals.basis_partial
        from infra.stock_movements m join infra.contexts x on x.id=c
          left join lateral (
            select sum(coalesce(leg.basis,stock.value)) basis,
              bool_or(coalesce(leg.basis,stock.value) is null)
                and bool_or(coalesce(leg.basis,stock.value) is not null) basis_partial
            from infra.movement_parts leg
              left join infra.stock_lots stock on m.kind='carry_in' and stock.context_id=c and stock.id=leg.lot_id
            where 'cost'=any(r) and leg.context_id=c and leg.movement_id=m.id
          ) totals on true
          join infra.items it on it.context_id=c and it.id=m.item_id
          join infra.item_catalog k on k.context_id=c and k.id=it.catalog_id
          left join infra.depots src on src.context_id=c and src.id=m.depot_id
          left join infra.depots dest on dest.context_id=c and dest.id=m.destination_id
          left join infra.assets pat on pat.context_id=c and pat.id=m.asset_id
          left join infra.loan_items li on li.context_id=c and li.id=m.loan_item_id
          left join public.org_members person on person.org_id=x.org_id and person.user_id=m.author
          left join infra.locations loc on loc.context_id=c and loc.id=m.location_id
          left join infra.works w on w.context_id=c and w.id=m.work_id
          left join infra.requests t on t.context_id=c and t.id=m.request_id
        where m.context_id=c and (i is null or m.id=i) and (sku is null or m.item_id=sku)
          and (addr is null or m.depot_id=addr or m.destination_id=addr) and (asset is null or m.asset_id=asset)
          and (work is null or m.work_id=work) and (req is null or m.request_id=req)
          and (f->>'loan_id' is null or (r && array['stock','audit'] and li.loan_id=(f->>'loan_id')::uuid))
          and (f->>'kind' is null or m.kind=f->>'kind') and m.at>=lo and m.at<hi
          and (f->>'sector' is null or coalesce(loc.sector,w.sector,t.sector)=f->>'sector')
          and (query_text is null or concat_ws(' ',k.label,it.code,src.label,dest.label,pat.code) ilike query_text)
      ), page as (select * from rows order by at desc,id limit take offset skip)
      select jsonb_build_object('total',(select count(*) from rows),'rows',coalesce(jsonb_agg(page order by at desc,id),'[]')) from page
    );
  end if;
  raise exception 'Consulta de estoque indisponível.';
end $$;
select infra.seal();
