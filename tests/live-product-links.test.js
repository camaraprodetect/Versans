// VS_SITE_ONLY_V1
'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict');
const permissions=require('../lib/employee-access');
test('private supplier links remain restricted to catalog editors',()=>{
 const viewer={role:'staff',permissions:['products.view']},editor={role:'staff',permissions:['products.edit']};
 assert.equal(permissions.PAGE_KEYS['product-links'],'products.edit');
 for(const verb of ['GET','PUT']){assert.equal(permissions.allowed(viewer,'/api/admin/product-links',verb),false);assert.equal(permissions.allowed(editor,'/api/admin/product-links',verb),true);}
 assert.equal(permissions.allowed(editor,'/api/admin/product-links','POST'),false);
});
