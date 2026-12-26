// Run after parity.mjs. Use only the controlled QA output and the JSON
// measurements on disk. Works without a web server, external fonts or scripts.
import { readFile, writeFile } from "node:fs/promises";
import { join } from "node:path";

const folder = process.argv[2] || process.env.INFRA_EVIDENCE;
if (!folder) throw Error("Indique a pasta com o resultado da paridade.");
const data = JSON.parse(await readFile(join(folder, "paridade.json"), "utf-8"));
const views = {
  geral: "Vista aérea",
  pavilhoes: "Frente dos pavilhões",
  interior: "Interior do pavilhão",
  rural: "Exporural",
  gastronomia: "Pontos de alimentação",
};
const keys = Object.keys(views);
const total = (key) =>
  keys.reduce((n, v) => n + data[v][key], 0).toLocaleString("pt-BR");
const info = keys.map((k) => ({
  k,
  label: views[k],
  delta: data[k].unequal,
  base: data[k].base?.unequal,
  indicators: data[k].indicators?.unequal,
  pixels: data[k].pixels,
}));
const reference = data.referenceCommit;
if (reference && !/^[0-9a-f]{40}$/.test(reference))
  throw Error("Revisão de origem inválida.");
const mode = reference
  ? `<div class="mode"><label>Comparar
  <select id="mode">
    <option value="delta">Gestão e Infraestrutura</option>
    <option value="base">Gestão antes e depois</option>
    <option value="indicators">Gestão com indicadores antes e depois</option>
  </select></label><span>Referência ${reference.slice(0, 8)}</span></div>`
  : "";
const html = `<!doctype html>
<html lang="pt-BR"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Fenasoja · Conferência do parque</title>
<style>
*{box-sizing:border-box}body{margin:0;background:#eff3f7;color:#102640;font:16px/1.5 system-ui,sans-serif}
header{background:#071c38;color:white;padding:22px max(5%,calc((100% - 1366px)/2));display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:18px}
header p{margin:0;color:#c7d5ef;font-size:14px}header b{color:#ffda77;font-variant-numeric:tabular-nums}small{font-weight:630}
h1{font-size:clamp(22px,3.6vw,34px);letter-spacing:-.03em;margin:.2em 0}
main{margin:20px auto;width:min(1366px,94%)}nav,.actions,footer{display:flex;gap:6px;align-items:center;flex-wrap:wrap}
button,a{font:inherit;font-weight:620;font-size:.9rem;min-height:44px;display:inline-flex;align-items:center;padding:8px 14px;border:1px solid #bdcce2;background:white;color:#103160;border-radius:.75rem;text-decoration:none;cursor:pointer}
:focus-visible{outline:3px solid #6144d8;outline-offset:2px}
[aria-pressed=true]{background:#112d56;color:white;border-color:#112d56}nav{margin-bottom:16px}
article{background:#fff;border:1px solid #d0dbe5;padding:clamp(9px,1.8vw,20px);border-radius:18px}
p{max-width:92ch}figure{position:relative;margin:0;overflow:hidden;border-radius:10px;background:#061833;aspect-ratio:1366/768}
img{display:block;width:100%;height:100%;object-fit:contain}#front{position:absolute;inset:0;clip-path:inset(0 50% 0 0)}#edge{position:absolute;inset-block:0;left:50%;width:3px;background:#ffca32}
figure span{position:absolute;top:10px;border-radius:.45rem;background:#071c38ee;padding:6px 12px;color:white;font-weight:650;font-size:clamp(11px,1.5vw,15px)}
#left{left:10px}#right{right:10px}[hidden]{display:none!important}input{width:100%;height:44px;margin:0;accent-color:#1a3b6c}
.actions{margin-bottom:14px;justify-content:space-between}footer{justify-content:space-between;margin-top:16px}footer a{background:transparent}#meta{font-weight:680;color:#15575c;font-variant-numeric:tabular-nums}
.mode,.mode label{display:flex;align-items:center;gap:8px 14px;flex-wrap:wrap;min-width:0}.mode{margin:2px 0 13px;justify-content:space-between;color:#445872;font-size:14px}
.mode select{max-width:100%;min-height:44px;padding:6px 12px;font:inherit;font-weight:600;color:#102640;border:1px solid #bdcce2;border-radius:10px;background:white}
.mode select:focus-visible{outline:3px solid #335bce;outline-offset:2px}
</style></head>
<body><header><div><small>FENASOJA · HOMOLOGAÇÃO</small><h1>Conferência da base 3D</h1><p>Gestão e Infraestrutura · 1.366 × 768 · Escala 1</p></div>
<div><b id="total">${total("unequal")} pixels diferentes</b><p>${total("pixels")} pixels em cinco vistas</p></div></header>
<main><nav aria-label="Cenário"></nav>
<article>${mode}<div class="actions"><span role="status" id="meta"></span><div><button id="split" aria-pressed="true">Comparar</button> <button id="diff" aria-pressed="false">Diferença</button></div></div>
<figure><img id="back" alt=""><img id="front" alt=""><div id="edge"></div><span id="left">Gestão</span><span id="right">Infraestrutura</span></figure>
<input type="range" min="0" max="100" value="50" id="cut" aria-label="Porção da imagem da Gestão">
<footer><a id="source" href="">Gestão com indicadores ↗</a><a id="park" href="">Base da Gestão ↗</a><a id="infra" href="">Base da Infraestrutura ↗</a>${reference ? '<a id="old" href="">Gestão anterior ↗</a>' : ""}<a href="paridade.json">Medições ↗</a></footer></article>
<p>Use o controle deslizante para comparar as vistas. Na diferença, cada ponto preto indica pixels idênticos. O contraste das diferenças é ampliado cinco vezes.</p>
<p>A referência 2026.4 usa a geometria local das revisões do parque e ocupação neutra de teste. As duas cenas foram capturadas sem indicadores comerciais e sem camadas operacionais, com câmera, luz e resolução iguais. Os arquivos da Gestão com indicadores registram a renderização anterior à desativação dessas placas.</p>
</main>
<script>
const data=${JSON.stringify(info)},byId=id=>document.getElementById(id)
const nav=document.querySelector('nav'),bar=byId('cut')
let active=0,delta=false
function move(){const v=Number(bar.value);byId('front').style.clipPath='inset(0 '+(100-v)+'% 0 0)';byId('edge').style.left=v+'%';byId('left').hidden=delta||v<26;byId('right').hidden=delta||v>74}
function render(){
 const r=data[active]
 for(const [i,b] of [...nav.children].entries())b.setAttribute('aria-pressed',String(i===active))
 const field=byId('mode')?.value||'delta',before=field!=='delta',sales=field==='indicators'
 const suffix=sales?'-com-indicadores':''
 const left=before?'Antes':'Gestão',right=before?'Depois':'Infraestrutura'
 const plain=before?'gestao'+suffix:'infra',pixels=before?'diferenca-'+(sales?'indicadores':'base'):'diferenca'
 byId('total').textContent=data.reduce((sum,v)=>sum+v[field],0).toLocaleString('pt-BR')+' pixels diferentes'
 byId('meta').textContent=r.label+' · '+r[field]+' de '+r.pixels.toLocaleString('pt-BR')+' pixels diferentes'
 byId('back').src=r.k+'-'+(delta?pixels:plain)+'.png'
 byId('back').alt=r.label+' · '+(delta?'Diferença':right)
 byId('front').src=r.k+'-'+(before?'anterior'+suffix:'gestao')+'.png'
 byId('front').alt=r.label+' · '+left
 byId('left').textContent=left;byId('right').textContent=right
 bar.setAttribute('aria-label','Porção da imagem à esquerda · '+left)
 if(byId('old'))byId('old').href=r.k+'-anterior'+suffix+'.png'
 byId('source').href=r.k+'-gestao-com-indicadores.png'
 byId('park').href=r.k+'-gestao.png'
 byId('infra').href=r.k+'-infra.png'
 byId('front').hidden=byId('edge').hidden=bar.hidden=delta
 byId('split').setAttribute('aria-pressed',String(!delta))
 byId('diff').setAttribute('aria-pressed',String(delta))
 move()
}
data.forEach(({label},i)=>{const b=document.createElement('button');b.textContent=label;b.onclick=()=>{active=i;render()};nav.append(b)})
byId('split').onclick=()=>{delta=false;render()}
byId('diff').onclick=()=>{delta=true;render()}
byId('mode')?.addEventListener('change',render)
bar.oninput=move
render()
</script></body></html>`;
await writeFile(join(folder, "Comparar.html"), html);
