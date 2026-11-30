// Read-only public baseline. All authentication exchanges in the local flow are intercepted.
const {chromium}=require(process.env.PLAYWRIGHT_MODULE||'playwright');
const assert=require('node:assert/strict');
const {resolve}=require('node:path');
const {writeFile}=require('node:fs/promises');
const dir=resolve('docs/evidence/gastronomia-operacao');
const mode=process.argv[2]||'depois';
const publicBase='https://fenasojagestao.com';
const local='http://127.0.0.1:4194';
const sizes=[[1440,900],[360,800],[360,480]];
const evidence={};
async function capture(page,name){await page.screenshot({path:dir+'/login-'+mode+'-'+name+'.jpg',type:'jpeg',quality:85,animations:'disabled'});}
async function bounds(page){
 return page.evaluate(()=>{
  const rect=el=>{const r=el.getBoundingClientRect();return {x:Math.round(r.x),y:Math.round(r.y),width:Math.round(r.width),height:Math.round(r.height),bottom:Math.round(r.bottom)};};
  const selectors={email:'input[type=email]',password:'#login-password',submit:'button[type=submit]',back:'a[href="/portal"]'};
  return {viewport:[innerWidth,innerHeight],overflow:document.documentElement.scrollWidth>innerWidth,
    controls:Object.fromEntries(Object.entries(selectors).map(([key,selector])=>[key,document.querySelector(selector)?rect(document.querySelector(selector)):null])),
    headings:[...document.querySelectorAll('h1,h2')].map(e=>e.textContent)};
 });
}
async function contrast(page,selectors) {
 const measured=await page.evaluate(async selectors=>{
  const entries=[];
  for(const [key,selector] of Object.entries(selectors)){
   const el=document.querySelector(selector);if(!el)continue;
   const r=el.getBoundingClientRect();
   if(r.bottom<0||r.top>=innerHeight||r.left>=innerWidth||r.right<=0)continue;
   el.setAttribute('data-login-contrast',key);
   entries.push({key,x:Math.max(0,Math.ceil(r.left)),y:Math.max(0,Math.ceil(r.top)),right:Math.min(innerWidth,Math.floor(r.right)),bottom:Math.min(innerHeight,Math.floor(r.bottom))});
  }
  return entries;
 },selectors);
 const opts={animations:'disabled'};
 const on=(await page.screenshot(opts)).toString('base64');
 const off=(await page.screenshot({...opts,style:`[data-login-contrast], [data-login-contrast] * {color:transparent!important;-webkit-text-fill-color:transparent!important;text-shadow:none!important;} [data-login-contrast]::placeholder {color:transparent!important;}`})).toString('base64');
 const result=await page.evaluate(async({on,off,measured})=>{
  async function pixels(b64){
   const image=new Image();image.src='data:image/png;base64,'+b64;await image.decode();
   const c=document.createElement('canvas');c.width=image.width;c.height=image.height;
   const ctx=c.getContext('2d');ctx.drawImage(image,0,0);return ctx.getImageData(0,0,c.width,c.height);
  }
  const [a,b]=await Promise.all([pixels(on),pixels(off)]);
  function luminance(data,i){
   return [0.2126,0.7152,0.0722].reduce((sum,weight,k)=>{const channel=data[i+k]/255;return sum+weight*(channel<=0.04045?channel/12.92:((channel+0.055)/1.055)**2.4);},0);
  }
  const ratios={};
  for(const box of measured){
   const differences=[];
   for(let y=box.y;y<box.bottom;y++)for(let x=box.x;x<box.right;x++){
    const i=4*(a.width*y+x);const aL=luminance(a.data,i),bL=luminance(b.data,i);
    const ratio=(Math.max(aL,bL)+.05)/(Math.min(aL,bL)+.05);
    if(ratio>1.25)differences.push(ratio);
   }
   differences.sort((x,y)=>x-y);
   if(differences.length)ratios[box.key]=Number(differences[Math.floor((differences.length-1)*.98)].toFixed(2));
  }
  document.querySelectorAll('[data-login-contrast]').forEach(e=>e.removeAttribute('data-login-contrast'));return ratios;
 },{on,off,measured});
 return result;
}
async function run(){
 const browser=await chromium.launch({channel:'chrome',headless:true});
 try{
  for(const [width,height] of sizes){
   const key=width+'x'+height;const context=await browser.newContext({viewport:{width,height},locale:'pt-BR',timezoneId:'America/Sao_Paulo',reducedMotion:'reduce'});
   const page=await context.newPage();page.setDefaultTimeout(20000);
   const remote=mode==='antes';
   // No user profile or cookies are copied from an existing browser.
   await page.goto((remote?publicBase:local)+'/comissoes/gastronomia/dashboard',{waitUntil:'domcontentloaded'});
   const email=page.locator('form input[type=email]'), password=page.getByLabel('Senha',{exact:true}),submit=page.locator('form button[type=submit]');
   await email.waitFor();await page.evaluate(()=>document.fonts.ready);await page.waitForTimeout(350);
   evidence[key]=await bounds(page);await capture(page,key);
   assert(!evidence[key].overflow,'Rolagem horizontal em '+key);
   if(!remote){
    const clickArea=await submit.boundingBox();assert(clickArea.height>=44);const toggleArea=await page.getByRole('button',{name:'Mostrar senha'}).boundingBox();assert(toggleArea.width>=44&&toggleArea.height>=44);
    if(width===1440||height===800)assert(clickArea.y+clickArea.height<=height,'Botão fora da primeira tela em '+key);
    if(width===1440){
     const selectors={emailLabel:'label[for="login-email"]',passwordLabel:'label[for="login-password"]',title:'.auth-panel h1,.auth-panel h2',submit:'button[type=submit] span:not([aria-hidden])',back:'a[href="/portal"]',placeholder:'input[type=email]'};
     evidence.contrast={idle:await contrast(page,selectors)};
     await submit.hover();evidence.contrast.hover=await contrast(page,{submit:selectors.submit});
     await page.mouse.move(0,0);await email.focus();await page.keyboard.press('Tab');assert(await password.evaluate(e=>e===document.activeElement));
     await page.keyboard.press('Tab');assert(await page.getByRole('button',{name:'Mostrar senha'}).evaluate(e=>e===document.activeElement));
     await page.keyboard.press('Tab');assert(await submit.evaluate(e=>e===document.activeElement));
     evidence.focus=await submit.evaluate(e=>{const s=getComputedStyle(e);return {visible:e.matches(':focus-visible'),outline:s.outline,shadow:s.boxShadow};});
     evidence.contrast.focus=await contrast(page,{submit:selectors.submit});
     await submit.click();await page.getByText('Informe seu e-mail.').waitFor();assert.equal(await email.getAttribute('aria-invalid'),'true');
     assert(await email.evaluate(el=>el===document.activeElement));
     evidence.contrast.invalid=await contrast(page,{error:'#login-email-error',label:selectors.emailLabel});
     await email.fill('teste.gastronomia@example.invalid');await password.fill('SenhaFicticia-028');
     const toggle=page.getByRole('button',{name:'Mostrar senha'});await toggle.click();assert.equal(await password.getAttribute('type'),'text');
     await page.getByRole('button',{name:'Ocultar senha'}).click();
     let calls=0;let release;const barrier=new Promise(r=>release=r);
     await page.route('**/auth/v1/token?grant_type=password',async route=>{calls++;await barrier;await route.fulfill({status:400,contentType:'application/json',body:JSON.stringify({code:'invalid_credentials',message:'Invalid login credentials'})});});
     await password.press('Enter');await page.waitForFunction(()=>document.querySelector('form button[type=submit]')?.disabled);
     assert(await submit.isDisabled());await page.evaluate(()=>{document.querySelector('form').requestSubmit();});
     await page.waitForTimeout(200);assert.equal(calls,1);
     evidence.contrast.busy=await contrast(page,{submit:selectors.submit});await capture(page,'validando-1440');
     release();await page.getByRole('alert').filter({hasText:/E-mail ou senha incorretos/}).waitFor();
     assert.equal(await email.inputValue(),'teste.gastronomia@example.invalid');assert.equal(await password.inputValue(),'SenhaFicticia-028');
     evidence.contrast.serverError=await contrast(page,{error:'.auth-form__alert > span:last-child',submit:selectors.submit});
     await capture(page,'erro-1440');await page.goto(local+'/login/exporural',{waitUntil:'domcontentloaded'});
     await page.getByRole('heading',{name:'Exporural',exact:true}).waitFor();assert.equal(await page.locator('[data-module="gastronomia"]').count(),0);
    }
    if(height===800){
     await page.setViewportSize({width:720,height:450});const narrow=await bounds(page);assert(!narrow.overflow);
     await submit.scrollIntoViewIfNeeded();assert(await submit.isVisible());evidence.desktopReflow720=narrow;
    }
    if(height===480){await submit.scrollIntoViewIfNeeded();assert(await submit.isVisible());await submit.click();await email.scrollIntoViewIfNeeded();assert(await email.evaluate(el=>el===document.activeElement));await capture(page,'validacao-360x480');}
   }
   await context.close();
  }
  if(mode==='depois'){
   // Exercise the transient confirmed state with an isolated development auth adapter.
   const context=await browser.newContext({viewport:{width:1440,height:900},locale:'pt-BR',reducedMotion:'reduce'});
   const page=await context.newPage();
   await page.route(/\/src\/hooks\/useAuth\.ts(?:\?|$)/,r=>r.fulfill({contentType:'application/javascript',body:
      "export const useAuth=()=>({user:null,session:null,loading:false,isAdmin:false,signOut:async()=>{},signIn:async()=>({error:null})});"}));
   await page.goto(local+'/login/gastronomia',{waitUntil:'domcontentloaded'});
   await page.getByLabel('E-mail').fill('teste.gastronomia@example.invalid');
   await page.getByLabel('Senha',{exact:true}).fill('SenhaFicticia-028');
   await page.getByRole('button',{name:'Entrar',exact:true}).click();
   await page.getByRole('button',{name:'Acesso confirmado'}).waitFor();
   evidence.contrast.success=await contrast(page,{submit:'button[type=submit] span:not([aria-hidden])'});
   await capture(page,'confirmado-1440');await page.waitForURL('**/comissoes/gastronomia/dashboard');
   await context.close();
  }
  await writeFile(dir+'/login-'+mode+'-medidas.json',JSON.stringify(evidence,null,2)+'\n');
  if(evidence.contrast){
    for(const [state,values] of Object.entries(evidence.contrast)){
      for(const [element,ratio] of Object.entries(values))assert(ratio>=4.5,state+'/'+element+' abaixo de 4,5:1 · '+ratio);
    }
  }
  console.log('PASS login '+mode,JSON.stringify(evidence));
 } finally {await browser.close();}
}
run().catch(e=>{console.error(e);process.exitCode=1;});
