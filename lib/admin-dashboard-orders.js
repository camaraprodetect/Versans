'use strict';

// The operational dashboard excludes test transactions under 10 ILS, including
// historical records, without modifying orders, HYP payments or financial ledgers.
// Keep the predicate shared with the acquisition-cost/profit report.
const visibleOrder = "o.amount_agorot >= 1000 OR o.currency <> 'ILS'";
const dashboardOrderPredicate = "(" + visibleOrder + ") AND NOT EXISTS (SELECT 1 FROM schema_meta m WHERE m.key='admin_order_archive:' || o.order_ref)";

function createDashboardOrders(database) {
  async function query(sql, args = []) {
    if (database.backend === 'postgres') {
      let index = 0;
      return (await database._query(sql.replace(/\?/g, () => '$' + (++index)), args)).rows;
    }
    return database.db.prepare(sql).all(...args);
  }
  function filters(status, since) {
    const clauses = [dashboardOrderPredicate], args = [];
    if (status !== 'all') {
      clauses.push('o.status=?');
      args.push(status);
    }
    if (since != null) {
      clauses.push('COALESCE(o.paid_at,o.created_at)>=?');
      args.push(since);
    }
    return { where: clauses.join(' AND '), args };
  }
  const columns = 'o.id,o.order_ref,o.user_id,o.customer_email,o.customer_phone,o.amount_agorot,o.currency,o.items_json,o.status,o.created_at,o.paid_at,o.updated_at';
  const orderBy = 'ORDER BY COALESCE(o.paid_at,o.created_at) DESC,o.id DESC';
  async function listOrdersForAnalytics(status = 'paid', since = null) {
    const { where, args } = filters(status, since);
    return query('SELECT ' + columns + ' FROM orders o WHERE ' + where + ' ' + orderBy, args);
  }
  async function listAdminOrders({status = 'paid', since = null, limit = 50, offset = 0} = {}) {
    const { where, args } = filters(status, since);
    return query('SELECT ' + columns + ',o.customer_json,o.guest_visitor_id,o.guest_username,u.name AS user_name,u.email AS user_email FROM orders o LEFT JOIN users u ON u.id=o.user_id WHERE ' + where + ' ' + orderBy + ' LIMIT ? OFFSET ?', [...args,limit,offset]);
  }
  async function countAdminOrders({status = 'paid', since = null} = {}) {
    const { where, args } = filters(status, since);
    const rows = await query('SELECT COUNT(*) AS count FROM orders o WHERE ' + where, args);
    return Number(rows[0].count);
  }
  async function adminUserCounts() {
    const rows = await query("SELECT (SELECT COUNT(*) FROM users) AS registered_users,(SELECT COUNT(DISTINCT o.user_id) FROM orders o WHERE o.status='paid' AND o.user_id IS NOT NULL AND " + dashboardOrderPredicate + ") AS paying_customers");
    return {registeredUsers:Number(rows[0].registered_users),payingCustomers:Number(rows[0].paying_customers)};
  }
  return {listOrdersForAnalytics,listAdminOrders,countAdminOrders,adminUserCounts};
}

module.exports={createDashboardOrders,dashboardOrderPredicate};
