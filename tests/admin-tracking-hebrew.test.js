'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const path = require('node:path');
const source = fs.readFileSync(path.join(__dirname, '../assets/admin.js'), 'utf8');
const segment = source.slice(source.indexOf('  function translateTrackingText('), source.indexOf('  function orderFulfillmentRowClass('));
function make(tag, cls, value) { return {tag, textContent: value == null ? '' : String(value), children: [], append(...nodes) { this.children.push(...nodes); }}; }
const ctx = {make, text: (v, f) => v == null || v === '' ? f : String(v)};
vm.createContext(ctx); vm.runInContext(segment, ctx);
test('Alibaba events from screenshot translated', () => {
  const expected = {
    LINE_DELIVER_MAINLINE_SUCCESS: 'החבילה הועברה לקו השילוח הבינלאומי', LINE_RECEIVE_SUCCESS: 'החבילה התקבלה במערך השילוח', CENTER_DISPATCH: 'החבילה נשלחה ממרכז המיון', CENTER_OUTBOUND_SUCCESS: 'החבילה יצאה מהמחסן', CENTER_CHARGE_CONFIRM_SUCCESS: 'חיוב המשלוח אושר', LINE_ORDER_CONFIRM_SUCCESS: 'הזמנת השילוח אושרה', PAY_ONLINE: 'התשלום בוצע', '服务商回传面单': 'חברת השילוח העבירה את תווית המשלוח'
  };
  for (const [raw, he] of Object.entries(expected)) assert.equal(ctx.translateTrackingText(raw), he);
});
test('handoff number only taken from explicit carrier event', () => {
  const raw = '包裹重新安排转运,转【CHEETAH】:【CN26120700144925】, 面单尺寸【A4】';
  const result = ctx.trackingHandoffFromText(raw);
  assert.equal(result.carrier, 'CHEETAH'); assert.equal(result.number, 'CN26120700144925');
  assert.match(ctx.translateTrackingText(raw), /CHEETAH.*CN26120700144925/);
  assert.equal(ctx.trackingHandoffFromText('【CHEETAH】:【CN26120700144925】'), null);
  assert.equal(ctx.trackingHandoffPanel({history:[]}), null);
  assert.match(ctx.trackingHandoffPanel({history:[{description:raw}]}).children[1].textContent, /CN26120700144925/);
});
test('locations and shared carrier statuses', () => {
  assert.equal(ctx.translateTrackingLocation('香港,CN'), 'הונג קונג, סין');
  assert.equal(ctx.translateTrackingLocation('东莞市, CN'), 'דונגגוואן, סין');
  assert.equal(ctx.translateTrackingLocation('Unknown town, IL'), 'Unknown town, ישראל');
  assert.equal(ctx.translateTrackingText('Success'), 'סנכרון הצליח');
  assert.equal(ctx.translateTrackingText('Package not delivered'), 'המסירה לא הושלמה');
  assert.equal(ctx.translateTrackingText('Delivered'), 'החבילה נמסרה');
});
test('unrecognized event never gets an invented delivery status; original accessible', () => {
  const result = ctx.trackingTextNode('strong', 'UNKNOWN_CARRIER_EVENT');
  assert.equal(result.children[0].textContent, 'עדכון מחברת השילוח (טרם תורגם)');
  assert.equal(result.children[1].children[1].textContent, 'UNKNOWN_CARRIER_EVENT');
  const translated = ctx.trackingTextNode('strong','LINE_RECEIVE_SUCCESS');
  assert.equal(translated.title,'LINE_RECEIVE_SUCCESS');
});
