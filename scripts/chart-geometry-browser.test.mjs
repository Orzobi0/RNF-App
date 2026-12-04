// Run manually: node scripts/chart-geometry-browser.test.mjs
// Real page/layout/chart/editors, synthetic account and cycles; no Firebase/network.
// PLAYWRIGHT_MODULE can point to an existing Playwright installation.
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { build } from 'esbuild';
import postcss from 'postcss';
import tailwind from 'tailwindcss';
import { checkAdvanced } from './helpers/chart-advanced-checks.mjs';
const require = createRequire(import.meta.url);
const { chromium } = require(process.env.PLAYWRIGHT_MODULE || '../.firebase/browser-tests/node_modules/playwright-core');
const cycleDays=Number(process.env.CHART_DAYS || 90);

const fixtures = `
import { useSyncExternalStore } from 'react';
import { PREFERENCE_DEFAULTS, normalizeStoredPreferences } from './src/lib/preferences';
const listeners = new Set();
const archivedCycles = [];
const today = new Date(); today.setHours(12,0,0,0);
const rows = Array.from({length:${cycleDays}}, (_,i) => {
  const date = new Date(today); date.setDate(date.getDate() - ${cycleDays - 1} + i);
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
let preferences = PREFERENCE_DEFAULTS;
window.failPreferenceSave = false;
window.syntheticPreferences = () => preferences;
window.setSyntheticTemperatures = visible => {cycle = {...cycle, data: visible ? rows : rows.map(row => ({...row,
 temperature_raw:null,temperature_chart:null,temperature_corrected:null,measurements:[]}))};emit();};
const auth={user:null,savePreferences:async patch=>{ if(window.failPreferenceSave)throw new Error('Synthetic save failure'); preferences=normalizeStoredPreferences({...preferences,...patch}); emit(); }};
export const useAuth = () => ({...auth,preferences:useSyncExternalStore(subscribe,()=>preferences)});
export const useThermometerMetadata = () => ({devices:{}});
export const saveUserMetricsSnapshot = async () => {};
export const useCycleDataContext = () => ({dataAvailability:{phase:'ready',hasData:true},refreshData:async()=>{}});
export function useCycleData(){
 const currentCycle=useSyncExternalStore(subscribe,()=>cycle);
 return {currentCycle,archivedCycles,isLoading:false,addOrUpdateDataPoint:save,
 getMeasurementsForEntry:async record=>record.measurements??[],getCycleById:async()=>cycle};
}`;
const chartPath = path.resolve('src/components/FertilityChart.jsx');
const baseline = process.env.CHART_BASELINE === '1';
const sourceFor = async file => baseline
  ? execFileSync('git',['show','859f6d1:'+file],{encoding:'utf8'}) : readFile(file,'utf8');
const chartSource = await sourceFor('src/components/FertilityChart.jsx');
const baselineFiles = new Map();
if(baseline)for(const file of ['src/hooks/useFertilityChart.js','src/pages/ChartPage.jsx',
  'src/components/chartElements/FertilityChartCanvasOverlay.jsx','src/components/chartElements/ChartTooltip.jsx',
  'src/chart/renderers/canvas/CanvasTile.jsx']){
  let contents=await sourceFor(file);
  if(file.endsWith('CanvasTile.jsx'))contents=contents.replace('const draw = useCallback(() => {',
    'const draw = useCallback(() => { const started=performance.now();')
    .replace("canvas.style.visibility = 'visible';",`canvas.style.visibility = 'visible';
      const m=window.__chartCanvasMetrics;m.draws=(m.draws||0)+1;m.drawMs=(m.drawMs||0)+performance.now()-started;
      m.paintedPixels=(m.paintedPixels||0)+canvas.width*canvas.height;`);
  baselineFiles.set(path.resolve(file),contents);
}
const bundle = await build({
  loader: { '.svg': 'dataurl' },
  stdin: { resolveDir: process.cwd(), loader: 'jsx', contents: `
    import React from 'react';
    import {createRoot} from 'react-dom/client';
    import {MemoryRouter} from 'react-router-dom';
    import ChartPage from './src/pages/ChartPage.jsx';
    import ViewportHeightFix from './src/components/ViewportHeightFix.jsx';
    import {backLayers} from './src/lib/backNavigation';
    // Match AndroidBackNavigation's Radix priority before registered layers.
    window.nativeBack=()=>{
      if(document.querySelector('[data-state="open"][role="dialog"], [data-state="open"][role="alertdialog"], [data-state="open"][role="menu"]'))
        document.dispatchEvent(new KeyboardEvent('keydown',{key:'Escape',bubbles:true,cancelable:true}));
      else backLayers.at(-1)?.close();
    };
    createRoot(document.getElementById('root')).render(<React.StrictMode><MemoryRouter initialEntries={['/chart']}>
      <ViewportHeightFix/><ChartPage/>
    </MemoryRouter></React.StrictMode>);` },
  bundle: true, write: false, format: 'iife', alias: { '@': path.resolve('src') },
  define: { 'process.env.NODE_ENV': '"development"', 'import.meta': '{"env":{"DEV":true}}' },
  plugins: [{ name: 'synthetic-services-and-observation', setup(b) {
    if(baseline)b.onLoad({filter:/\.(jsx|js)$/},args=>baselineFiles.has(args.path)
      ? {contents:baselineFiles.get(args.path),loader:'jsx',resolveDir:path.dirname(args.path)} : undefined);
    b.onResolve({filter: /(?:AuthContext|CycleDataContext|ThermometerMetadataContext|useCycleData|userMetrics)(?:\.jsx?)?$/}, () => ({path:'fixtures',namespace:'synthetic'}));
    b.onLoad({filter: /.*/, namespace:'synthetic'}, () => ({contents:fixtures,loader:'js',resolveDir:process.cwd()}));
    b.onResolve({filter: /^@capacitor\/core$/}, () => ({path:'capacitor',namespace:'native-fixture'}));
    b.onLoad({filter: /.*/,namespace:'native-fixture'}, () => ({contents:`
      export const Capacitor={isNativePlatform:()=>window.testAndroid,getPlatform:()=>window.testAndroid?'android':'web'};
      export const SystemBars={setStyle:async()=>{}}; export const SystemBarsStyle={Light:'LIGHT'};` }));
    b.onLoad({filter: /[\\/]FertilityChart\.jsx$/}, () => ({loader:'jsx',resolveDir:path.dirname(chartPath),
      contents:chartSource.replace('const scrollPositionRef = useRef(null);', `const scrollPositionRef = useRef(null);
        window.chartTest=()=>({node:chartRef.current,dimensions,getX,getY,tempMin,tempMax,allDataPoints,isScrolling,activeIndex,renderModel,interpretationSegments,showInterpretation});`)}));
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
    if(process.env.CHART_CASE && !config.name.includes(process.env.CHART_CASE))continue;
    const page = await browser.newPage({viewport:{width:process.env.CHART_ADVANCED ? [320,360,390,430][cases.indexOf(config)] : 390,height:config.height}, reducedMotion:'reduce',
      ...(!config.android ? {userAgent:'Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 Version/17.0 Mobile/15E148 Safari/604.1'} : {})});
    const errors=[];page.on('pageerror',error=>errors.push(error.message));
    await page.route('**/*',route=>route.request().url()==='http://chart.test/'
      ? route.fulfill({contentType:'text/html',body:'<html><body style="margin:0"><div id="root"></div></body></html>'}) : route.abort());
    await page.goto('http://chart.test/');
    await page.evaluate(config=>{
      window.testAndroid=config.android;
      window.__chartCanvasMetrics={};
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
      window.interactions=[];
      for (const type of ['pointerdown','click','focusin','focusout','scroll']) document.addEventListener(type,event=>{
        const node=window.chartTest?.().node;if(!node)return;
        const tip=document.querySelector('[aria-label="Editar sensación"]');
        window.interactions.push({type,target:event.target?.getAttribute?.('aria-label')??event.target?.tagName,
          scroll:[node.scrollLeft,node.scrollTop],extent:[node.scrollWidth,node.scrollHeight,node.clientWidth,node.clientHeight],
          surface:box(document.querySelector('[data-chart-surface]')),tooltip:box(tip),
          locked:document.body.getAttribute('data-scroll-locked'),dialogs:document.querySelectorAll('[role="dialog"][data-state="open"]').length,
          viewport:[innerWidth,innerHeight,vv.width,vv.height,vv.offsetTop]});
      },true);
      const sample=()=>{const value=window.geometrySnapshot();if(window.capture&&value)window.samples.push(value);requestAnimationFrame(sample);};
      requestAnimationFrame(sample);
    },config);
    await page.addStyleTag({content:simulatedSafeCSS});
    await page.addScriptTag({content:bundle.outputFiles[0].text});
    await page.waitForFunction(()=>window.chartTest?.().node?.scrollWidth>1000);
    await frames(page);
    const snapshot=()=>page.evaluate(()=>window.geometrySnapshot());
    const metrics=()=>page.evaluate(()=>({...window.__chartCanvasMetrics,tiles:document.querySelectorAll('canvas').length,
      pixels:[...document.querySelectorAll('canvas')].reduce((sum,c)=>sum+c.width*c.height,0)}));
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
        const {node,getX,getY,allDataPoints,renderModel}=window.chartTest();
        const index=allDataPoints.findIndex((p,i)=>getX(i)>node.scrollLeft+60&&getX(i)<node.scrollLeft+node.clientWidth-60);
        const svg=node.querySelector('[data-export-target="fertility-chart-main"]');
        const p=new DOMPoint(getX(index),renderModel.thermalMode === 'curve' ? getY(allDataPoints[index].displayTemperature) : renderModel.rows.mucusSensationRowY).matrixTransform(svg.getScreenCTM());
        return {x:p.x,y:p.y,index};
      });
      await page.mouse.click(point.x,point.y);await frames(page);
      assert.equal(await page.evaluate(()=>window.chartTest().activeIndex),point.index,
        'hit testing selects the displayed day '+JSON.stringify(await page.evaluate(({x,y})=>({target:document.elementFromPoint(x,y)?.outerHTML?.slice(0,350),dialogs:document.querySelectorAll('[role="dialog"]').length,scrolling:window.chartTest().isScrolling}),point)));
    };
    const closeViaBack=async()=>{
      if(config.android) await page.evaluate(()=>window.nativeBack());
      else await page.evaluate(()=>history.back());
      await frames(page);
    };
    if(process.env.CHART_DISPLAY){
      const openCustomization = async () => {
        await page.getByRole('button',{name:'Ajustes',exact:true}).click(); await frames(page);
        await page.getByRole('button',{name:'Personalizar gráfica',exact:true}).click(); await frames(page);
      };
      if(process.env.CHART_ADVANCED) {
        checks += await checkAdvanced({page,frames,metrics,snapshot,openCustomization,closeViaBack,openTooltip,seek});
        assert.deepEqual(errors,[]);
        await page.close();continue;
      }
      for(const [label,preset,thermalMode] of [['Equilibrada','balanced','curve'],['Moco cervical','mucus','hidden'],['Moco + temperatura','mucusTemperature','numeric'],['Estándar','standard','curve']]) {
        await seek('middle'); await openTooltip();
        const index=await page.evaluate(()=>window.chartTest().activeIndex);
        const before=await metrics();
        await openCustomization();
        await page.getByRole('button',{name:new RegExp('^'+label.replace('+','\\+'))}).click(); await frames(page);
        assert.equal((await metrics()).draws,before.draws,'opening and drafting never redraw static Canvas'); checks++;
        await page.getByRole('button',{name:'Cancelar',exact:true}).click(); await frames(page,24);
        assert.equal((await metrics()).draws,before.draws,'cancel never redraws static Canvas'); checks++;
        await openCustomization();
        const savedPreset = await page.evaluate(()=>window.syntheticPreferences().chartDisplay.preset);
        const savedLabel = {standard:'Estándar',balanced:'Equilibrada',mucus:'Moco cervical',mucusTemperature:'Moco + temperatura'}[savedPreset];
        assert.equal(await page.getByRole('button',{name:new RegExp('^'+savedLabel.replace('+','\\+'))}).getAttribute('aria-pressed'),'true','reopening restores saved draft');checks++;
        await page.getByRole('button',{name:new RegExp('^'+label.replace('+','\\+'))}).click();
        await page.evaluate(()=>{window.failPreferenceSave=true;});
        await page.getByRole('button',{name:'Aplicar',exact:true}).click();await frames(page);
        assert.equal(await page.getByRole('alert').innerText(),'No se pudo guardar. Inténtalo de nuevo.');checks++;
        assert.equal(await page.evaluate(()=>window.syntheticPreferences().chartDisplay.preset),savedPreset);checks++;
        assert.equal(await page.evaluate(()=>window.chartTest().renderModel.displayConfig?.preset??'standard'),savedPreset);checks++;
        await page.evaluate(()=>{window.failPreferenceSave=false;});
        await page.getByRole('button',{name:'Aplicar',exact:true}).click(); await frames(page,24);
        const state=await page.evaluate(index=>{
          const {node,getX,renderModel}=window.chartTest();
          return {mode:renderModel.thermalMode,preset:renderModel.displayConfig?.preset??'standard',visible:getX(index)>=node.scrollLeft&&getX(index)<=node.scrollLeft+node.clientWidth};
        },index);
        assert.equal(state.mode,thermalMode);assert.equal(state.preset,preset);assert.ok(state.visible,'consulted day stays visible');checks+=3;
        const indicator=page.getByRole('img',{name:'Este ciclo contiene temperaturas ocultas en esta vista'});
        assert.equal(await indicator.count(),thermalMode==='hidden'?1:0);checks++;
        if(thermalMode==='hidden') {
          await page.evaluate(()=>window.setSyntheticTemperatures(false));await frames(page);
          assert.equal(await indicator.count(),0);checks++;
          await page.evaluate(()=>window.setSyntheticTemperatures(true));await frames(page);
          assert.equal(await indicator.count(),1);checks++;
        }
        const toggleInterpretation = async () => {
          const button=page.getByRole('button',{name:'Mostrar u ocultar interpretación',exact:true});
          if(!await button.isVisible()){await page.getByRole('button',{name:'Opciones rápidas de visualización',exact:true}).click();await frames(page);}
          await button.click();await frames(page);
        };
        const beforeToggle=await snapshot();
        await toggleInterpretation();
        assert.equal(await page.evaluate(()=>window.chartTest().showInterpretation),true);checks++;
        assert.deepEqual(await snapshot(),beforeToggle,'interpretation does not move rows or scroll');checks++;
        await toggleInterpretation();
        assert.equal(await page.evaluate(()=>window.chartTest().showInterpretation),false);checks++;
        assert.deepEqual(await snapshot(),beforeToggle,'turning interpretation off retains geometry');checks++;
        if(thermalMode!=='curve') {
          const baselineButton=page.getByRole('button',{name:'Mostrar u ocultar línea base',exact:true});
          if(!await baselineButton.isVisible()){await page.getByRole('button',{name:'Opciones rápidas de visualización',exact:true}).click();await frames(page);}
          await baselineButton.click();await frames(page);
          await page.getByRole('button',{name:'Mostrar curva temporalmente',exact:true}).click();await frames(page,24);
          assert.equal(await page.evaluate(()=>window.chartTest().renderModel.thermalMode),'curve');checks++;
          assert.equal(await page.evaluate(()=>window.syntheticPreferences().chartDisplay.preset),preset);checks++;
          assert.equal(await indicator.count(),0);checks++;
          await page.getByRole('button',{name:'Ajustes',exact:true}).click();await frames(page);
          await page.getByRole('button',{name:'Volver a mi vista guardada',exact:true}).click();await frames(page,24);
          assert.equal(await page.evaluate(()=>window.chartTest().renderModel.thermalMode),thermalMode);checks++;
        }
      }
      assert.deepEqual(errors,[]);
      await page.close();
      continue;
    }
    if(process.env.CHART_BENCH){
      await seek('start');
      const before=await metrics();
      await openTooltip();const selected=await metrics();
      if(!baseline)assert.equal(selected.draws,before.draws,'day selection does not repaint Canvas');
      await page.getByRole('button',{name:'Editar observaciones',exact:true}).click();await frames(page);
      await page.locator('[role="dialog"] textarea').fill('Draft');await frames(page);
      await page.evaluate(()=>window.setKeyboard(410));await frames(page);
      const editing=await metrics();
      console.log(JSON.stringify({baseline,days:cycleDays,before,selected,editing}));
      if(!baseline)assert.equal(editing.draws,before.draws,'editor and keyboard do not repaint Canvas');
      break;
    }
    if(process.env.CHART_DIAG_QUICK){
      await seek('start');
      for(const mode of ['locator','coordinates','dom']){
        await openTooltip();
        await page.evaluate(()=>window.interactions=[]);
        const button=page.getByRole('button',{name:'Editar sensación',exact:true});
        const before=await snapshot();
        if(mode==='locator')await button.click();
        if(mode==='coordinates'){const r=await button.boundingBox();await page.mouse.click(r.x+r.width/2,r.y+r.height/2);}
        if(mode==='dom')await button.evaluate(node=>node.click());
        await frames(page);
        console.log(JSON.stringify({mode,before,after:await snapshot(),events:await page.evaluate(()=>window.interactions)}));
        await closeViaBack();await seek('start');
      }
      break;
    }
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
        const firstChange=samples.findIndex(s=>JSON.stringify(s)!==JSON.stringify(samples[0]));
        if(firstChange>=0)stable(samples.slice(firstChange),final,config.name+' no intermediate rotation geometry');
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
          if(process.env.CHART_TRACE)console.log(config.name,{rotated,position,label});
          await openTooltip();
          const before=await startCapture();
          const beforeDraws=(await metrics()).draws;
          await page.evaluate(()=>window.interactions=[]);
          const action=page.getByRole('button',{name:label,exact:true});
          if(process.env.CHART_DIAG==='coordinates'){const r=await action.boundingBox();await page.mouse.click(r.x+r.width/2,r.y+r.height/2);}
          else if(process.env.CHART_DIAG==='dom')await action.evaluate(node=>node.click());
          else await action.click();await frames(page);
          if(process.env.CHART_DIAG && label==='Editar sensación'){
            console.log(JSON.stringify({mode:process.env.CHART_DIAG,before,after:await snapshot(),events:await page.evaluate(()=>window.interactions)}));
            await browser.close();process.exit();
          }
          if(closing==='save')await page.locator('[role="dialog"] textarea').fill('Observación sintética guardada');
          if(closing==='cancel')await page.locator('[role="dialog"] textarea').fill('Borrador para descartar');
          if(keyboard){await page.evaluate(()=>window.setKeyboard(410,12));await frames(page);}
          assert.equal((await metrics()).draws,beforeDraws,'opening, draft and IME must not repaint static Canvas');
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
          if(closing!=='save')assert.equal((await metrics()).draws,beforeDraws,'cancel/back and recovery must not repaint static Canvas');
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
