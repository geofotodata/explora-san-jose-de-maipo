/* Browser regression against a locally served checkout. Run with Playwright available. */
const {chromium}=require('playwright');
const assert=require('node:assert/strict');
const base=process.env.TEST_SITE_URL||'http://127.0.0.1:8777/';
(async()=>{
 const browser=await chromium.launch({...(process.env.CHROMIUM_PATH?{executablePath:process.env.CHROMIUM_PATH}:{}),headless:true,args:['--no-sandbox','--enable-unsafe-swiftshader','--use-angle=swiftshader']});
 try{
  for(const viewport of [{width:390,height:844},{width:1366,height:900}]){
   const context=await browser.newContext({viewport,serviceWorkers:'block'});
   await context.route('**/*',route=>new URL(route.request().url()).origin===new URL(base).origin?route.continue():route.abort());
   // Set time to the recorded review; separate unit tests verify expiry.
   const page=await context.newPage();await page.clock.setFixedTime(new Date('2026-12-30T21:15:00Z'));
   const errors=[];page.on('pageerror',e=>errors.push(e.message));
   await page.goto(base);await page.getByText('Alerta Amarilla por calor intenso',{exact:false}).first().waitFor();
   const headline=page.getByRole('heading',{name:'¿Cómo está hoy el Cajón?'});
   assert(await headline.isVisible());
   assert(parseFloat(await headline.evaluate(n=>getComputedStyle(n).fontSize))>=34);
   const overview=page.locator('[data-op-overview] .op-status');
   assert.equal(await overview.count(),3);
   const cards=await overview.evaluateAll(ns=>ns.map(n=>({width:n.getBoundingClientRect().width,height:n.getBoundingClientRect().height,x:n.getBoundingClientRect().x,y:n.getBoundingClientRect().y,href:n.getAttribute('href')})));
   assert(cards.every(c=>c.height>=65&&c.width>=200&&c.x>=0&&c.x+c.width<=viewport.width&&c.href.includes('condiciones.html')));
   if(viewport.width===390)assert(cards[0].y<cards[1].y&&cards[1].y<cards[2].y);
   else assert.equal(cards[0].y,cards[2].y);
   assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true);
   await page.goto(base+'condiciones.html');await page.locator('#conditions-list .op-closed').first().waitFor();
   assert.equal(await page.locator('#conditions-list .op-closed').count(),2);
   await page.getByRole('button',{name:'⊘ Cerrados'}).click();
   assert.equal(await page.locator('#conditions-list .condition-card').count(),2);
   await page.getByRole('button',{name:'● Habilitados'}).click();
   assert(await page.getByText('No hay registros con ese estado confirmado', {exact:false}).isVisible());
   await page.goto(base+'localidades/banos-morales.html');await page.getByText('No contamos con un reporte fechado', {exact:false}).waitFor();
   assert.equal(await page.locator('[data-op-access] .op-closed').count(),0);
   await page.goto(base+'localidades/el-morado-acceso.html');await page.locator('[data-op-access] .op-closed').waitFor();
   await page.goto(base+'planifica.html');await page.locator('.place-card').first().waitFor();
   await page.getByRole('button',{name:'Crear recomendación'}).click();await page.getByText('No hay una experiencia con acceso confirmado', {exact:false}).waitFor();
   await page.goto(base+'servicios.html');await page.locator('.op-service-card').first().waitFor();assert.equal(await page.locator('.op-service-card').count(),5);
   await page.selectOption('#service-category','alojamiento');assert.equal(await page.locator('.op-service-card').count(),2);
   await page.locator('#service-search').fill('camping');assert.equal(await page.locator('.op-service-card').count(),1);
   await page.goto(base+'mapa.html?localidad=21#mapa');await page.locator('#locality-list button').first().waitFor();
   // Even when an external tile provider is unreachable, list, controls and local vector sources should work.
   await page.locator('#layer-zoit').waitFor({state:'visible'});assert.equal(await page.locator('#layer-zoit').isChecked(),true);
   await page.locator('#locality-list button[data-id="21"]').click();
   await page.locator('#map-detail').getByText('Cerrado',{exact:false}).first().waitFor();
   assert.equal(errors.length,0,errors.join('; '));
   await page.goto(base+'condiciones.html');await page.locator('#conditions-list .op-closed').first().waitFor();
   await context.setOffline(true);
   await page.waitForFunction(()=>document.querySelectorAll('#conditions-list .op-closed').length===0);
   assert.equal(await page.locator('#conditions-list .op-closed').count(),0);
   await context.close();console.log('OK viewport',viewport.width,viewport.height);
  }
 }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
