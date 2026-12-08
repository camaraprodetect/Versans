'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const os=require('node:os');
const path=require('node:path');
const {createDatabase}=require('../lib/database');
const {createAdminTools}=require('../lib/admin-tools');

test('PDF report data includes income, expenses and combined reports with precise date, summaries and demo exclusion',async()=>{
  const dir=fs.mkdtempSync(path.join(os.tmpdir(),'versans-finance-export-'));
  let db;
  try {
    db=createDatabase({sqlitePath:path.join(dir,'report.sqlite'),databaseUrl:''});await db.init();
    const manager={list:()=>[]};const reports=createAdminTools(db,manager);
    const userId=await db.insertUser('עובד','report@example.com','hash',Date.now());
    for(const [ref,amount,date,paid] of [
      ['VS-REPORT-1',20000,'2026-10-20T21:30:00Z',true],
      ['VS-REPORT-2',15000,'2026-10-21T21:30:00Z',true],
      ['VS-DEMO-REPORT',90000,'2026-10-20T21:30:00Z',true],
      ['VS-PENDING-REPORT',30000,'2026-10-20T21:30:00Z',false]]){
      const time=Date.parse(date);
      const id=await db.insertPendingOrder({orderRef:ref,userId,customerEmail:'report@example.com',customerPhone:null,amountAgorot:amount,currency:'ILS',itemsJson:'[]',createdAt:time,updatedAt:time});
      if(paid)await db.markOrderPaid(time,id);
    }
    const expense={category:'אריזות',expenseDate:'2026-10-21',employeeUserId:userId,employeeName:'עובד',createdAt:Date.now()};
    await db.createAdminExpense({...expense,description:'קופסה',amountAgorot:6000,maorAgorot:4000,galAgorot:2000,requestId:'b0000000-0000-4000-8000-000000000001'});
    await db.createAdminExpense({...expense,description:'קופסה נוספת',amountAgorot:4500,maorAgorot:1000,galAgorot:3500,requestId:'b0000000-0000-4000-8000-000000000002'});
    let data=await reports.report({type:'income',from:'2026-10-21',to:'2026-10-21'});
    assert.equal(data.type,'income');assert.equal(data.rows.length,1);
    assert.equal(data.rows[0].order,'VS-REPORT-1','Israel local date is used, not UTC date');
    assert.equal(data.summary.length,3);
    assert.deepEqual(data.summary.map(x=>Number(x.value.replace(/[^0-9.-]/g,''))),[200,0,200]);
    assert.equal(data.rows.some(x=>String(x.order).includes('DEMO')),false);
    data=await reports.report({type:'expenses',from:'2026-10-21',to:'2026-10-21'});
    assert.equal(data.rows.length,2);assert.equal(data.totalCount,2);
    assert.ok(data.columns.some(x=>x.key==='maor'));
    assert.ok(data.columns.some(x=>x.key==='employee'));
    assert.ok(data.summary.some(x=>x.label.includes('מאזן')));
    data=await reports.report({type:'finance',from:'2026-10-21',to:'2026-10-21'});
    assert.equal(data.rows.length,3);assert.equal(data.totalCount,3);
    assert.equal(data.rows.filter(x=>x.kind==='הכנסה').length,1);
    assert.equal(data.rows.filter(x=>x.kind==='הוצאה').length,2);
    assert.ok(data.summary.some(x=>x.label.includes('יתרה')));
    data=await reports.report({type:'finance',from:'2026-10-21',to:'2026-10-21',limit:'2'});
    assert.equal(data.rows.length,2);assert.equal(data.truncated,true);
    assert.equal(data.totalCount,3);
    await assert.rejects(reports.report({type:'finance',from:'2026-10-22',to:'2026-10-21'}),/invalid_date_range/);
  } finally{if(db)await db.close();fs.rmSync(dir,{recursive:true,force:true});}
});


test('report detail limit applies to confirmed refunds before pagination; totals cover all matching rows',async()=>{
  const dir=fs.mkdtempSync(path.join(os.tmpdir(),'versans-finance-refund-report-'));
  let db;
  try {
    db=createDatabase({sqlitePath:path.join(dir,'report.sqlite'),databaseUrl:''});await db.init();
    const ledger=require('../lib/finance-ledger').createFinanceLedger(db);await ledger.init();
    const reports=createAdminTools(db,{list:()=>[]},ledger);
    const t=Date.parse('2026-10-21T12:00:00Z');
    const insert=db.db.prepare("INSERT INTO admin_order_refunds(order_ref,amount_agorot,status,actor_name,created_at,confirmed_at,cancelled_at,request_id) VALUES(?,?,?,?,?,?,?,?)");
    insert.run('VS-REFUND-OLD',2500,'confirmed','Test',t-100000,t+1000,null,'confirmed-old');
    insert.run('VS-REFUND-NEW',5000,'confirmed','Test',t-200000,t+2000,null,'confirmed-new');
    // Recent pending/cancelled records must not consume PDF detail capacity.
    for(let i=0;i<5;i++)insert.run('VS-PENDING-'+i,9999,'pending','Test',t+3000+i,null,null,'pending-'+i);
    insert.run('VS-CANCELLED',9999,'confirmed','Test',t+4000,t+5000,t+6000,'cancelled');
    const r=await reports.report({type:'income',from:'2026-10-21',to:'2026-10-21',limit:'1'});
    assert.equal(r.rows.length,1);assert.equal(r.totalCount,2);assert.equal(r.truncated,true);
    assert.equal(r.rows[0].order,'VS-REFUND-NEW');
    assert.deepEqual(r.summary.map(x=>Number(x.value.replace(/[^0-9.-]/g,''))),[0,75,-75]);
    const all=await reports.report({type:'income',from:'2026-10-21',to:'2026-10-21',limit:'10'});
    assert.deepEqual(all.rows.map(x=>x.order),['VS-REFUND-NEW','VS-REFUND-OLD']);
    const ordinary=await ledger.refundList({from:'2026-10-21',to:'2026-10-21'});assert.equal(ordinary.rows.length,8);
  }finally{if(db)await db.close();fs.rmSync(dir,{recursive:true,force:true});}
});
