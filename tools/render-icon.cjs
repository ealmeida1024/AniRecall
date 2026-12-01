// Renders public/brand/mark.svg to a 1024 px PNG for `tauri icon`.
const {chromium}=require('playwright-core');const fs=require('node:fs');const path=require('node:path');
(async()=>{const b=await chromium.launch({executablePath:'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe'});
const p=await b.newPage({viewport:{width:1024,height:1024}});
const svg=fs.readFileSync(path.resolve('public/brand/mark.svg'),'utf8');
await p.setContent(`<html><body style="margin:0;background:transparent">${svg.replace('<svg ','<svg width="1024" height="1024" ')}</body></html>`);
await p.screenshot({path:process.argv[2]||'app-icon.png',omitBackground:true,clip:{x:0,y:0,width:1024,height:1024}});await b.close();})();
