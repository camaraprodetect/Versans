'use strict';
// Loaded by test subprocesses only. No outbound delivery or production bypass.
const fs=require('node:fs'),path=require('node:path');
const realFetch=global.fetch;
global.fetch=async function(url,opts){if(String(url)==='https://api.resend.com/emails'){
  const payload=JSON.parse(opts.body);fs.appendFileSync(path.join(process.env.VERSANS_DATA_DIR,'mfa-test-mail.jsonl'),JSON.stringify(payload)+'\n');return new Response(JSON.stringify({id:'test-mail'}),{status:200});
}return realFetch(url,opts);};
