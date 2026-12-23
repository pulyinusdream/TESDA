import {readFileSync} from 'node:fs';
import {join} from 'node:path';
import {isDeepStrictEqual} from 'node:util';
import {connect, staging, readRows, encodeRow, writeRows, transaction} from './db.mjs';
import {schemaSql, atlasSql} from './schema.mjs';

export async function migrate(db, snapshot) {
  const {sheets, sha256} = snapshot;
  const names = new Set(sheets.map(s => s.name));
  if (!/^[a-f0-9]{64}$/.test(sha256) || names.size !== sheets.length || names.size !== 23 ||
    !['Tickets','Audit_Trail','Semi-Expendable','Maintenance_Form_History','Repair_History',
      'IT_Daily_Monitoring','IT_Weekly_Monitoring','IT_Monthly_Monitoring','IT_Annual_Monitoring',
      'GPMP_Master_Record','Ticket_Followups'].every(name => names.has(name))) {
    throw new Error('Source does not match the expected ITSM workbook.');
  }
  return transaction(db, async db => {
    const schemaExists = (await db.query("select to_regnamespace('itsm') is not null as present")).rows[0].present;
    if (schemaExists) {
      const core = ['state','collections','records','tickets','repair_history','followups',
        'assets','audit_trail','maintenance_history','gpmp','archive','maintenance'].sort();
      const expected = [...core,'atlas_import','atlas_entries','atlas_sequences','atlas_user_state'].sort();
      const tables = (await db.query("select tablename from pg_tables where schemaname='itsm'"))
        .rows.map(row => row.tablename).sort();
      if (!tables.length) {
        const sql = schemaSql.replace(/^create schema itsm;\s*/m, '');
        await db.exec(sql);
      } else if (isDeepStrictEqual(tables,core)) {
        await db.exec(atlasSql);
      } else if (!isDeepStrictEqual(tables, expected)) {
        throw new Error('Existing itsm schema differs from schema.sql.');
      }
      const shape = await db.query(
        "select table_name, column_name, data_type from information_schema.columns " +
        "where table_schema='itsm' and table_name in ('state','collections','records')"
      );
      const required = ['state.version:bigint','state.properties:jsonb','state.source_sha256:text',
        'collections.name:text','collections.headers:jsonb','records.collection:text',
        'records.position:integer','records.fields:jsonb'];
      const actual = new Set(shape.rows.map(row => row.table_name+'.'+row.column_name+':'+row.data_type));
      if (!required.every(item => actual.has(item))) throw new Error('Existing itsm columns differ from schema.sql.');
      for (const table of ['state','collections','records']) {
        if ((await db.query('select exists(select 1 from itsm.'+table+') as populated')).rows[0].populated) {
          throw new Error('Existing itsm schema contains data. Import refused.');
        }
      }
    } else {
      await db.exec(schemaSql);
    }
    await db.query('insert into itsm.state (source_sha256) values ($1)', [sha256]);
    let total = 0, forms = 0;
    for (const {name,rows} of sheets) {
      const noHeader = name.startsWith('Semi-Expendable_Backup_');
      if (!noHeader && rows[0]?.[0] !== 1) throw new Error('Missing headers in ' + name);
      const headers = noHeader ? [] : rows[0][1];
      const data = noHeader ? rows : rows.slice(1);
      const formIndex = headers.indexOf('Form_Data');
      if (formIndex >= 0) {
        for (const [position,values] of data) {
          if (!values[formIndex]) continue;
          try { JSON.parse(values[formIndex]); forms++; }
          catch { throw new Error('Invalid Form_Data in ' + name + ' row ' + position); }
        }
      }
      await db.query('insert into itsm.collections values ($1,$2::jsonb,$3)',[name, JSON.stringify(headers), data.length]);
      await writeRows(db, data.map(([pos,values]) => encodeRow(name, headers, pos, values)));
      total += data.length;
    }
    const restored = await readRows(db);
    for (const {name,rows} of sheets) {
      const actual = restored.get(name);
      if (actual.filter(Boolean).length !== rows.length) throw new Error('Count mismatch in ' + name);
      for (const [position,values] of rows) {
        if (!isDeepStrictEqual(actual[position-1],values)) throw new Error('Mismatch in ' + name + ' row ' + position);
      }
    }
    return {collections:restored.size, records:total, validFormPayloads:forms};
  });
}

if (import.meta.main) {
  const preview = process.argv.includes('--preview');
  let db;
  try {
    const snapshot = JSON.parse(readFileSync(join(staging, 'snapshot.json'), 'utf8'));
    db = await connect(preview);
    console.log(preview ? 'Local PostgreSQL preview' : 'Supabase PostgreSQL', await migrate(db, snapshot));
  } catch (e) {
    const safeMessage = /^(Existing itsm|Missing ITSM_|Source does not match|Invalid Form_Data|Missing headers)/;
    console.error(safeMessage.test(e.message) ? e.message :
      e.code || 'Check database access and the snapshot.');
    process.exitCode = 1;
  } finally {
    await db?.close();
  }
}
