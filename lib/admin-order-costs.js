'use strict';

// Internal costs are separate from payment, receipt and expense ledgers.
// Persist integer agorot; null means unknown and zero is a recorded cost.
const PREFIX = 'admin_order_cost:';
const { dashboardOrderPredicate } = require('./admin-dashboard-orders');
const visible = "NOT EXISTS (SELECT 1 FROM schema_meta a WHERE a.key='admin_order_archive:' || o.order_ref)";
const failure = (message,status=400) => Object.assign(new Error(message),{status});
const dateFormat = new Intl.DateTimeFormat('en-CA',{timeZone:'Asia/Jerusalem',year:'numeric',month:'2-digit',day:'2-digit'});
function parseCost(raw) {
  if (typeof raw !== 'string' || !/^(0|[1-9]\d{0,7})$/.test(raw)) return null;
  const cost=Number(raw);
  return Number.isSafeInteger(cost) ? cost : null;
}
// Cost paid by VerSans, not the delivery fee charged to the customer.
// All values are integer agorot and apply once per order, even on free shipping.
const SHIPPING_COSTS = Object.freeze({home:4130,pickup:2360});
function shippingCostAgorot(rawCustomer) {
  let customer;
  try { customer=typeof rawCustomer==='string'?JSON.parse(rawCustomer):rawCustomer; }
  catch (_) { return null; }
  const method=customer && customer.shippingMethod;
  return method==='home'||method==='pickup'?SHIPPING_COSTS[method]:null;
}
function costBreakdown(row,cost) {
  const shipping=shippingCostAgorot(row.customer_json);
  const revenue=Number(row.amount_agorot);
  return {
    internalCostAgorot:cost,
    internalShippingCostAgorot:shipping,
    internalProfitAgorot:cost===null||shipping===null?null:revenue-cost-shipping
  };
}
function createOrderCosts(database) {
  const pg=database.backend==='postgres';
  async function query(sql,args=[]) {
    if(pg){let n=0;return (await database._query(sql.replace(/\?/g,()=>'$'+(++n)),args)).rows;}
    return database.db.prepare(sql).all(...args);
  }
  async function get(ref) {
    return parseCost(await database.getSchemaMeta(PREFIX+ref));
  }
  async function save(ref,cost) {
    if(typeof ref!=='string'||!ref||ref.length>200)throw failure('invalid_order_ref');
    if(cost!==null&&(!Number.isSafeInteger(cost)||cost<0||cost>99999999))throw failure('invalid_order_cost');
    const rows=await query("SELECT o.order_ref FROM orders o WHERE o.order_ref=? AND o.status='paid' AND o.currency='ILS' AND "+visible,[ref]);
    if(!rows.length)throw failure('paid_order_required',404);
    await database.setSchemaMeta(PREFIX+ref,cost===null?'':String(cost));
    return cost;
  }
  async function getBreakdown(row) {
    return costBreakdown(row,await get(row.order_ref));
  }
  async function report(since) {
    const args=since==null?[]:[since];
    const filter=since==null?'':' AND COALESCE(o.paid_at,o.created_at)>=?';
    // Recalculate on read using the historical checkout shippingMethod. No
    // migration, no mutation of payments or expenses, and no double deduction.
    const rows=await query("SELECT o.amount_agorot,o.customer_json,COALESCE(o.paid_at,o.created_at) AS paid_time,cost_meta.value AS cost FROM orders o LEFT JOIN schema_meta cost_meta ON cost_meta.key='admin_order_cost:' || o.order_ref WHERE o.status='paid' AND o.currency='ILS' AND "+dashboardOrderPredicate+filter,args);
    function summary() {
      return {orders:0,covered:0,revenueAgorot:0,costAgorot:0,shippingCostAgorot:0,profitAgorot:0,
        shippingKnown:0,totalShippingCostAgorot:0,missingPurchaseCosts:0,missingShippingMethods:0};
    }
    const totals=summary(),days=new Map();
    for(const row of rows){
      const date=dateFormat.format(new Date(Number(row.paid_time)));
      if(!days.has(date)) days.set(date,{date,...summary()});
      const day=days.get(date),cost=parseCost(row.cost);
      const breakdown=costBreakdown(row,cost),shipping=breakdown.internalShippingCostAgorot;
      const revenue=Number(row.amount_agorot);
      for(const target of [day,totals]){
        target.orders++;
        if(cost===null)target.missingPurchaseCosts++;
        if(shipping===null)target.missingShippingMethods++;
        else {target.shippingKnown++;target.totalShippingCostAgorot+=shipping;}
        // Unknown acquisition cost or delivery method must not inflate profit.
        if(breakdown.internalProfitAgorot===null)continue;
        target.covered++;target.revenueAgorot+=revenue;target.costAgorot+=cost;
        target.shippingCostAgorot+=shipping;target.profitAgorot+=breakdown.internalProfitAgorot;
      }
    }
    totals.daily=Array.from(days.values()).sort((a,b)=>a.date.localeCompare(b.date));
    return totals;
  }
  return {get,save,getBreakdown,report};
}
module.exports={createOrderCosts,costBreakdown,shippingCostAgorot};
