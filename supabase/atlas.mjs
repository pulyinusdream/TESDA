import {transaction} from './db.mjs';

export function createAtlasApi(db, verifySession) {
  let tail = Promise.resolve();
  async function handle(request) {
    const token = String(request.repair_session_token || '');
    if (!token || !(await verifySession(token))) {
      return {status:'error',message:'Sign in to ITSM to access ATLAS.'};
    }
    const action = String(request.action || '');
    if (action === 'get_state') {
      const account=token.split(':')[0];
      const row=(await db.query('select state from itsm.atlas_user_state where account=$1',[account])).rows[0];
      return {status:'success',state:row?.state || null};
    }
    if (action === 'save_state') {
      const state=request.state;
      if (!state || typeof state!=='object' || Array.isArray(state) ||
          !state.drafts || typeof state.drafts!=='object' || Array.isArray(state.drafts) ||
          !Array.isArray(state.registry) || !state.birthdays ||
          typeof state.birthdays!=='object' || Array.isArray(state.birthdays) ||
          JSON.stringify(state).length>250000) {
        return {status:'error',message:'Invalid ATLAS settings.'};
      }
      const account=token.split(':')[0];
      await db.query('insert into itsm.atlas_user_state(account,state) values ($1,$2::jsonb) '+
        'on conflict(account) do update set state=excluded.state, updated_at=now()',
        [account,JSON.stringify(state)]);
      return {status:'success'};
    }
    if (action === 'get_entries') {
      const rows = (await db.query('select payload from itsm.atlas_entries order by ordinal')).rows;
      return {status:'success',entries:rows.map(row=>row.payload)};
    }
    if (action === 'add_entry') {
      const entry = request.entry;
      if (!entry || typeof entry !== 'object' || Array.isArray(entry) ||
          !['string','number'].includes(typeof entry.id) || !String(entry.id).trim() ||
          typeof entry.type !== 'string' || !entry.type.trim() ||
          typeof entry.date !== 'string' || !/^\d{4}-\d{2}-\d{2}/.test(entry.date)) {
        return {status:'error',message:'Invalid ATLAS entry.'};
      }
      return transaction(db,async tx=>{
        await tx.query('select singleton from itsm.atlas_import where singleton for update');
        const id=String(entry.id);
        const prior=(await tx.query('select ordinal from itsm.atlas_entries where source_id=$1 order by ordinal limit 1',[id])).rows[0];
        if (prior) await tx.query('update itsm.atlas_entries set payload=$1::jsonb where ordinal=$2',[JSON.stringify(entry),prior.ordinal]);
        else await tx.query('insert into itsm.atlas_entries (ordinal,source_id,payload) values '+
          '((select coalesce(max(ordinal),0)+1 from itsm.atlas_entries),$1,$2::jsonb)',[id,JSON.stringify(entry)]);
        return {status:'success'};
      });
    }
    if (action === 'delete_entry') {
      const id=String(request.id || '').trim();
      if (!id) return {status:'error',message:'Entry ID is required.'};
      return transaction(db,async tx=>{
        await tx.query('select singleton from itsm.atlas_import where singleton for update');
        await tx.query('delete from itsm.atlas_entries where source_id=$1',[id]);
        return {status:'success'};
      });
    }
    if (action === 'generate_ob' || action === 'generate_tt') {
      const date=String(request.date || '');
      if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) return {status:'error',message:'Valid date is required.'};
      const type=action === 'generate_ob' ? 'OB' : 'TT';
      const year=date.slice(0,4);
      return transaction(db,async tx=>{
        await tx.query('select singleton from itsm.atlas_import where singleton for update');
        const field=type==='OB'?'obNumber':'tripTicketNo';
        const values=(await tx.query('select payload->>$1 as value from itsm.atlas_entries',[field])).rows;
        const pattern=new RegExp('^'+type+year+'-\\d{2}-(\\d+)$');
        let max=0;
        for (const row of values) {
          const match=String(row.value||'').match(pattern);
          if (match) max=Math.max(max,Number(match[1]));
        }
        const state=(await tx.query('select last_number from itsm.atlas_sequences where kind=$1 and year=$2',[type,year])).rows[0];
        const next=Math.max(max,Number(state?.last_number)||0)+1;
        await tx.query('insert into itsm.atlas_sequences(kind,year,last_number) values ($1,$2,$3) '+
          'on conflict (kind,year) do update set last_number=excluded.last_number',[type,year,next]);
        return {status:'success',sequence:type+date.slice(0,7)+'-'+String(next).padStart(3,'0')};
      });
    }
    return {status:'error',message:'Unsupported ATLAS action.'};
  }
  return request=>{
    const job=tail.then(()=>handle(request));
    tail=job.catch(()=>{});
    return job;
  };
}
