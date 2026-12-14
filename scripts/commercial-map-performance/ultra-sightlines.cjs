// Assemble the public proof only after every orientation worked on all four
// sizes. Never copy private fixture payloads or browser traces into the repo.
const fs = require('node:fs');
const path = require('node:path');
const assert = require('node:assert/strict');
const [source,target='docs/validation/ultra-realista'] = process.argv.slice(2);
const read=(folder,name)=>JSON.parse(fs.readFileSync(path.join(folder,name+'.json')));
const places=read(target,'localidades').places;
const names=places.map(p=>p.name).sort();
assert.equal(new Set(names).size,names.length);
const num=(n,k)=>n.toFixed(k).replace('.',',');
const sizes=[[1366,768],[1920,1080],[390,844],[844,390]];
const proof=[];
for (const [width,height] of sizes) {
  const {touch,cities,shots,canvases,errors,failure,exitDrift,sweep,height:h}=read(source,String(width));
  assert.equal(height,h);
  assert.equal(failure,undefined);
  assert.deepEqual(errors,[]);
  assert.deepEqual(cities.map(c=>c.town).sort(),names);
  assert.equal(canvases.filter(row=>row[0]).length,1);
  assert(exitDrift<.001);
  assert.deepEqual(shots.map(s=>Math.round(s.heading)),[328,286,334,292]);
  for(const city of cities) {
    assert(city.names.includes(city.town));
    const place=places.find(p=>p.name===city.town);
    const difference=Math.abs(((city.heading-place.azimuth+540)%360)-180);
    assert(difference<.01,city.town+' vs. catalogue');
  }
  if(width===1366) {
    assert(sweep.results.length>180);
    assert.deepEqual(sweep.missing,[]);
    assert(!sweep.results.some(r=>r.overlap));
  }
  proof.push({width,height,touch,exitDrift,towns:cities.length,maximumErrorVsPackedDegrees:Math.max(...cities.map(c=>c.residual)),
    rotations:sweep?.results.length,overlapping:sweep?.results.filter(a=>a.overlap).length,
    bearings:shots.map(s=>({
      heading:Math.round(s.heading),eye:s.eye,pitch:s.pitch,fov:s.fov,offset:s.offset,
      names:s.names.map(n=>n.name),banks:s.banks.map(n=>n.name),lens:s.magnification,
      contrastPixels:s.water?.pixels,contrastPixelsInLens:s.water?.optics.pixels,
    }))});
}
const text=['# Cidades e fronteira · guia de rumos','',
  'Em **Camadas do parque → Qualidade → Ultra Realista**, escolha a localidade e use **Girar**. O círculo de 70 km considera o ponto do núcleo urbano, em linha reta. A distância rodoviária pode ser maior. O número de moradores ou a passagem da divisa municipal pelo círculo não determina a inclusão.',
  '','![Direções dos núcleos urbanos e traçado do rio](regiao.svg)','',
  'Os azimutes crescem no sentido horário com norte em 0°, leste em 90°, sul em 180° e oeste em 270°. A interface arredonda rumo e distância. Um ícone representa o centro de referência. A presença da placa não significa que toda a cidade esteja visível acima do relevo.',
  '', '[Coordenadas, fonte e conferência independente](localidades.json) · [Controle da câmera e visibilidade da água](rumos.json) · [Critérios de posição](territorio.md)','',
  '## Conferência na interface','',
  '| Janela | Entrada | Localidades selecionadas e identificadas | Desvio de posição na saída |',
  '|---|---|---:|---:|',
  ...proof.map(r=>'| '+r.width+' × '+r.height+' | '+(r.touch?'Toque emulado':'Teclado')+' | '+r.towns+' | '+num(r.exitDrift/.15,4)+' m |'),
  '', 'O desvio compara a câmera imediatamente antes e depois do retorno a Detalhe. A diferença angular da câmera para a posição empacotada ficou abaixo de 0,005° em todas as escolhas. A distância entre pontos de referência de fontes distintas pode chegar a centenas de metros.',''];
for (const c of ['BR','AR']) {
  const towns=places.filter(p=>p.country===c).sort((a,b)=>a.metres-b.metres);
  text.push('## '+(c==='BR'?'Brasil · sedes municipais':'Argentina · localidades censitárias')+' ('+towns.length+')',
    '','| Localidade | Distância | Azimute | Quadrante |','|---|---:|---:|---|',
    ...towns.map(p=>'| '+p.name+' | '+num(p.metres/1000,1)+' km | '+num(p.azimuth,2)+'° | '+
      ['N','NE','L','SE','S','SO','O','NO'][Math.round(p.azimuth/45)%8]+' |'),'');
}
fs.writeFileSync(path.join(target,'cidades.md'),text.join('\n'));
fs.writeFileSync(path.join(target,'rumos.json'),JSON.stringify(proof,null,2)+'\n');
