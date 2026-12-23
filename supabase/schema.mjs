import {readFileSync} from 'node:fs';

export const schemaSql = readFileSync(new URL('./schema.sql',import.meta.url),'utf8');
const begin = '-- BEGIN ATLAS TABLES';
const end = '-- END ATLAS TABLES';
const start = schemaSql.indexOf(begin);
const finish = schemaSql.indexOf(end);
if (start < 0 || finish < start || schemaSql.indexOf(begin,start+begin.length) !== -1) {
  throw new Error('ATLAS section missing from schema.sql');
}
export const atlasSql = schemaSql.slice(start+begin.length,finish);
