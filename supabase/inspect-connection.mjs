import {connect} from './db.mjs';

let db;
try {
  db = await connect();
  const schema = (await db.query("select to_regnamespace('itsm') is not null as present")).rows[0].present;
  const names = schema
    ? (await db.query("select tablename from pg_tables where schemaname='itsm' order by tablename"))
      .rows.map(row => row.tablename)
    : [];
  const rows = names.length && (await db.query("select count(*)::int as count from itsm.records")).rows[0].count;
  const changed = names.length ? (await db.query(
    "select c.name, count(r.position)::int - c.imported_rows as added " +
    "from itsm.collections c left join itsm.records r on r.collection=c.name " +
    "group by c.name,c.imported_rows having count(r.position) <> c.imported_rows"
  )).rows : [];
  const atlas = names.includes('atlas_entries')
    ? (await db.query('select count(*)::int as count from itsm.atlas_entries')).rows[0].count
    : 0;
  console.log(JSON.stringify({connected:true, schema, tables:names, records:rows || 0, atlas, changed}));
} catch (error) {
  console.log(JSON.stringify({connected:false, code:error.code || error.name}));
  process.exitCode = 1;
} finally {
  await db?.close();
}
