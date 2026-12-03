// Real renderer + RNF, synthetic records, no server or network. No app build is written.
import assert from 'node:assert/strict';
import { readFile, mkdir } from 'node:fs/promises';
import { createRequire } from 'node:module';
import path from 'node:path';
import { build } from 'esbuild';
import postcss from 'postcss';
import tailwind from 'tailwindcss';
const require = createRequire(import.meta.url);
const { chromium } = require(process.env.PLAYWRIGHT_MODULE || '../.firebase/browser-tests/node_modules/playwright-core');
const source = await readFile('src/components/FertilityChart.jsx', 'utf8');
const bundle = await build({
  stdin: { resolveDir: process.cwd(), loader: 'jsx', contents: `
    import React, {useMemo,useState} from 'react';
    import {createRoot} from 'react-dom/client';
    import FertilityChart from './src/components/FertilityChart.jsx';
    import {normalizeChartDisplayConfig,getChartVisibleDays} from './src/chart/core/chartDisplayConfig';
    const calculatorCycles=[];
    function records(count,empty=false){return Array.from({length:count},(_,i)=>({
      id:(empty?'placeholder-':'day-')+i,isoDate:new Date(Date.UTC(2025,0,i+1)).toISOString().slice(0,10),cycleDay:i+1,
      date:new Date(Date.UTC(2025,0,i+1)).toLocaleDateString('es-ES',{timeZone:'UTC'}),
      ...(!empty?{temperature_raw:i<10?36.3+(i%2)*0.05:36.8,temperature_chart:i<10?36.3+(i%2)*0.05:36.8,
        mucusSensation:i<8?'seca':'húmeda',mucusAppearance:i<8?'':'elástico',peak_marker:i===10?'peak':null,
        fertility_symbol:i<8?'green':'white',observations:'Texto largo para comprobar el espacio de las filas'}:{})
    }));}
    function Harness(){
      const [props,setProps]=useState({preset:'standard',data:records(28),cycleId:'test',showInterpretation:true,orientation:'portrait',isFullScreen:false,forceLandscape:false});
      window.configure=patch=>setProps(p=>({...p,...patch}));
      window.scenario=(name)=>setProps(p=>({...p,cycleId:name,data:records(name==='long'?365:name==='single'?1:28,name==='empty'),
        isArchivedCycle:name==='archived',cycleEndDate:name==='archived'?'2025-01-21':null,
        fertilityStartConfig:{calculators:{cpm:true,t8:true},combineMode:'estandar',postpartum:name==='postpartum'}}));
      const config=useMemo(()=>normalizeChartDisplayConfig(props.preset),[props.preset]);
      return <FertilityChart {...props} fertilityCalculatorCycles={calculatorCycles} displayConfig={config} visibleDays={getChartVisibleDays(config,props)} reduceMotion
        onShowPhaseInfo={payload=>{window.explanation=payload;}}/>;
    }
    createRoot(document.getElementById('root')).render(<Harness/>);
  ` },
  bundle:true,write:false,format:'iife',alias:{'@':path.resolve('src')},
  define:{'process.env.NODE_ENV':'"development"','import.meta':'{"env":{"DEV":true}}'},
  plugins:[{name:'inspect-real-renderer',setup(b){b.onLoad({filter:/[\\/]FertilityChart\.jsx$/},()=>({loader:'jsx',resolveDir:path.resolve('src/components'),
    contents:source.replace('  const phaseTextShadow =', `  window.chartState=()=>({node:chartRef.current,renderModel,interpretationSegments,fertilityStart,getX});
  const phaseTextShadow =`)}));}}],
});
const css=(await postcss([tailwind('./tailwind.config.js')]).process(await readFile('src/index.css','utf8'),{from:'src/index.css'})).css;
const browser=await chromium.launch({headless:true,channel:process.env.CHART_BROWSER_CHANNEL||'msedge'});
let checks=0;
try {
  const page=await browser.newPage({viewport:{width:390,height:844},reducedMotion:'reduce'});
  const errors=[];page.on('pageerror',e=>errors.push(e.message));
  await page.route('**/*',r=>r.abort());
  await page.setContent('<html><body style="margin:0"><div id="root" style="width:100vw;height:700px"></div></body></html>');
  await page.evaluate(()=>{window.__chartCanvasMetrics={};});
  await page.addStyleTag({content:css});await page.addScriptTag({content:bundle.outputFiles[0].text});
  await page.waitForFunction(()=>window.chartState?.().renderModel.days.length===28);
  const settle=()=>page.evaluate(()=>new Promise(resolve=>{let n=8;const frame=()=>--n?requestAnimationFrame(frame):resolve();requestAnimationFrame(frame);}));
  const configure=async patch=>{await page.evaluate(p=>window.configure(p),patch);await settle();};
  const state=()=>page.evaluate(()=>{
    const {node,renderModel:m,interpretationSegments,fertilityStart}=window.chartState();
    return {segments:interpretationSegments.map(({bounds,...semantic})=>semantic),fertilityStart,
      geometry:{dimensions:m.dimensions,rows:m.rows,padding:m.padding,days:m.days.map(d=>[d.x,d.left,d.right]),scroll:[node.scrollLeft,node.scrollTop]},mode:m.thermalMode};
  });
  for(const scenario of ['normal','archived','postpartum','empty','single','long']) {
    await page.evaluate(name=>window.scenario(name),scenario);await settle();
    await configure({preset:'standard',showInterpretation:true});
    const expected=await state();
    // Legacy Standard has zero-width phase bounds for an entire one-day cycle.
    // Preserve that geometry; compare the custom strip with Balanced in this case
    // and still assert identical RNF output against Standard below.
    let customSegments=expected.segments;
    if(scenario==='single') {await configure({preset:'balanced'});customSegments=(await state()).segments;assert.ok(customSegments.length);checks++;}
    for(const preset of ['standard','balanced','mucus','mucusTemperature']) {
      await configure({preset,showInterpretation:true});
      const actual=await state();
      assert.deepEqual(actual.segments,preset==='standard'?expected.segments:customSegments,scenario+' RNF intervals/states/reasons '+preset);checks++;
      assert.deepEqual(actual.fertilityStart,expected.fertilityStart,scenario+' unchanged RNF output '+preset);checks++;
      const geometry=actual.geometry;
      const draws=await page.evaluate(()=>window.__chartCanvasMetrics.draws);
      await configure({showInterpretation:false});assert.deepEqual((await state()).geometry,geometry,'off preserves rows and scroll');checks++;
      await configure({showInterpretation:true});assert.deepEqual((await state()).geometry,geometry,'on preserves rows and scroll');checks++;
      if(preset==='mucus'||preset==='mucusTemperature') {
        assert.equal(await page.evaluate(()=>window.__chartCanvasMetrics.draws),draws,'noncurve interpretation never repaints static Canvas: '+JSON.stringify(await page.evaluate(()=>window.__chartCanvasMetrics.changedInputs)));checks++;
        const aligned=await page.evaluate(()=>{
          const {renderModel:m,interpretationSegments}=window.chartState();
          return interpretationSegments.every(s=>Math.abs(s.bounds.x-m.days[s.startIndex].left)<1e-8 &&
            Math.abs(s.bounds.x+s.bounds.width-m.days[s.endIndex].right)<1e-8) && m.rows.blocks.interpretation.height===34;
        });assert.ok(aligned,'phase segments exactly match day edges');checks++;
      }
    }
  }
  await page.evaluate(()=>window.scenario('long'));await settle();
  for(const width of [320,360,390,430]) for(const rotated of [false,true]) for(const preset of ['standard','balanced','mucus','mucusTemperature']) {
    await page.setViewportSize({width,height:844});
    await configure({preset,isFullScreen:rotated,forceLandscape:rotated,orientation:'portrait',showInterpretation:true});
    await page.evaluate(()=>{const {node,getX}=window.chartState();node.scrollLeft=getX(180);node.dispatchEvent(new Event('scroll'));});await settle();
    const before=(await state()).geometry;
    await configure({showInterpretation:false});assert.deepEqual((await state()).geometry,before,'size/rotation off stable');checks++;
    await configure({showInterpretation:true});assert.deepEqual((await state()).geometry,before,'size/rotation on stable');checks++;
    if(preset==='mucus'||preset==='mucusTemperature') {
      const detail=await page.evaluate(()=>{
        const {node,renderModel:m}=window.chartState();
        const strip=node.querySelector('[data-chart-phase-strip]');
        const labels=[...strip.querySelectorAll('[data-phase-label]')];
        const valid=labels.every(label=>{const b=label.getBBox();return b.x>=node.scrollLeft-0.1&&b.x+b.width<=node.scrollLeft+node.clientWidth+0.1;});
        const phase=strip.querySelector('[role="button"]');
        const index=m.days.findIndex(d=>d.x>node.scrollLeft+30);
        const hit=node.querySelector('[data-chart-hit-index="'+index+'"]');
        const hitAligned=hit&&Math.abs(Number(hit.getAttribute('x'))-m.days[index].left)<1e-6&&Math.abs(Number(hit.getAttribute('width'))-m.days[index].width)<1e-6;
        if(!phase)return {valid,hitAligned};
        const x=Math.max(Number(phase.getAttribute('x')),node.scrollLeft)+20;
        const pt=new DOMPoint(x,m.rows.blocks.interpretation.center).matrixTransform(phase.getScreenCTM());
        return {valid,hitAligned,point:{x:pt.x,y:pt.y}};
      });
      assert.ok(detail.valid&&detail.hitAligned,'labels and day hit regions aligned');checks++;
      if(detail.point){
        await page.evaluate(()=>{window.explanation=null;});
        await page.mouse.click(detail.point.x,detail.point.y);assert.ok(await page.evaluate(()=>window.explanation?.phase),'phase explanation by pointer');checks++;
        await page.evaluate(()=>{window.explanation=null;});
        await page.locator('[data-chart-phase-strip] [role="button"]').first().press('Enter');
        assert.ok(await page.evaluate(()=>window.explanation?.phase),'phase explanation by keyboard');checks++;
      }
    }
  }
  await configure({preset:'mucusTemperature',isFullScreen:false,forceLandscape:false});
  await mkdir('.firebase/chart-refinement',{recursive:true});
  await page.screenshot({path:'.firebase/chart-refinement/numeric-phases.png'});
  await configure({preset:'mucus'});await page.screenshot({path:'.firebase/chart-refinement/mucus-phases.png'});
  assert.deepEqual(errors,[]);
  console.log('PASS: '+checks+' interpretation, geometry and interaction checks; 4 widths, portrait and rotated landscape.');
} finally { await browser.close(); }
