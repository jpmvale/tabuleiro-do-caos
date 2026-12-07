// Prints fixos do jogo (lobby, espera, tabuleiro, minigame) com um Chromium sem tela.
// Uso: node tools/fotos.js /tmp/fotos   (precisa do playwright instalado na máquina)
import { spawn } from 'node:child_process';
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
let pw;
try { pw = require('playwright'); } catch { pw = require(require('node:child_process').execSync('npm root -g').toString().trim() + '/playwright'); }
const OUT = process.argv[2] || '/tmp/fotos';
const PORT = 19000 + Math.floor(Math.random() * 500);
const srv = spawn(process.execPath, ['server/index.js'], { env: { ...process.env, PORT, TEMPO: '0.3', MG_SEC: '30' }, stdio: ['ignore', 'pipe', 'inherit'] });
await new Promise(r => srv.stdout.once('data', r));
const browser = await pw.chromium.launch();
const page = await browser.newPage({ viewport: { width: 1360, height: 800 } });
const errs = []; page.on('pageerror', e => errs.push(String(e))); page.on('console', m => m.type() === 'error' && errs.push(m.text()));
await page.goto(`http://localhost:${PORT}/`);
await page.fill('#name', 'Fotógrafo');
await page.waitForTimeout(400);
await page.screenshot({ path: `${OUT}/1-lobby.png` });
if (process.env.TABULEIRO) await page.selectOption('#boardSel', process.env.TABULEIRO);
await page.click('#playNew');
await page.waitForSelector('#game:not(.hidden)');
for (let i = 0; i < 5; i++) { await page.click('[data-a="bot+"]'); await page.waitForTimeout(120); }
await page.screenshot({ path: `${OUT}/2-espera.png` });
await page.click('[data-a="start"]');
await page.waitForTimeout(500);
await page.keyboard.press('Space');
await page.waitForFunction(() => document.querySelector('#tPhase').textContent.includes('Tabuleiro'), null, { timeout: 20000 });
await page.waitForTimeout(800);
await page.screenshot({ path: `${OUT}/3-tabuleiro.png` });
await page.click('#mapBtn'); await page.waitForTimeout(1200);
await page.screenshot({ path: `${OUT}/3b-mapa.png` });
await page.click('#mapBtn');
// joga a própria vez quando chegar
const t0 = Date.now();
while (Date.now() - t0 < 60000) {
  if (await page.$('[data-a="roll"]')) { await page.screenshot({ path: `${OUT}/4-minha-vez.png` }); await page.click('[data-a="roll"]'); await page.waitForTimeout(700); await page.screenshot({ path: `${OUT}/5-dado.png` }); break; }
  await page.waitForTimeout(200);
}
await page.waitForFunction(() => document.querySelector('#tPhase').textContent.includes('Minigame'), null, { timeout: 90000 });
await page.waitForTimeout(5000);
await page.keyboard.press('Space');
await page.screenshot({ path: `${OUT}/6-minigame.png` });
for (const k of ['5', '0', 'Enter']) await page.keyboard.press(k); // chute no Cofre (nos outros não faz nada)
await page.waitForTimeout(+(process.env.FOTO_MG2 || 6000)); // FOTO_MG2: ms até o segundo print do minigame
await page.screenshot({ path: `${OUT}/6b-minigame.png` });
await page.waitForFunction(() => document.querySelector('#tPhase').textContent.includes('Prêmios'), null, { timeout: 60000 });
await page.screenshot({ path: `${OUT}/7-premios.png` });
console.log(errs.length ? `erros no navegador:\n${errs.join('\n')}` : 'sem erros no navegador');
await browser.close(); srv.kill(); process.exit(errs.length ? 1 : 0);
