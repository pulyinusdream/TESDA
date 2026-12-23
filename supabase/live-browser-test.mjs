import {createRequire} from 'node:module';

const password=process.env.ITSM_IT_TEST_PASSWORD;
if (!password) throw new Error('Set ITSM_IT_TEST_PASSWORD for the live read test.');
const require=createRequire(import.meta.url);
const {chromium}=require('C:/Users/USER/.cache/codex-runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright');
const browser=await chromium.launch({channel:'msedge',headless:true});
const page=await browser.newPage();
const base='http://127.0.0.1:4173';
const pageErrors=[];
const apiErrors=[];
page.on('pageerror',error=>pageErrors.push(error.message.slice(0,140)));
page.on('response',response=>{
  if (response.url().startsWith(base) && response.status()>=400) {
    apiErrors.push({path:new URL(response.url()).pathname,status:response.status()});
  }
});
try {
  await page.goto(base+'/?portal=it',{waitUntil:'domcontentloaded'});
  await page.fill('#login-user','it');
  await page.fill('#login-pass',password);
  await page.click('#login-btn');
  await page.waitForURL('**/it.html*',{timeout:20000});
  await page.waitForFunction(()=>window.currentUser?.role==='IT Personnel',{timeout:20000});
  const result=await page.evaluate(async()=>{
    const calls={};
    const full=await api.getBootstrap({profile:'full',silent:true});
    calls.bootstrap={success:full.success,tickets:full.tickets.length,assets:full.assets.length,
      maintenance:full.maintenance.length};
    for (const [name,action] of [
      ['dashboard','getDashboard'],['audit','getAuditTrail'],
      ['history','getRepairHistory'],['monitoring','getITMaintenanceMonitoring']
    ]) {
      const data=await api.getSilent(action,'fresh=true');
      calls[name]={success:data?.success===true || Array.isArray(data)};
    }
    const session=JSON.parse(sessionStorage.getItem('itsm_repair_session')||'null');
    const response=await fetch('/api/atlas',{
      method:'POST',headers:{'Content-Type':'application/json'},
      body:JSON.stringify({action:'get_entries',repair_session_token:session?.token})
    });
    const atlas=await response.json();
    calls.atlas={success:atlas.status==='success',entries:atlas.entries?.length||0};
    return calls;
  });
  console.log(JSON.stringify({result,pageErrors,apiErrors}));
  if (!result.bootstrap.success || result.bootstrap.tickets<30 ||
      result.bootstrap.assets<250 || result.bootstrap.maintenance<100 ||
      !result.dashboard.success || !result.audit.success || !result.history.success ||
      !result.monitoring.success || !result.atlas.success || result.atlas.entries<2000 ||
      pageErrors.length || apiErrors.length) process.exitCode=1;
} catch(error) {
  const loginError=await page.locator('#error-message').textContent().catch(()=>null);
  console.error(JSON.stringify({failed:error.name,loginError:loginError?.trim().slice(0,120),pageErrors,apiErrors}));
  process.exitCode=1;
} finally {
  await browser.close();
}
