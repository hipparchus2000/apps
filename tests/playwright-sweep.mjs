// Playwright functional sweep (npm i playwright-core; uses ~/.cache/ms-playwright chromium).
// Usage: node tests/playwright-sweep.mjs [apps,games,store,...]  ONLY=file1,file2 to subset.
// load every app, click every visible control,
// fill inputs, flip selects/checkboxes, record JS errors per action.
let chromium;
try { ({ chromium } = await import('playwright-core')); }
catch { ({ chromium } = await import(process.env.HOME + '/workspace/playwright-apps/node_modules/playwright-core/index.mjs')); }
import http from 'http'; import fs from 'fs'; import path from 'path';
const ROOT = new URL('..', import.meta.url).pathname.replace(/\/$/,'');
const dirs = process.argv[2] ? process.argv[2].split(',') : ['apps','games','LenaOffice','composer','store','office'];
let files = [];
for (const d of dirs) {
  const walk = p => fs.readdirSync(p,{withFileTypes:true}).forEach(e=>{
    const f = path.join(p,e.name);
    if (e.isDirectory()) { if(!/node_modules/.test(f)) walk(f); }
    else if (e.name.endsWith('.html')) files.push(path.relative(ROOT,f));
  });
  if (fs.existsSync(path.join(ROOT,d))) walk(path.join(ROOT,d));
}
files.sort(); if(process.env.ONLY) files=files.filter(f=>process.env.ONLY.split(',').includes(f));
const mime={'.html':'text/html','.js':'text/javascript','.json':'application/json','.css':'text/css','.png':'image/png','.svg':'image/svg+xml','.txt':'text/plain','.md':'text/plain'};
const server=http.createServer((req,res)=>{
  const p=path.join(ROOT,decodeURIComponent(req.url.split('?')[0]));
  if(!p.startsWith(ROOT)||!fs.existsSync(p)||fs.statSync(p).isDirectory()){res.writeHead(404);return res.end();}
  res.writeHead(200,{'Content-Type':mime[path.extname(p)]||'application/octet-stream'});
  fs.createReadStream(p).pipe(res);
});
await new Promise(r=>server.listen(0,'127.0.0.1',r));
const base=`http://127.0.0.1:${server.address().port}`;
const browser=await chromium.launch({executablePath:process.env.HOME+'/.cache/ms-playwright/chromium-1260/chrome-linux64/chrome',args:['--no-sandbox']});
const results=[];
async function runOne(file){
  const ctx=await browser.newContext({viewport:{width:1280,height:900},acceptDownloads:true});
  const page=await ctx.newPage();
  const errs=[]; let phase='load';
  page.on('pageerror',e=>errs.push({phase,msg:String(e).slice(0,300)}));
  page.on('console',m=>{if(m.type()==='error')errs.push({phase,msg:'console: '+m.text().slice(0,300)});});
  page.on('response',r=>{if(r.status()>=400)errs.push({phase,msg:'HTTP '+r.status()+' '+r.url()});});
  page.on('requestfailed',r=>errs.push({phase,msg:'REQFAIL '+r.url()+' '+(r.failure()?.errorText||'')}));
  page.on('dialog',d=>d.dismiss().catch(()=>{}));
  page.on('download',d=>d.cancel().catch(()=>{}));
  let actions=0, title='';
  try{
    await page.goto(`${base}/${file}`,{waitUntil:'load',timeout:15000});
    await page.waitForTimeout(250);
    title=await page.title();
    // fill text-like inputs
    phase='fill-inputs';
    const inputs=await page.$$('input:not([type=hidden]):not([type=file]):not([type=checkbox]):not([type=radio]):not([type=button]):not([type=submit]), textarea');
    for(const el of inputs.slice(0,40)){
      try{ const t=await el.evaluate(e=>e.type||e.tagName);
        const v=t==='number'||t==='range'?'5':t==='date'?'2026-12-24':t==='time'?'12:30':t==='color'?'#336699':t==='email'?'a@b.co':'Test 123';
        await el.fill(v,{timeout:800}); actions++;
        await el.evaluate(e=>{e.dispatchEvent(new Event('input',{bubbles:true}));e.dispatchEvent(new Event('change',{bubbles:true}));});
      }catch{}
    }
    phase='selects-checkboxes';
    for(const el of (await page.$$('select')).slice(0,20)){
      try{ const n=await el.evaluate(e=>e.options.length);
        if(n>1){await el.selectOption({index:1},{timeout:800});actions++;}
      }catch{}
    }
    for(const el of (await page.$$('input[type=checkbox],input[type=radio]')).slice(0,20)){
      try{await el.click({timeout:800,force:true});actions++;}catch{}
    }
    // click every visible button-like control, re-querying as DOM changes
    const seen=new Set();
    for(let round=0;round<2;round++){
      const btns=await page.$$('button, [role=button], input[type=button], input[type=submit], .tab, [data-tab]');
      let clicked=0;
      for(const b of btns){
        try{
          const info=await b.evaluate(e=>({t:(e.innerText||e.value||e.id||e.className||'').toString().trim().slice(0,60),vis:!!(e.offsetWidth||e.offsetHeight),dis:e.disabled}));
          if(!info.vis||info.dis) continue;
          const key=round+':'+info.t; if(seen.has(key)) continue; seen.add(key);
          phase='click:'+info.t;
          await b.click({timeout:1000}); actions++; clicked++;
          await page.waitForTimeout(30);
          if(!page.url().includes(file)){ await page.goto(`${base}/${file}`,{waitUntil:'load',timeout:10000}).catch(()=>{}); await page.waitForTimeout(300); }
        }catch(e){ if(/Timeout/.test(String(e))) continue; }
      }
      if(!clicked) break;
    }
    phase='keys';
    await page.keyboard.press('Tab'); await page.keyboard.type('hello');
    await page.keyboard.press('Enter'); await page.waitForTimeout(200);
    // canvas click (games/draw)
    phase='canvas';
    for(const c of (await page.$$('canvas')).slice(0,3)){
      try{const bb=await c.boundingBox(); if(bb){await page.mouse.click(bb.x+bb.width/2,bb.y+bb.height/2);actions++;}}catch{}
    }
    await page.waitForTimeout(300);
  }catch(e){ errs.push({phase,msg:'HARNESS: '+String(e).slice(0,200)}); }
  // dedupe errors
  const uniq=[...new Map(errs.map(e=>[e.phase+e.msg,e])).values()];
  results.push({file,title,actions,errors:uniq});
  console.log(`${uniq.length?'FAIL':'ok  '} ${file} actions=${actions} errors=${uniq.length}`);
  for(const e of uniq.slice(0,6)) console.log(`     [${e.phase}] ${e.msg}`);
  await ctx.close();
}
const queue=[...files];
await Promise.all(Array.from({length:4},async()=>{while(queue.length)await runOne(queue.shift());}));
results.sort((a,b)=>a.file.localeCompare(b.file));
await browser.close(); server.close();
fs.writeFileSync(new URL('./playwright-results.json', import.meta.url).pathname,JSON.stringify(results,null,1));
const bad=results.filter(r=>r.errors.length);
console.log(`\nTOTAL ${results.length} apps, ${results.reduce((a,r)=>a+r.actions,0)} actions, ${bad.length} apps with errors`);
