-- Dedicated private schema. A second import must never replace a running database.
create schema itsm;
revoke all on schema itsm from public;
alter default privileges in schema itsm revoke all on tables from public;

create table itsm.state (
  singleton boolean primary key default true check (singleton),
  version bigint not null default 1,
  properties jsonb not null default '{}',
  source_sha256 text not null,
  imported_at timestamptz not null default now()
);
create table itsm.collections (
  name text primary key,
  headers jsonb not null check (jsonb_typeof(headers) = 'array'),
  imported_rows integer not null
);
create table itsm.records (
  collection text not null references itsm.collections(name),
  position integer not null check (position > 0),
  fields jsonb not null check (jsonb_typeof(fields) = 'object'),
  primary key (collection, position)
) partition by list (collection);

create table itsm.tickets partition of itsm.records for values in ('Tickets');
create table itsm.repair_history partition of itsm.records for values in ('Repair_History');
create table itsm.followups partition of itsm.records for values in ('Ticket_Followups');
create table itsm.assets partition of itsm.records for values in ('Semi-Expendable');
create table itsm.audit_trail partition of itsm.records for values in ('Audit_Trail');
create table itsm.maintenance_history partition of itsm.records for values in ('Maintenance_Form_History');
create table itsm.gpmp partition of itsm.records for values in ('GPMP_Master_Record');
create table itsm.archive partition of itsm.records for values in ('Semi-Expendable_Backup_20260917_104223', 'Maintenance_Forms');
create table itsm.maintenance partition of itsm.records default;
create index on itsm.tickets ((fields->>'ID'));
create index on itsm.assets ((fields->>'Property_No'));
create index on itsm.maintenance (collection, (fields->>'Record_ID'));
create index on itsm.maintenance_history ((fields->>'Record_ID'));
revoke all on all tables in schema itsm from public;

-- BEGIN ATLAS TABLES
create table itsm.atlas_import (
  singleton boolean primary key default true check (singleton),
  source_sha256 text not null,
  imported_rows integer not null,
  imported_at timestamptz not null default now()
);
create table itsm.atlas_entries (
  ordinal integer primary key check (ordinal > 0),
  source_id text,
  payload jsonb not null check (jsonb_typeof(payload) = 'object')
);
create index atlas_entries_source_id_idx on itsm.atlas_entries(source_id);
create table itsm.atlas_sequences (
  kind text not null,
  year text not null,
  last_number integer not null,
  primary key (kind,year)
);
create table itsm.atlas_user_state (
  account text primary key,
  state jsonb not null check (jsonb_typeof(state) = 'object'),
  updated_at timestamptz not null default now()
);
revoke all on itsm.atlas_import, itsm.atlas_entries, itsm.atlas_sequences, itsm.atlas_user_state from public;
-- END ATLAS TABLES
