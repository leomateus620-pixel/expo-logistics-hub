// Synthetic, offline component showcase. No login, deployed API, browser profile or microphone.
const { chromium } = require('playwright');
const path = require('node:path');
const fs = require('node:fs');
const { execFileSync } = require('node:child_process');
const assert = require('node:assert/strict');
const { build } = require('esbuild');
const output = process.env.AI_QA_RESULTS || path.join(require('node:os').tmpdir(), 'fenasoja-visual');
const source = path.resolve('src/features/fenasoja-ai');
const ffmpeg = process.env.AI_QA_FFMPEG || 'ffmpeg';
const image = (name) => 'data:image/webp;base64,' + fs.readFileSync(name).toString('base64');
fs.mkdirSync(output, { recursive: true });

const stage = (
  mobile,
) => `<!doctype html><html lang="pt-BR" class="${mobile ? 'dark' : ''}"><meta charset="utf-8">
<title>Fenasoja AI · Cartão executivo</title>
<style>
*{box-sizing:border-box}
body{min-height:100vh;margin:0;font-family:Inter,system-ui,sans-serif;color:#f2fbff;background:
 linear-gradient(${mobile ? '180deg' : '90deg'},#061e33de, #061e3352),
 url('${image('public/portal/soybean-atmosphere-2028-' + (mobile ? 'portrait' : 'landscape') + '.webp')}') center center /cover fixed}
main{display:flex;flex-direction:column;justify-content:center;align-items:start;height:100vh;padding-left:6vw}
main h1{font-size:56px;line-height:1.07;letter-spacing:-.035em;font-weight:600;margin:24px 0}
.brand{display:flex;align-items:center;gap:12px;color:#ffe498;font-size:17px;font-weight:600}
.brand img{width:44px}
main p{font-size:18px;line-height:1.6;margin:0}
main small{font-size:14px;line-height:1.6}
.evidence{position:fixed;bottom:32px;color:#d4ece8}
@media(max-width:600px){
 main{height:auto;padding:16px}
 .brand{font-size:14px;gap:7px}
 .brand img{width:25px}
 main h1, main p{display:none}
 .evidence{position:static;font-size:12px;margin-top:5px}
}
${fs.readFileSync(path.join(source, 'assistant.css'), 'utf8')}
</style>
<main><div class="brand"><img alt="" src="${image('src/assets/brand/fenasoja-symbol-144.webp')}">Fenasoja 2028</div>
<h1>O resumo<br>do Fabiano</h1>
<p>15 de dezembro de 2026<br>Comercial da semana e Agenda de novembro</p>
<small class="evidence">Dados fictícios · ${mobile ? 'Sem som · Movimento reduzido' : 'Voz sintética de teste · Kokoro pf_dora'}</small>
</main><div id="assistant"></div></html>`;

// Bundle just the product's card, orb, movement and PCM player. Actions stop at the boundary.
const scene = `
import {useRef,useState} from 'react';
import {createRoot} from 'react-dom/client';
import {DailyCard} from './Daily';
import {Sunrise} from './Orb';
import {useDailyMotion} from './useDailyMotion';
import {playStream} from './voice/output';

const stock={
 kind:'progress',title:'Situação atual',detail:'espaços comercializáveis',
 period:'14 a 15 de dezembro de 2026',scope:'Visão interna',source:'Dashboard Comercial',action:'Abrir comercial',
 total:860,sold:413,open:38,negotiating:72,available:320,week:{sales:8,spaces:12,opened:4,previous:5,contracts:6},
};
const month={
 kind:'month',title:'eventos concluídos',detail:'Participações por comissão',
 period:'Novembro de 2026',scope:'Eventos visíveis',source:'Agenda Fenasoja',action:'Conferir mês',
 total:76,leaders:[{name:'Comissão Norte',count:32},{name:'Comissão Sul',count:32}],ranking:'participations',
};
const levels={input:0,output:0};
function Demo() {
 const [mode,setMode]=useState('compact');
 const [playback,setPlayback]=useState('quiet');
 const [partial,setPartial]=useState(false);
 const ref=useRef(null);
 const active=useRef(null);
 useDailyMotion(ref,mode,true);
 window.openSample=async pcm=>{
   setMode('welcome');
   if(!pcm)return;
   setPlayback('preparing');
   const audio=new AudioContext();
   const controller=new AbortController();
   active.current=controller;
   const bytes=Uint8Array.from(atob(pcm), c=>c.charCodeAt(0));
   await new Promise(resolve=>setTimeout(resolve,450));
   try {
     await playStream(new Response(bytes).body,audio,levels,1,controller.signal,()=>{
       window.audioStart=performance.now();
       setPlayback('speaking');
     });
   } finally {
     active.current=null;
     setPlayback('quiet');
     await audio.close();
   }
 };
 window.partialSample=()=>{setPartial(true); setMode('welcome')};
 const card={
   type:'daily',headline:'Bom dia, Fabiano!',
   body:'Aqui é a Fenasoja AI. '+(partial?'Já dá para conferir o mês passado na Agenda.':'Separei o comercial e o fechamento da Agenda.'),
   voiceLabel:'Fenasoja AI · voz sintética',sections:partial?[month]:[stock,month],
 };
 const c={
   mode,voice:{playback},
   reply:{voice:true,asOf:'2026-12-15T12:47:00Z',localReading:'Dados de laboratório.'},options:{textOnly:innerWidth<600},
   minimize(){active.current?.abort();setMode('compact')},
   daily(command,index){window.selected=[command,index]},
 };
 return <aside ref={ref} aria-label="Fenasoja AI" className="fa-shell" data-mode={mode} data-phase={playback} data-short="true">
  <div className="fa-orb" aria-hidden><Sunrise phase={playback} levels={levels} small /></div>
  {mode==='compact'?<button className="fa-launch" aria-label="Abrir Fenasoja AI"><span>Fenasoja AI</span></button>:<DailyCard c={c} card={card}/>}
 </aside>
}
createRoot(document.getElementById('assistant')).render(<Demo/>);
`;

async function record(browser, app, mobile) {
  const name = mobile ? 'mobile' : 'desktop';
  const size = mobile ? { width: 390, height: 844 } : { width: 1100, height: 810 };
  const context = await browser.newContext({
    viewport: size,
    recordVideo: { dir: output, size },
    reducedMotion: mobile ? 'reduce' : 'no-preference',
    locale: 'pt-BR',
    serviceWorkers: 'block',
  });
  await context.route('**/*', (route) => route.abort());
  const page = await context.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.setContent(stage(mobile));
  await page.addScriptTag({ content: app });
  await page.waitForSelector('.fa-launch');
  const snap = (suffix) => page.screenshot({ path: path.join(output, name + '-' + suffix + '.png') });
  const at = await page.evaluate(() => performance.now());
  await page.waitForTimeout(1000);
  const pcm = mobile
    ? null
    : execFileSync(ffmpeg, [
        '-loglevel',
        'error',
        '-i',
        path.join(output, 'intro.wav'),
        '-ar',
        '24000',
        '-ac',
        '1',
        '-f',
        's16le',
        '-',
      ]).toString('base64');
  await page.evaluate((pcm) => {
    window.audio = window.openSample(pcm);
  }, pcm);
  await page.waitForSelector('[data-kind=progress]');
  await page.waitForTimeout(1100);
  await snap('comercial');
  await page.evaluate(() => window.audio);
  await page.waitForTimeout(800);
  const agenda = page.getByRole('button', { name: /Agenda.*76 eventos/ });
  await agenda.focus();
  await page.waitForTimeout(420);
  await agenda.press('Enter');
  await page.waitForTimeout(900);
  await snap('agenda');
  await page.waitForTimeout(1700);
  await page.getByRole('button', { name: 'Conferir mês' }).click();
  assert.deepEqual(await page.evaluate(() => window.selected), ['open', 1]);
  await page.getByRole('button', { name: 'Recolher saudação' }).click();
  await page.waitForTimeout(700);
  const end = await page.evaluate(() => performance.now());
  const start = await page.evaluate(() => window.audioStart);
  await page.evaluate(() => window.partialSample());
  await page.waitForSelector('[data-kind=month]');
  await page.waitForTimeout(720);
  assert.equal(await page.getByText('Abrir comercial').count(), 0);
  await snap('parcial');
  assert.deepEqual(errors, []);
  const video = await page.video().path();
  await context.close();
  const delay = Math.max(0, Math.round(start - at));
  const audio = mobile
    ? []
    : [
        '-i',
        path.join(output, 'intro.wav'),
        '-af',
        'adelay=' + delay + ':all=1',
        '-c:a',
        'aac',
        '-b:a',
        '80k',
      ];
  execFileSync(ffmpeg, [
    '-loglevel',
    'error',
    '-y',
    '-ss',
    String(at / 1000),
    '-i',
    video,
    ...audio,
    '-t',
    String((end - at) / 1000),
    '-c:v',
    'libx264',
    '-crf',
    '17',
    '-pix_fmt',
    'yuv420p',
    '-movflags',
    '+faststart',
    path.join(output, name + '.mp4'),
  ]);
  fs.unlinkSync(video);
}
function synthesizeSample() {
  assert(process.env.AI_QA_STUDIO, 'AI_QA_STUDIO deve apontar para os modelos de teste offline');
  execFileSync(process.env.AI_QA_PYTHON || 'python3', [
    '-c',
    `
from kokoro_onnx import Kokoro
from pathlib import Path
import sys
import numpy as np
import soundfile as sf
root=Path(sys.argv[1])
voice=Kokoro(root/'kokoro-v1.0.onnx', root/'voices-v1.0.bin')
audio,rate=voice.create('Bom dia, Fabiano! Aqui é a Fena Soja, êi ái. Separei o comercial e o fechamento da agenda.', voice='pf_dora',lang='pt-br',speed=1.07)
audio*=min(4,.83/np.max(np.abs(audio)))
sf.write(sys.argv[2], audio, rate, format='WAV',subtype='PCM_16')
`,
    process.env.AI_QA_STUDIO,
    path.join(output, 'intro.wav'),
  ]);
}
(async () => {
  synthesizeSample();
  const { outputFiles } = await build({
    stdin: { contents: scene, resolveDir: source, loader: 'tsx' },
    jsx: 'automatic',
    format: 'iife',
    bundle: true,
    write: false,
    define: { 'process.env.NODE_ENV': '"production"' },
  });
  const browser = await chromium.launch({
    headless: true,
    executablePath: process.env.AI_QA_CHROMIUM,
    args: ['--autoplay-policy=no-user-gesture-required'],
  });
  try {
    for (const mobile of [false, true]) await record(browser, outputFiles[0].text, mobile);
  } finally {
    await browser.close();
  }
})();
