const assert = require('node:assert/strict');
const {spawn} = require('node:child_process');
const {chromium} = require('playwright-core');
const origin = 'http://127.0.0.1:1434';
const server = spawn(process.execPath,['node_modules/vite/bin/vite.js','preview','--host','127.0.0.1','--port','1434'],{cwd:'.',stdio:'ignore',windowsHide:true});
const media=(type,id,name,genres=[])=>({id,title:{romaji:name},type,genres,format:type==='MANGA'?'MANGA':'TV',status:'FINISHED',popularity:10,episodes:type==='ANIME'?12:null,chapters:type==='MANGA'?40:null,seasonYear:2024});
(async()=>{
let browser;
try{
 for(let i=0;i<35;i++){try{if((await fetch(origin)).ok)break;}catch{} await new Promise(r=>setTimeout(r,200));}
 browser=await chromium.launch({headless:true,executablePath:'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe'});
 const page=await browser.newPage({viewport:{width:Number(process.env.ANIRECALL_QA_WIDTH ?? 430),height:760}});
 page.setDefaultTimeout(10000);
 const filters=page.locator(".discovery-filters");
 const openFilters=async()=>{
  await filters.waitFor();
  if((await filters.getAttribute('open'))===null) await filters.locator('summary').click();
 };
 const heading=name=>page.getByRole('heading',{name,exact:true});
 const button=name=>page.getByRole('button',{name,exact:true});
 let mutations=0;
 await page.route('https://graphql.anilist.co',route=>{
  const {query}=route.request().postDataJSON();
  if(query.includes('mutation')){mutations++;return route.abort();}
  const kind=query.includes('type:MANGA')?'MANGA':'ANIME', label=kind==='MANGA'?'Manga':'Anime';
  const entries=['Owned completed','Owned watching','Owned rewatching','Owned planned'].map((name,i)=>({id:100+i,mediaId:i+1,status:['COMPLETED','CURRENT','REPEATING','PLANNING'][i],score:0,score100:0,progress:1,media:media(kind,i+1,label+' '+name)}));
  const items=[media(kind,1,label+' Owned completed'),media(kind,12,label+' Comedy',['Comedy']),media(kind,13,label+' Fantasy',['Fantasy']),media(kind,14,label+' Romance',['Romance'])];
  const data=query.includes('MediaListCollection')?{User:{id:42},MediaListCollection:{hasNextChunk:false,lists:[{name:'List',entries}]}}:{Page:{pageInfo:{hasNextPage:false},media:items}};
  return route.fulfill({json:{data}});
 });
 const navigate=async(name)=>{
  const nav=page.getByRole('navigation',{name:'Navigation'});
  const action=nav.getByRole('button',{name,exact:true});
  if(!await action.isVisible()) await nav.getByText('More',{exact:true}).click();
  await action.click();
 };
 const open=async(name,kind)=>{await navigate(name);await heading('Choose a library').waitFor();
  const dialog=page.getByRole('dialog',{name:'Choose a library'});
  assert.equal(await dialog.getByRole('button',{name:'Cancel'}).count(),0);
  const panels=await dialog.locator('.library-panel').evaluateAll(nodes=>nodes.map(n=>({w:n.offsetWidth,h:n.offsetHeight})));
  assert.equal(panels.length,2);
  assert.ok(panels.every(({w,h})=>Math.abs(w-h)<=1));
  await page.waitForFunction(()=>[...document.querySelectorAll('.library-panel img')].every(image=>image.complete && image.naturalWidth>0));
  if(name==='Rating Review') await page.screenshot({path:'tools/qa/out/library-'+(process.env.ANIRECALL_QA_WIDTH ?? '430')+'.png'});
  if(name==='Smart Discovery'){
    await page.keyboard.press('Escape');
    await dialog.waitFor({state:'hidden'});
    await navigate(name);
  }
  await button(kind).click();};
 await page.goto(origin);
 await navigate('Accounts');
 await page.getByRole('textbox',{name:'Public username'}).fill('example-viewer');
 await button('Import public list').click();
 await heading('Last complete import').waitFor();
 await open('Rating Review','Manga');
 await heading('Manga Owned completed').waitFor();
 await button('8 out of 10').click();
 await heading('Manga Owned watching').waitFor();
 await button('Skip').click();
 await heading('Manga Owned rewatching').waitFor();
 assert.equal(await heading('Manga Owned planned').count(),0,'plan-to-read titles must not be offered for rating');
 await button('Previous title').click();
 await heading('Manga Owned watching').waitFor();
 const select=page.getByRole('combobox',{name:'Library type'});
 await select.selectOption('ANIME');
 await heading('Anime Owned completed').waitFor();
 await select.selectOption('MANGA');
 await heading('Manga Owned watching').waitFor();
 await open('Smart Discovery','Manga');
 await openFilters();
 await page.getByRole('checkbox',{name:'Fantasy',exact:true}).check();
 await heading('Manga Fantasy').waitFor();
 const heights=await page.locator('.header-tools :is(button,select)').evaluateAll(nodes=>nodes.map(n=>n.offsetHeight).filter(Boolean));
 assert.ok(heights.length>1 && heights.every(h=>h===heights[0]),JSON.stringify(heights));
 const fonts=await page.evaluate(async()=>{await document.fonts.ready;return [...document.fonts].filter(f=>f.status==='loaded').map(f=>f.family);});
 assert.ok(fonts.some(x=>x.includes('Source Sans 3')) && fonts.some(x=>x.includes('Barlow Condensed')),JSON.stringify(fonts));
 await page.getByRole('checkbox',{name:'Romance',exact:true}).check();
 await button('Read').click();
 await heading('Manga Romance').waitFor();
 await button('Skip').click();
 await heading('Manga Comedy').waitFor();
 await select.selectOption('ANIME');
 await openFilters();
 assert.equal(await page.getByRole('checkbox',{name:'Fantasy',exact:true}).isChecked(),false);
 await select.selectOption('MANGA');
 await heading('Manga Comedy').waitFor();
 await openFilters();
 assert.equal(await page.getByRole('checkbox',{name:'Fantasy',exact:true}).isChecked(),true);
 assert.equal(mutations,0);
 console.log('Verified anime/manga picker and switch, separate rating history and priorities, deduplication, and unprioritized genres at the requested viewport.');
}finally{await browser?.close();server.kill();}
})().catch(e=>{console.error(e);process.exitCode=1});
