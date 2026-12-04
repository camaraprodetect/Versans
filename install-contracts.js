'use strict';
// Run from the repository root after copying this patch into it.
const fs=require('node:fs'),path=require('node:path');const root=__dirname;
const server=path.join(root,'server.js'),admin=path.join(root,'admin.html');
let s=fs.readFileSync(server,'utf8'),a=fs.readFileSync(admin,'utf8');
const marker='// VERSANS_PRIVATE_CONTRACTS_V1';
if(!s.includes(marker)){
 const anchor='    if (await creatorRoutes(req,res,pathname,parsed.searchParams)) return;';
 if(s.split(anchor).length!==2)throw Error('Server integration anchor missing or duplicated. No files changed.');
 const init='const server = http.createServer(async (req, res) => {';
 if(s.split(init).length!==2)throw Error('HTTP server anchor missing or duplicated. No files changed.');
 s=s.replace(init,`${marker}\nconst privateContracts = require('./lib/contracts').createContracts({ database, getAdminUser });\n${init}`).replace(anchor,`    if (await privateContracts(req,res,pathname)) return;\n${anchor}`);
}
if(!a.includes('href="/admin/contracts"')){
 const anchor=/<a\s+href="\/admin\/creators"[^>]*>[\s\S]*?<\/a>/;
 if(!anchor.test(a))throw Error('Admin navigation anchor missing. No files changed.');
 a=a.replace(anchor,m=>m+'\n        <a href="/admin/contracts" data-admin-page="contracts"><span class="admin-nav__icon">▧</span><span>חוזים</span></a>');
}
// Check server syntax without loading application or touching the live DB.
new (require('node:vm').Script)(s,{filename:'server.js'});
fs.writeFileSync(server,s);fs.writeFileSync(admin,a);console.log('Contracts integration installed. No existing catalog, payments or Google Sheets files were changed.');
