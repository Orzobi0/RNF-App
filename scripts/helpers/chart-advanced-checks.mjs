import assert from 'node:assert/strict';
import { mkdir } from 'node:fs/promises';
import { normalizeChartDisplayConfig } from '../../src/chart/core/chartDisplayConfig.js';

export async function checkAdvanced({ page, frames, metrics, snapshot, openCustomization, closeViaBack, openTooltip, seek }) {
  let checks = 0;
  const saved = () => page.evaluate(() => window.syntheticPreferences().chartDisplay);
  const openAdvanced = async () => { await page.getByRole('button', { name: /Personalización avanzada/ }).click(); await frames(page); };
  const slider = name => page.getByRole('slider', { name, exact: true });
  const key = async (name, value) => { await slider(name).focus(); await slider(name).press(value); await frames(page); };
  const image = () => page.locator('[data-chart-display-preview]').evaluate(c => c.toDataURL());
  const choose = label => page.getByRole('button', { name: new RegExp('^' + label.replace('+', '\\+')) }).click();
  for (const [label, preset, curve] of [['Estándar', 'standard', true], ['Equilibrada', 'balanced', true], ['Moco cervical', 'mucus', false], ['Moco + temperatura', 'mucusTemperature', false]]) {
    await seek('middle');await openTooltip();
    const consulted = await page.evaluate(()=>window.chartTest().activeIndex);
    const original = await saved(), geometry = await snapshot(), before = await metrics();
    await openCustomization(); await choose(label);
    const historyLength = await page.evaluate(() => history.length);
    await openAdvanced();
    if(page.viewportSize().width === 390) {
      await mkdir('.firebase/chart-advanced', {recursive:true});
      await page.screenshot({path:`.firebase/chart-advanced/${preset}.png`});
    }
    assert.equal(await page.evaluate(() => history.length), historyLength); checks++;
    assert.equal(await page.getByRole('dialog').count(), 1); checks++;
    assert.equal(await page.getByRole('slider').count(), curve ? 7 : 6); checks++;
    assert.equal(await slider('Altura de la curva térmica').count(), curve ? 1 : 0); checks++;
    assert.equal(await page.getByRole('button', { name: /^(Oculta|Solo valor|Gráfica)$/ }).count(), 0); checks++;
    const initialImage = await image();
    await key('Días visibles en vertical', 'End');
    assert.equal(await slider('Días visibles en vertical').inputValue(), '10'); checks++;
    assert.notEqual(await image(), initialImage, 'preview updates immediately'); checks++;
    await page.getByRole('button', { name: 'Horizontal', exact: true }).click(); await frames(page);
    assert.equal(await page.locator('[data-chart-display-preview]').getAttribute('data-chart-display-preview'), 'landscape'); checks++;
    await key('Días visibles en horizontal', 'Home');
    await key('Tamaño del texto', 'End');
    await key('Altura relativa de sensación', 'End');
    await key('Altura relativa de apariencia', 'Home');
    if (curve) await key('Altura de la curva térmica', 'End');
    await page.getByRole('button', { name: 'Volver a las configuraciones' }).click(); await frames(page);
    assert.ok(await page.getByText('Personalizada', { exact: false }).count()); checks++;
    await openAdvanced();
    assert.equal(await slider('Tamaño del texto').inputValue(), '16'); checks++;
    assert.equal(await slider('Días visibles en horizontal').inputValue(), '6'); checks++;
    assert.deepEqual(await saved(), original, 'draft does not persist'); checks++;
    assert.deepEqual(await snapshot(), geometry, 'draft does not change chart geometry'); checks++;
    assert.equal((await metrics()).draws, before.draws, 'preview/sliders/back never repaint real chart'); checks++;
    await page.getByRole('button', { name: 'Cancelar', exact: true }).click(); await frames(page, 16);
    assert.deepEqual(await saved(), original); checks++;
    assert.equal((await metrics()).draws, before.draws); checks++;

    await openCustomization(); await choose(label); await openAdvanced();
    await key('Días visibles en vertical', 'Home');
    for (let i = 0; i < 4; i++) await key('Días visibles en vertical', 'ArrowRight');
    await key('Tamaño del texto', 'End');
    await page.evaluate(() => { window.failPreferenceSave = true; });
    await page.getByRole('button', { name: 'Aplicar', exact: true }).click(); await frames(page);
    assert.equal(await page.getByRole('alert').innerText(), 'No se pudo guardar. Inténtalo de nuevo.'); checks++;
    assert.equal(await slider('Días visibles en vertical').inputValue(), '7'); checks++;
    assert.deepEqual(await saved(), original); checks++;
    await page.evaluate(() => { window.failPreferenceSave = false; });
    await page.getByRole('button', { name: 'Aplicar', exact: true }).click(); await frames(page, 24);
    const custom = await saved();
    assert.equal(custom.preset, preset); assert.equal(custom.textSize, 16); assert.equal(custom.days.portrait, 7); checks += 3;
    const model = await page.evaluate(() => window.chartTest().renderModel);
    assert.equal(model.displayConfig.textSize, 16); checks++;
    assert.ok(await page.evaluate(index=>{const {node,getX}=window.chartTest();return getX(index)>=node.scrollLeft&&getX(index)<=node.scrollLeft+node.clientWidth;},consulted),'applied dimensions keep consulted day visible');checks++;
    await openTooltip();checks++;
    if (preset === 'standard') {assert.equal(custom.curveRatio, null); assert.equal(custom.days.landscape, 20); assert.equal(custom.days.landscapeInline, 28); checks += 3;}
    if (!curve) { assert.equal(model.rows.blocks.interpretation.height, 34); checks++; }
    await openCustomization(); await openAdvanced();
    assert.equal(await slider('Tamaño del texto').inputValue(), '16'); checks++;
    assert.equal(await slider('Días visibles en vertical').inputValue(), '7'); checks++;
    await page.getByRole('button', { name: 'Restablecer valores originales' }).click(); await frames(page);
    assert.equal(await slider('Tamaño del texto').inputValue(), preset === 'standard' ? '9' : '12'); checks++;
    assert.deepEqual(await saved(), custom, 'reset does not save'); checks++;
    await closeViaBack();
    assert.equal(await page.getByRole('slider').count(), 0, 'Back returns to cards in same dialog'); checks++;
    assert.equal(await page.getByRole('dialog').count(), 1); checks++;
    await page.getByRole('button', { name: 'Cancelar', exact: true }).click(); await frames(page, 16);
    assert.deepEqual(await saved(), custom); checks++;
    await openCustomization();await openAdvanced();
    await page.getByRole('button', { name: 'Restablecer valores originales' }).click();
    await page.getByRole('button', { name: 'Aplicar', exact: true }).click();await frames(page,24);
    assert.deepEqual(await saved(),normalizeChartDisplayConfig(preset),'reset applies full preset defaults');checks++;
    // Explicit card selection discards customization; restore legacy Standard.
    await openCustomization(); await choose('Estándar');
    await page.getByRole('button', { name: 'Aplicar', exact: true }).click(); await frames(page, 24);
    assert.equal((await saved()).textSize, 9); checks++;
  }
  return checks;
}
