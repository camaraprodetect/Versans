'use strict';
const crypto = require('node:crypto');
const PREFIX = 'admin_order_archive:';
const DONE = 'admin_test_order_archive_under_10_v1';
const OLD_DONE = 'admin_test_order_archive_20261215';
const THRESHOLD = 1000; // strictly less than 10 ILS
const fail = (message,status=409)=>Object.assign(new Error(message),{status});
function createOrderArchive(database){
  const pg=database.backend==='postgres';
  async function query(tx,sql,args=[]){
    if(pg){let n=0;return (await tx._query(sql.replace(/\?/g,()=>'$'+(++n)),args)).rows;}
    return tx.db.prepare(sql).all(...args);
  }
  async function preview(tx=database,lock=false){
    if(await tx.getSchemaMeta(DONE))return {done:true,orders:[],thresholdAgorot:THRESHOLD};
    const orders=await query(tx,`SELECT o.order_ref,o.status,o.amount_agorot,o.created_at FROM orders o
      WHERE o.currency='ILS' AND o.amount_agorot<? AND NOT EXISTS (SELECT 1 FROM schema_meta m WHERE m.key='admin_order_archive:' || o.order_ref)
      ORDER BY o.id`+(pg&&lock?" FOR UPDATE OF o":""),[THRESHOLD]);
    const normalized=orders.map(o=>({ref:o.order_ref,status:o.status,amountAgorot:Number(o.amount_agorot),createdAt:Number(o.created_at)}));
    const digest=crypto.createHash('sha256').update(JSON.stringify(normalized)).digest('hex');
    return {done:false,orders:normalized,digest,thresholdAgorot:THRESHOLD};
  }
  async function archive(digest,actorId){
    if(typeof digest!=='string'||! /^[a-f0-9]{64}$/.test(digest))throw fail('invalid_archive_confirmation',400);
    return database.transaction(async tx=>{
      if(pg)await tx._query('SELECT pg_advisory_xact_lock($1)',[763202612]);
      const snapshot=await preview(tx,true);
      if(snapshot.done)throw fail('archive_already_done');
      if(!snapshot.orders.length||snapshot.digest!==digest)throw fail('archive_preview_changed');
      const at=Date.now(),actor=Number(actorId)||null;
      const metadata=JSON.stringify({at,actorId:actor,reason:'under_10_ils_admin_only'});
      for(const row of snapshot.orders)await tx.setSchemaMeta(PREFIX+row.ref,metadata);
      const done=JSON.stringify({count:snapshot.orders.length,at,actorId:actor});
      await tx.setSchemaMeta(DONE,done);
      // Prevent an older version of the button becoming available again.
      if(!await tx.getSchemaMeta(OLD_DONE))await tx.setSchemaMeta(OLD_DONE,done);
      return {count:snapshot.orders.length,thresholdAgorot:THRESHOLD};
    });
  }
  return {preview,archive};
}
module.exports={createOrderArchive,THRESHOLD};
