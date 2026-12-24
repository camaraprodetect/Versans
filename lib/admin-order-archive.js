'use strict';
const crypto = require('node:crypto');
const KEEP = 'VS-318818';
// Snapshot cutoff: do not archive orders arriving after this cleanup request.
const CUTOFF = Date.parse('2026-12-24T18:37:29Z');
const PREFIX = 'admin_order_archive:';
const DONE = 'admin_test_order_archive_20261224_vs318818';
const fail = (message, status=409) => Object.assign(new Error(message), {status});
function createOrderArchive(database) {
  const pg = database.backend === 'postgres';
  async function query(tx, sql, args=[]) {
    if (pg) { let n=0; return (await tx._query(sql.replace(/\?/g,()=>'$'+(++n)),args)).rows; }
    return tx.db.prepare(sql).all(...args);
  }
  async function preview(tx=database) {
    const done = await tx.getSchemaMeta(DONE);
    if (done) return {done:true,keep:KEEP,orders:[]};
    if (!await tx.getOrderByRef(KEEP) || await tx.getSchemaMeta(PREFIX+KEEP)) throw fail('protected_order_not_found');
    const orders = await query(tx, `SELECT o.order_ref,o.status,o.amount_agorot,o.created_at FROM orders o
      WHERE o.order_ref<>? AND o.created_at<=? AND NOT EXISTS (SELECT 1 FROM schema_meta m WHERE m.key='admin_order_archive:' || o.order_ref)
      ORDER BY o.id LIMIT 2001`, [KEEP,CUTOFF]);
    if (orders.length>2000) throw fail('archive_batch_too_large');
    const normalized = orders.map(o=>({ref:o.order_ref,status:o.status,amountAgorot:Number(o.amount_agorot),createdAt:Number(o.created_at)}));
    const digest = crypto.createHash('sha256').update(JSON.stringify(normalized)).digest('hex');
    return {done:false,keep:KEEP,orders:normalized,digest,cutoff:CUTOFF};
  }
  async function archive(digest, actorId) {
    if (typeof digest!=='string'||! /^[a-f0-9]{64}$/.test(digest)) throw fail('invalid_archive_confirmation',400);
    return database.transaction(async tx=>{
      // Serialize this one-time operation on PostgreSQL. SQLite uses BEGIN IMMEDIATE.
      if (pg) await tx._query('SELECT pg_advisory_xact_lock($1)',[763202612]);
      const snapshot = await preview(tx);
      if (snapshot.done) throw fail('archive_already_done');
      if (!snapshot.orders.length || snapshot.digest!==digest) throw fail('archive_preview_changed');
      const metadata = JSON.stringify({at:Date.now(),actorId:Number(actorId)||null,reason:'test_orders_admin_only'});
      for (const row of snapshot.orders) {
        if (row.ref===KEEP) throw fail('protected_order');
        await tx.setSchemaMeta(PREFIX+row.ref, metadata);
      }
      await tx.setSchemaMeta(DONE,JSON.stringify({count:snapshot.orders.length,at:Date.now(),actorId:Number(actorId)||null}));
      return {count:snapshot.orders.length,keep:KEEP};
    });
  }
  return {preview,archive};
}
module.exports={createOrderArchive,KEEP,CUTOFF};
