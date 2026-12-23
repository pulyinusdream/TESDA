const base = 'http://127.0.0.1:4173';
const page = await fetch(base+'/');
const login = await page.text();
if (page.status !== 200 || !login.includes('login-user')) throw new Error('Login page unavailable');
const res = await fetch(base+'/api/itsm',{
  method:'POST',
  headers:{Origin:base,'Content-Type':'application/json'},
  body:JSON.stringify({action:'getDashboard',payload:{}})
});
const api = await res.json();
if (res.status !== 200 || api.code !== 'repair_session_required') throw new Error('Authentication guard failed');
const atlasPage=await fetch(base+'/Systems%20Main%20Folder/Systems/ATLAS.html');
const atlasHtml=await atlasPage.text();
if (atlasPage.status!==200 || !atlasHtml.includes('const GOOGLE_SCRIPT_URL = "/api/atlas"')) {
  throw new Error('ATLAS page is not using Supabase server');
}
const atlasResponse=await fetch(base+'/api/atlas',{
  method:'POST',headers:{Origin:base,'Content-Type':'application/json'},
  body:JSON.stringify({action:'get_entries'})
});
const atlas=await atlasResponse.json();
if (atlas.status!=='error' || atlasResponse.status!==200) throw new Error('ATLAS auth guard failed');
console.log(JSON.stringify({portal:page.status,api:res.status,authGuard:true,atlasPage:atlasPage.status,atlasGuard:true}));
