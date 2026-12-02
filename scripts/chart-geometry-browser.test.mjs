// Run manually: node scripts/chart-geometry-browser.test.mjs
// Real page/layout/chart/editors, synthetic account and cycles; no Firebase/network.
// PLAYWRIGHT_MODULE can point to an existing Playwright installation.
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import path from 'node:path';
import { build } from 'esbuild';
import postcss from 'postcss';
import tailwind from 'tailwindcss';
const require = createRequire(import.meta.url);
const { chromium } = require(process.env.PLAYWRIGHT_MODULE || '../.firebase/browser-tests/node_modules/playwright-core');

const fixtures = `
import { useSyncExternalStore } from 'react';
import { PREFERENCE_DEFAULTS } from './src/lib/preferences';
const listeners = new Set();
const today = new Date(); today.setHours(12,0,0,0);
const rows = Array.from({length:90}, (_,i) => {
  const date = new Date(today); date.setDate(date.getDate() - 89 + i);
  const isoDate = date.getFullYear()+'-'+String(date.getMonth()+1).padStart(2,'0')+'-'+String(date.getDate()).padStart(2,'0');
  return { id:'day-'+i, isoDate, cycleDay:i+1, temperature_raw:36.3+(i%5)*0.1,
    temperature_chart:36.3+(i%5)*0.1, time:'07:00', observations:'Sintético',
    mucusSensation:'húmeda', mucusAppearance:'elástico', fertility_symbol:'none', measurementsLoaded:true,
    measurements:[{id:'m-'+i,temperature:36.3+(i%5)*0.1,time:'07:00',selected:true,source:'manual'}] };
});
let cycle = { id:'synthetic', startDate:rows[0].isoDate, data:rows };
const emit = () => listeners.forEach(fn=>fn());
const save = async payload => { cycle={...cycle,data:cycle.data.map(row=>row.isoDate===payload.isoDate?{...row,...payload}:row)};emit(); };
window.changeSyntheticTemperature = () => save({...cycle.data[40],temperature_raw:38.2,temperature_chart:38.2,
 measurements:[{...cycle.data[40].measurements[0],temperature:38.2}]});
const subscribe = fn => {listeners.add(fn);return ()=>listeners.delete(fn);};
const auth={user:null,preferences:PREFERENCE_DEFAULTS,savePreferences:async()=>{}};
export const useAuth = () => auth;
export const useThermometerMetadata = () => ({devices:{}});
export const saveUserMetricsSnapshot = async () => {};
export const useCycleDataContext = () => ({dataAvailability:{phase:'ready',hasData:true},refreshData:async()=>{}});
export function useCycleData(){
 const currentCycle=useSyncExternalStore(subscribe,()=>cycle);
 return {currentCycle,archivedCycles:[],isLoading:false,addOrUpdateDataPoint:save,
 getMeasurementsForEntry:async record=>record.measurements??[],getCycleById:async()=>cycle};
}`;
const chartPath = path.resolve('src/components/FertilityChart.jsx');
const chartSource = await readFile(chartPath, 'utf8');
const bundle = await build({
  stdin: { resolveDir: process.cwd(), loader: 'jsx', contents: `
    import React from 'react';
    import {createRoot} from 'react-dom/client';
    import {MemoryRouter} from 'react-router-dom';
    import ChartPage from './src/pages/ChartPage.jsx';
    import ViewportHeightFix from './src/components/ViewportHeightFix.jsx';
    import {backLayers} from './src/lib/backNavigation';
    window.nativeBack=()=>backLayers.at(-1)?.close();
    createRoot(document.getElementById('root')).render(<React.StrictMode><MemoryRouter initialEntries={['/chart']}>
      <ViewportHeightFix/><ChartPage/>
    </MemoryRouter></React.StrictMode>);` },
  bundle: true, write: false, format: 'iife', alias: { '@': path.resolve('src') },
  define: { 'process.env.NODE_ENV': '"development"', 'import.meta.env': '{"DEV":false}' },
  plugins: [{ name: 'synthetic-services-and-observation', setup(b) {
    b.onResolve({filter: /(?:AuthContext|CycleDataContext|ThermometerMetadataContext|useCycleData|userMetrics)(?:\.jsx?)?$/}, () => ({path:'fixtures',namespace:'synthetic'}));
    b.onLoad({filter: /.*/, namespace:'synthetic'}, () => ({contents:fixtures,loader:'js',resolveDir:process.cwd()}));
    b.onResolve({filter: /^@capacitor\/core$/}, () => ({path:'capacitor',namespace:'native-fixture'}));
    b.onLoad({filter: /.*/,namespace:'native-fixture'}, () => ({contents:`
      export const Capacitor={isNativePlatform:()=>window.testAndroid,getPlatform:()=>window.testAndroid?'android':'web'};
      export const SystemBars={setStyle:async()=>{}}; export const SystemBarsStyle={Light:'LIGHT'};` }));
    b.onLoad({filter: /[\\/]FertilityChart\.jsx$/}, () => ({loader:'jsx',resolveDir:path.dirname(chartPath),
      contents:chartSource.replace('const scrollPositionRef = useRef(null);', `const scrollPositionRef = useRef(null);
        window.chartTest=()=>({node:chartRef.current,dimensions,getX,getY,tempMin,tempMax,allDataPoints,isScrolling,activeIndex});`)}));
  }}],
});
// Compile current CSS in memory so a stale dist cannot mask a regression.
const css = (await postcss([tailwind('./tailwind.config.js')]).process(await readFile('src/index.css','utf8'), {from:'src/index.css'})).css;
// Desktop engines have no notch. Substitute only env() values to exercise the
// CSS fallback path separately from Capacitor's variables (including explicit 0).
const simulatedSafeCSS = css.replace(/env\(safe-area-inset-(top|right|bottom|left)(?:,\s*0px)?\)/g, 'var(--test-env-$1, 0px)');
const browser = await chromium.launch({headless:true,channel:process.env.CHART_BROWSER_CHANNEL || 'msedge'});
const cases = [
  {name:'Android CSS insets',android:true,insets:[28,6,24,4],env:[11,0,12,0],height:844},
  {name:'Android zero overrides env',android:true,insets:[0,0,0,0],env:[28,0,24,0],height:844},
  {name:'Android native reserved space',android:true,insets:[0,0,0,0],env:[0,0,0,0],height:792},
  {name:'Safari fallback (simulated)',android:false,insets:null,env:[47,0,34,0],height:844},
];
let checks = 0;
const frames = (page, count=8) => page.evaluate(count=>new Promise(resolve=>{
  const next=()=>--count<=0?resolve():requestAnimationFrame(next);requestAnimationFrame(next);
}),count);
const stable = (samples, expected, label) => {
  assert.ok(samples.length > 0, label+' has frame samples');
  for (const sample of samples) {
    assert.ok(sample.alignmentError < 0.1, label+' Canvas/SVG alignment');
    assert.deepEqual(sample, expected, label+' must not change in any frame');
  }
  checks++;
};
try {
  for (const config of cases) {
    const page = await browser.newPage({viewport:{width:390,height:config.height}, reducedMotion:'reduce',
      ...(!config.android ? {userAgent:'Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 Version/17.0 Mobile/15E148 Safari/604.1'} : {})});
    const errors=[];page.on('pageerror',error=>errors.push(error.message));
    await page.route('**/*',route=>route.request().url()==='http://chart.test/'
      ? route.fulfill({contentType:'text/html',body:'<html><body style="margin:0"><div id="root"></div></body></html>'}) : route.abort());
    await page.goto('http://chart.test/');
    await page.evaluate(config=>{
      window.testAndroid=config.android;
      ['top','right','bottom','left'].forEach((side,i)=>{
        document.documentElement.style.setProperty('--test-env-'+side,config.env[i]+'px');
        if(config.insets) document.documentElement.style.setProperty('--safe-area-inset-'+side,config.insets[i]+'px');
      });
      // Controlled IME: vv shrinking/panning, and Android layout viewport shrinking
      // are independent signals. This does not pretend to emulate a native IME.
      const vv=new EventTarget();Object.assign(vv,{width:innerWidth,height:innerHeight,offsetTop:0,offsetLeft:0,scale:1});
      Object.defineProperty(window,'visualViewport',{configurable:true,value:vv});
      const nativeHeight=innerHeight;
      window.setKeyboard=(height,pan=0)=>{
        vv.height=height??nativeHeight;vv.offsetTop=pan;
        if(config.android) Object.defineProperty(window,'innerHeight',{configurable:true,value:height??nativeHeight});
        vv.dispatchEvent(new Event('resize'));vv.dispatchEvent(new Event('scroll'));window.dispatchEvent(new Event('resize'));
      };
      const rounded = number=>Math.round(number*100)/100;
      const box = node=>node ? ['x','y','width','height'].map(key=>rounded(node.getBoundingClientRect()[key])) : null;
      window.geometrySnapshot=()=>{
        const chart=window.chartTest?.(); if(!chart?.node) return null;
        const node=chart.node;
        const surface=document.querySelector('[data-chart-surface]');
        if(!surface || getComputedStyle(surface).visibility==='hidden')return null;
        const svg=node.querySelector('[data-export-target="fertility-chart-main"]');
        let alignmentError=0;
        for(const canvas of node.querySelectorAll('canvas')){
          const x=parseFloat(canvas.style.left),w=parseFloat(canvas.style.width),h=parseFloat(canvas.style.height);
          const points=[[x,0],[x+w,0],[x,h],[x+w,h]].map(([x,y])=>new DOMPoint(x,y).matrixTransform(svg.getScreenCTM()));
          const expected=[Math.min(...points.map(p=>p.x)),Math.min(...points.map(p=>p.y)),Math.max(...points.map(p=>p.x)),Math.max(...points.map(p=>p.y))];
          const r=canvas.getBoundingClientRect();
          alignmentError=Math.max(alignmentError,...[r.left,r.top,r.right,r.bottom].map((n,i)=>Math.abs(n-expected[i])));
        }
        return {surface:box(document.querySelector('[data-chart-surface]')),scroll:[rounded(node.scrollLeft),rounded(node.scrollTop)],
          size:[node.clientWidth,node.clientHeight],svg:box(node.querySelector('[data-export-target="fertility-chart-main"]')),
          legend:box(node.querySelector('[data-export-left-legend]')),
          canvases:[...node.querySelectorAll('canvas')].map(box),
          hit:box(node.querySelector('[data-chart-hit-layer]')),
          step:rounded(chart.getX(1)-chart.getX(0)),alignmentError:rounded(alignmentError)};
      };
      window.samples=[];window.capture=true;
      const sample=()=>{const value=window.geometrySnapshot();if(window.capture&&value)window.samples.push(value);requestAnimationFrame(sample);};
      requestAnimationFrame(sample);
    },config);
    await page.addStyleTag({content:simulatedSafeCSS});
    await page.addScriptTag({content:bundle.outputFiles[0].text});
    await page.waitForFunction(()=>window.chartTest?.().node?.scrollWidth>1000);
    await frames(page);
    const snapshot=()=>page.evaluate(()=>window.geometrySnapshot());
    const startCapture=()=>page.evaluate(()=>{window.samples=[];window.capture=true;return window.geometrySnapshot();});
    const endCapture=()=>page.evaluate(()=>{window.capture=false;return window.samples;});
    stable(await endCapture(),await snapshot(),config.name+' first visible frame');
    const seek=async position=>{
      await page.evaluate(position=>{const {node,getX}=window.chartTest();node.scrollLeft=position==='start'?0:position==='end'?node.scrollWidth-node.clientWidth:getX(40);node.dispatchEvent(new Event('scroll'));},position);
      await frames(page);
      await page.waitForFunction(()=>!window.chartTest().isScrolling);
    };
    const openTooltip=async()=>{
      const point=await page.evaluate(()=>{
        const {node,getX,getY,allDataPoints}=window.chartTest();
        const index=allDataPoints.findIndex((p,i)=>getX(i)>node.scrollLeft+60&&getX(i)<node.scrollLeft+node.clientWidth-60);
        const svg=node.querySelector('[data-export-target="fertility-chart-main"]');
        const p=new DOMPoint(getX(index),getY(allDataPoints[index].displayTemperature)).matrixTransform(svg.getScreenCTM());
        return {x:p.x,y:p.y,index};
      });
      await page.mouse.click(point.x,point.y);await frames(page);
      assert.equal(await page.evaluate(()=>window.chartTest().activeIndex),point.index,'hit testing selects the displayed day');
    };
    const closeViaBack=async()=>{
      if(config.android) await page.evaluate(()=>window.nativeBack());
      else await page.evaluate(()=>history.back());
      await frames(page);
    };
    // Both entrance and each artificial rotation must paint only the final size.
    for (const position of ['start','middle','end']) {
      await seek(position);
      for (let turn=0;turn<2;turn++) {
        await startCapture();
        await page.getByRole('button',{name:turn===0?'Rotar gráfico':'Salir de pantalla completa',exact:true}).click();
        await frames(page,16);
        const samples=await endCapture();const final=await snapshot();
        // A pre-click frame is admissible; once the new surface appears it must
        // not expose a third layout, intermediate angle or scroll position.
        const finalSize=JSON.stringify(final.size);
        const changed=samples.findIndex(s=>JSON.stringify(s.size)===finalSize);
        assert.ok(changed>=0,'rotation reached final size');
        stable(samples.slice(changed),final,config.name+' rotation '+position);
        if(position==='start')assert.equal(final.scroll[0],0,'real content origin survives rotation');
        if(turn===0){
          const insets=config.insets??config.env;
          assert.deepEqual(final.surface,[insets[3],insets[0],390-insets[1]-insets[3],config.height-insets[0]-insets[2]]);
          const hud=await page.locator('.chart-controls').evaluateAll(nodes=>nodes.map(node=>{const r=node.getBoundingClientRect();return [r.left,r.top,r.right,r.bottom];}));
          for(const [left,top,right,bottom] of hud)assert.ok(left>=final.surface[0]&&top>=final.surface[1]&&right<=final.surface[0]+final.surface[2]&&bottom<=final.surface[1]+final.surface[3]);
        }
      }
    }
    for(const rotated of [false,true]){
      if(rotated){await page.getByRole('button',{name:'Rotar gráfico',exact:true}).click();await frames(page,16);}
      for(const position of ['start','middle','end']){
        await seek(position);
        for(const [label,closing,keyboard] of [
          ['Editar observaciones','save',true],['Editar sensación','cancel',true],
          ['Editar apariencia','back',false],['Añadir símbolo','back',false],
          ['Gestionar temperaturas','back',false],
        ]){
          await openTooltip();
          const before=await startCapture();
          await page.getByRole('button',{name:label,exact:true}).click();await frames(page);
          if(closing==='save')await page.locator('[role="dialog"] textarea').fill('Observación sintética guardada');
          if(closing==='cancel')await page.locator('[role="dialog"] textarea').fill('Borrador para descartar');
          if(keyboard){await page.evaluate(()=>window.setKeyboard(410,12));await frames(page);}
          stable(await endCapture(),before,config.name+' open '+label);
          await startCapture();await frames(page,12);
          stable(await endCapture(),before,config.name+' held '+label);
          await startCapture();
          if(closing==='save')await page.getByRole('button',{name:'Guardar',exact:true}).click();
          else if(closing==='cancel'){
            await page.getByRole('button',{name:'Cancelar',exact:true}).click();await frames(page);
            assert.ok(await page.getByRole('alertdialog').isVisible(),'discard confirmation remains above chart');
            await page.getByRole('button',{name:'Seguir editando',exact:true}).click();await frames(page);
            await page.getByRole('button',{name:'Cancelar',exact:true}).click();await frames(page);
            await page.getByRole('button',{name:'Descartar',exact:true}).click();
          }
          else await closeViaBack();
          await frames(page);
          // Close first, recover IME later: never release at onOpenChange(false).
          stable(await endCapture(),before,config.name+' closed before IME recovery '+label);
          await startCapture();
          await page.evaluate(()=>window.setKeyboard(null));await frames(page,16);
          stable(await endCapture(),before,config.name+' restored '+label);
        }
      }
    }
    // Chained quick editor -> full real form, preserving the same geometry lease.
    await seek('middle');await openTooltip();const chain=await startCapture();
    await page.getByRole('button',{name:'Editar observaciones',exact:true}).click();await frames(page);
    await page.evaluate(()=>window.setKeyboard(410));await frames(page);
    await page.getByRole('button',{name:'Abrir formulario completo',exact:true}).click();await frames(page);
    await page.getByRole('button',{name:'Cancelar',exact:true}).click();await frames(page);
    await page.evaluate(()=>window.setKeyboard(null));await frames(page,16);
    stable(await endCapture(),chain,config.name+' full form chain');
    // Temperature's nested editor autofocus and return to the measurements list.
    await openTooltip();const temperature=await startCapture();
    await page.getByRole('button',{name:'Gestionar temperaturas',exact:true}).click();await frames(page);
    await page.getByRole('button',{name:'Opciones de medición 1',exact:true}).click();
    await page.getByRole('menuitem',{name:'Editar',exact:true}).click();await frames(page);
    await page.evaluate(()=>window.setKeyboard(410));await frames(page);
    await page.getByRole('button',{name:config.android?'Guardar':'Guardar medición',exact:true}).click();await frames(page);
    await page.getByRole('button',{name:'Cerrar temperaturas',exact:true}).click();await frames(page);
    await page.evaluate(()=>window.setKeyboard(null));await frames(page,16);
    stable(await endCapture(),temperature,config.name+' nested temperature editor');
    // Data remains live: an out-of-range value must update the thermal scale.
    const oldMax=await page.evaluate(()=>window.chartTest().tempMax);
    await openTooltip();await page.getByRole('button',{name:'Editar observaciones',exact:true}).click();await frames(page);
    await page.evaluate(()=>window.changeSyntheticTemperature());await frames(page);
    assert.ok(await page.evaluate(()=>window.chartTest().tempMax)>oldMax,'thermal scale remains live');checks++;
    await closeViaBack();await frames(page);
    // Real orientation/resize is allowed, including while editing.
    await openTooltip();await page.getByRole('button',{name:'Editar observaciones',exact:true}).click();await frames(page);
    await page.setViewportSize({width:config.height,height:320});
    await page.evaluate(()=>{Object.defineProperty(window,'innerHeight',{configurable:true,value:320});Object.assign(window.visualViewport,{width:innerWidth,height:320,offsetTop:0});window.dispatchEvent(new Event('orientationchange'));});
    await frames(page,16);
    assert.ok((await snapshot()).surface[2]>390,'real orientation is not frozen');checks++;
    await closeViaBack();await frames(page);
    // Bottom rows can exceed the physical landscape height; preserve nonzero
    // vertical scroll as well as horizontal scroll throughout a text editor.
    await page.evaluate(()=>{const {node}=window.chartTest();node.scrollTop=node.scrollHeight-node.clientHeight;node.dispatchEvent(new Event('scroll'));});
    await frames(page);await page.waitForFunction(()=>!window.chartTest().isScrolling);
    const vertical=await snapshot();
    assert.ok(vertical.scroll[1]>0,'landscape fixture exercises real vertical scrolling');
    // Use a row hit in the visible area rather than an offscreen temperature.
    await page.evaluate(()=>{const {node,getX,allDataPoints}=window.chartTest();
      const index=allDataPoints.findIndex((p,i)=>getX(i)>node.scrollLeft+60&&getX(i)<node.scrollLeft+node.clientWidth-60);
      const svg=node.querySelector('[data-export-target="fertility-chart-main"]');
      const point=new DOMPoint(getX(index),node.scrollTop+node.clientHeight/2).matrixTransform(svg.getScreenCTM());
      window.verticalHit={x:point.x,y:point.y};});
    const verticalHit=await page.evaluate(()=>window.verticalHit);await page.mouse.click(verticalHit.x,verticalHit.y);await frames(page);
    await startCapture();await page.getByRole('button',{name:'Editar observaciones',exact:true}).click();await frames(page);
    await closeViaBack();await frames(page,16);
    stable(await endCapture(),vertical,config.name+' vertical scroll');
    assert.deepEqual(errors,[],config.name+' browser errors');
    await page.close();
  }
  console.log('PASS: '+checks+' geometry checks (synthetic IME/insets; physical matrix still required).');
} finally { await browser.close(); }
