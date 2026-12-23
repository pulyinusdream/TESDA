import {createRequire} from 'node:module';
const require=createRequire(import.meta.url);
const {chromium}=require('C:/Users/USER/.cache/codex-runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright');
const browser=await chromium.launch({channel:'msedge',headless:true});
try {
  const page=await browser.newPage();
  const errors=[];
  page.on('pageerror',e=>errors.push(e.message.slice(0,120)));
  const response=await page.goto('http://127.0.0.1:4173/Systems%20Main%20Folder/Systems/ATLAS.html');
  await page.waitForTimeout(1500);
  const endpoint=await page.evaluate(()=>GOOGLE_SCRIPT_URL);
  console.log(JSON.stringify({status:response.status(),endpoint,errors:errors.slice(0,3)}));
  if (response.status()!==200 || endpoint!=='/api/atlas' || errors.length) process.exitCode=1;
} finally {
  await browser.close();
}
