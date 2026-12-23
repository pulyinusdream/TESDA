import {encodeRow, writeRows} from './db.mjs';

// Code.gs addresses sheets by 1-based coordinates. Each request gets a private
// copy of the row lists. Cell changes replace rows, never mutate the shared cache.
class Sheet {
  constructor(name, rows) {
    this.name = name;
    this.rows = rows.slice();
    this.changed = new Set();
    this.width = rows.reduce((n,row) => Math.max(n,row.length),0);
  }
  getName() { return this.name; }
  getLastRow() { return this.rows.length; }
  getLastColumn() { return this.width; }
  getMaxRows() { return Math.max(1000,this.getLastRow()); }
  getMaxColumns() { return Math.max(26,this.width); }
  getRange(r,c,h=1,w=1) { return new Range(this,r,c,h,w); }
  getDataRange() { return this.getRange(1,1,this.rows.length,this.width); }
  appendRow(values) { this.getRange(this.rows.length+1,1,1,values.length).setValues([values]); return this; }
  deleteRow(r) {
    if (r < 2 || r > this.rows.length) throw new Error('Invalid row');
    this.rows.splice(r-1,1);
    for (let i=r; i<=this.rows.length+1; i++) this.changed.add(i);
  }
  getFilter() { return null; }
}

class Range {
  constructor(sheet,r,c,h,w) {
    if (![r,c,h,w].every(Number.isSafeInteger) || r<1 || c<1 || h<0 || w<0 || c+w>2049 || r>sheet.rows.length+1) {
      throw new Error('Invalid data range');
    }
    Object.assign(this,{sheet,r,c,h,w});
  }
  getRow() { return this.r; }
  getValues() {
    return Array.from({length:this.h}, (_,i) => {
      const row = this.sheet.rows[this.r-1+i];
      return Array.from({length:this.w}, (_,j) => row?.[this.c-1+j] ?? '');
    });
  }
  getDisplayValues() { return this.getValues().map(row=>row.map(String)); }
  getFormulas() { return this.getValues().map(row=>row.map(()=>'')); }
  clearContent() { return this.setValues(Array.from({length:this.h},()=>Array(this.w).fill(''))); }
  setValue(value) { return this.setValues([[value]]); }
  setValues(matrix) {
    if (matrix.length !== this.h || matrix.some(row => row.length !== this.w)) throw new Error('Invalid row width');
    matrix.forEach((cells,i) => {
      const pos = this.r+i;
      const row = [...(this.sheet.rows[pos-1] || [])];
      while (row.length < this.c-1) row.push('');
      cells.forEach((value,j) => {
        row[this.c-1+j] = value instanceof Date ? value.toISOString() : value ?? '';
      });
      this.sheet.rows[pos-1] = row;
      this.sheet.width = Math.max(this.sheet.width,row.length);
      this.sheet.changed.add(pos);
    });
    return this;
  }
  createTextFinder(text) {
    const range = this;
    return {
      matchEntireCell(value) { this.entire = value; return this; },
      matchCase(value) { this.exact = value; return this; },
      findNext() { return this.findAll()[0] ?? null; },
      findAll() {
        const normalize = v => this.exact ? String(v) : String(v).toLowerCase();
        const target = normalize(text);
        const matches = [];
        range.getValues().forEach((row,i)=>row.forEach((v,j)=>{
          if (this.entire ? normalize(v) === target : normalize(v).includes(target)) {
            matches.push(range.sheet.getRange(range.r+i, range.c+j));
          }
        }));
        return matches;
      }
    };
  }
}

// Spreadsheet formatting and preallocation have no persistent PostgreSQL equivalent.
for (const method of ['setBackground','setFontColor','setFontWeight','setHorizontalAlignment',
  'setVerticalAlignment','setNumberFormat','setWrapStrategy','createFilter']) {
  Range.prototype[method] = function () { return this; };
}
for (const method of ['setColumnWidth','setFrozenRows','setRowHeight','setRowHeights',
  'setTabColor','insertColumnsAfter','insertRowsAfter']) {
  Sheet.prototype[method] = function () { return this; };
}

export class Workbook {
  constructor(rows) {
    this.tables = new Map(Array.from(rows, ([name,values])=>[name,new Sheet(name,values)]));
  }
  getSheetByName(name) { return this.tables.get(name) ?? null; }
  insertSheet(name) {
    if (this.tables.has(name)) throw new Error('Collection already exists');
    const table = new Sheet(name,[]);
    this.tables.set(name,table);
    return table;
  }
  async persist(db, existing) {
    const upserts = [];
    const deletes = [];
    const next = new Map(existing);
    for (const [name,sheet] of this.tables) {
      if (!sheet.changed.size) continue;
      const headers = sheet.rows[0];
      if (sheet.changed.has(1)) {
        await db.query('insert into itsm.collections values ($1,$2::jsonb,0) on conflict (name) do update set headers=excluded.headers',
          [name,JSON.stringify(headers)]);
        // Named fields depend on the header mapping, including formerly blank columns.
        sheet.rows.forEach((_,i) => sheet.changed.add(i+1));
      }
      for (const pos of sheet.changed) {
        if (pos === 1) continue;
        const values = sheet.rows[pos-1];
        if (values) upserts.push(encodeRow(name,headers,pos,values));
        else deletes.push({collection:name, position:pos});
      }
      next.set(name,sheet.rows);
    }
    // Batch deletions instead of one remote query per removed row.
    // The engine must call persist inside its existing transaction.
    for (let i = 0; i < deletes.length; i += 100) {
      await db.query(
        'delete from itsm.records as r using jsonb_to_recordset($1::jsonb) as d(collection text, position integer) where r.collection=d.collection and r.position=d.position',
        [JSON.stringify(deletes.slice(i, i + 100))]);
    }
    await writeRows(db,upserts);
    return next;
  }
}



