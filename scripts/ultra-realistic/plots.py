"""Accessible vector reports. SVG coordinates are chart coordinates only."""
import html
import json
from pathlib import Path
import sys

import numpy as np
import shapely as sh

from geo import AXES, local
from horizon import DISK, streams

INK, SECONDARY, TEAL, OCHRE, LIGHT, SKY = '#122f3d','#485f67','#00685c','#9a4c22','#f4f6f2','#097ba3'
FONT = "system-ui, sans-serif"


def number(x,precision=0):
    return f'{x:,.{precision}f}'.replace(',','·').replace('.',',').replace('·','.')


class Chart:
    def __init__(self,title,sub,width,height):
        self.items = [f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 {width} {height}" role="img" '
                      f'aria-labelledby="title sub" style="font-family:{FONT}"><title id="title">{title}</title>'
                      f'<desc id="sub">{sub}</desc>']
        self.box(0,0,width,height,LIGHT)
        self.text(46,44,'FENASOJA  2028     /     SANTA ROSA     /     MAPA COMERCIAL',14,TEAL,730)
        self.text(44,95,title,39,INK,740)
        self.text(46,134,sub,19,SECONDARY,450)

    def text(self,x,y,label,size=15,ink=INK,weight=500,align='start'):
        self.items.append(f'<text x="{x:.1f}" y="{y:.1f}" text-anchor="{align}" fill="{ink}" '
                          f'font-size="{size}" font-weight="{weight}">{html.escape(str(label))}</text>')

    def box(self,x,y,w,h,fill,corner=0):
        self.items.append(f'<rect x="{x:.1f}" y="{y:.1f}" width="{w:.1f}" height="{h:.1f}" rx="{corner}" fill="{fill}"/>')

    def dot(self,x,y,r,color,outline='none',name=''):
        self.items.append(f'<circle cx="{x:.1f}" cy="{y:.1f}" r="{r}" fill="{color}" stroke="{outline}">'
                          f'<title>{html.escape(name)}</title></circle>')

    def line(self,pts,color,width=1,fill='none',kind='polyline'):
        coords = ' '.join(f'{x:.1f},{y:.1f}' for x,y in pts)
        self.items.append(f'<{kind} points="{coords}" stroke-width="{width}" fill="{fill}" stroke="{color}"/>')

    def save(self,path):
        path.write_text('\n'.join(self.items+['</svg>'])+'\n')


def grid(doc,data):
    chart = Chart('Cobertura por bloco de terreno',
        'Cada quadro amplia um nível independente. A área central vazia já aparece no nível anterior. '
        'A orientação segue os eixos X e Z da planta.',1760,1235)
    for level in range(7):
        ox,oy = 42+422*(level%4),168+479*(level//4)
        chart.box(ox,oy,404,454,'white',14)
        tiles = [b for b in data['blocks'] if b['tile'][0]==level]
        total = sum(t['roofs'] for t in tiles)
        chart.text(ox+15,oy+32,f'Nível {level}   ·   ±{number(tiles[0]["width"]*2/1000,3)} km',21)
        chart.text(ox+15,oy+54,f'{len(tiles)} blocos  /  {number(total)} volumes',15,SECONDARY)
        for b in tiles:
            _,r,c = b['tile']
            x,y = ox+13+95*c,oy+69+95*r
            a,p,e,t = b['heightSources']
            darkness = 0 if not b['roofs'] else min(1,np.log10(b['roofs']+1)/4)
            color = '#' + ''.join(f'{v:02x}' for v in
                np.round(np.array([230,240,236])-np.array([219,139,147])*darkness).astype(int))
            fg = 'white' if darkness>.57 else INK
            chart.box(x,y,90,90,color,7)
            chart.text(x+8,y+19,str(b['resolution'])+' m',13,fg)
            chart.text(x+8,y+47,number(b['roofs']),21,fg,720)
            if b['roofs']:
                chart.text(x+8,y+67,f'{a+p} ref.',12,fg)
                chart.text(x+8,y+82,f'{number(100*e/b["roofs"])}% alt.',12,fg)
            else:
                chart.text(x+8,y+72,'solo',12,fg)
    x,y = 1308,647
    chart.box(x,y,404,454,INK,14)
    chart.text(x+23,y+46,'Como ler cada bloco',23,'white',720)
    a,p,e,t = np.sum([b['heightSources'] for b in data['blocks']],axis=0)
    rows = [
        ('18 a 1.152 m','Espaçamento entre amostras da malha'),
        (f'{number(a+p+e+t)} volumes','Número em destaque por bloco'),
        (f'{number(a+p)} ref.','Altura declarada ou pavimentos'),
        (f'{number(e)} alt.','Estimativas por imagem, em percentual'),
        (f'{number(t)} por tipologia','Demais volumes, com menor confiança'),
    ]
    for i,(big,small) in enumerate(rows):
        chart.text(x+23,y+105+69*i,big,19,'#b8ead8',660)
        chart.text(x+23,y+129+69*i,small,15,'white',430)
    chart.text(44,1151,'As bordas de níveis diferentes usam amostras comuns. O tamanho físico do bloco dobra a cada nível. O recorte visual termina fora do raio de 70 km.',18,INK)
    chart.text(44,1187,'As contagens excluem o cadastro local. Ausência de volume na malha distante não significa ausência de ocupação no terreno.',17,SECONDARY)
    chart.save(doc/'blocos.svg')


def terrain(doc):
    chart = Chart('Perfis radiais a cada 30°',
        'Cotas em metros em relação à tangente do parque, com curvatura terrestre. O eixo vertical do gráfico é ampliado. A cena conserva a escala vertical.',1650,1320)
    sample = np.loadtxt(doc/'cortes.csv',delimiter=',',skiprows=1)
    for index in range(12):
        ox,oy = 44+522*(index%3),174+260*(index//3)
        chart.box(ox,oy,507,246,'white',12)
        rows = sample[sample[:,0]==index*30]
        chart.text(ox+21,oy+33,f'{index*30}°',21,INK,720)
        if np.any(rows[:,-1]):
            r=rows[rows[:,-1]>0,1].min()/1000
            chart.text(ox+488,oy+31,f'Rio Uruguai   ·   {number(r,1)} km',15,SKY,640,'end')
        x = 53+ox+rows[:,1]*.00618
        y = 91+oy-rows[:,3]*.16
        mesh = 91+oy-rows[:,4]*.16
        chart.box(x[499],oy+48,x[-1]-x[499],154,'#edf6fa')
        for val in (0,-300,-600):
            chart.text(ox+45,oy+96-val*.16,number(val),12,SECONDARY,430,'end')
            chart.line([(x[0],oy+91-val*.16),(x[-1],oy+91-val*.16)],'#c9d4d2')
        for mark in (5,15,50,70):
            p=x[mark*10-1]
            chart.line([(p,oy+48),(p,oy+203)],'#c9d4d2')
            chart.text(p,oy+225,mark,14,SECONDARY,550,'middle')
        chart.line(zip(x[::2],y[::2]),'#da814d',1.8)
        chart.line(zip(x[::2],mesh[::2]),TEAL,1.4)
        for j in np.where(rows[:,-1])[0]:
            chart.dot(x[j],mesh[j],2,SKY)
    for i,(title,color) in enumerate([('Superfície GLO-30 filtrada','#bc6028'),('Malha do produto',TEAL),('Leito do rio',SKY)]):
        x=59+342*i
        chart.box(x,1250,34,5,color)
        chart.text(x+48,1257,title,17,INK)
    chart.text(1593,1257,'Distância geodésica ao parque, em km',17,SECONDARY,450,'end')
    chart.save(doc/'perfis.svg')


def regional(doc,raw,data,places):
    chart = Chart('Da Benvenuto à fronteira',
        'A distância segue a geodésica a partir da origem ajustada do parque. Cada ponto marca uma sede municipal ou localidade censitária.',1600,1120)
    ox,oy,k=509,627,434/70000
    def xy(x,z):
        e,n = AXES@[x,z]
        return ox+e*k,oy-n*k
    def geographic_xy(place):
        x,z = local(place['lon'],place['lat'])
        return xy(x,z)
    chart.dot(ox,oy,434,'#dae9e2','#b7c9c1')
    chart.dot(ox,oy,k*50000,'#ecf1ea')
    river,_,_,arg=streams(raw,sh.box(-76000,-76000,76000,76000))
    for zone in sh.get_parts(arg.intersection(DISK).simplify(160)):
        chart.line([xy(*pt) for pt in zone.exterior.coords],'none',0,'#e6dbc7','polygon')
    for i in range(0,360,30):
        degree=np.deg2rad(i)
        u,v=np.sin(degree),-np.cos(degree)
        chart.line([(ox,oy),(ox+u*434,oy+v*434)],'#b9cfc6')
        label = {0:'N · 0°',90:'L',180:'S',270:'O'}.get(i,str(i)+'°')
        chart.text(ox+u*458,oy+v*458+5,label,16,INK,600,'middle')
    for r in [5,15,50,70]:
        chart.dot(ox,oy,k*r*1000,'none','#9dbab0')
        chart.text(ox+7,oy+r*1000*k-6,str(r)+' km',14,SECONDARY)
    for part in sh.get_parts(river.intersection(DISK).simplify(80)):
        chart.line([xy(*pt) for pt in part.exterior.coords],SKY,1,SKY,'polygon')
    for site in places:
        u,v=geographic_xy(site)
        chart.dot(u,v,4.5,TEAL if site['country']=='BR' else OCHRE,'white',site['name'])
    for az in (328,286):
        a=np.deg2rad(az)
        chart.line([(ox,oy),(ox+np.sin(a)*434,oy-np.cos(a)*434)],SKY,1.6)
    chart.dot(ox,oy,8,INK,'white')
    chart.text(ox+14,oy+4,'Parque',17,INK,740)
    annotations=[
        ('Porto Mauá',19,28),('Alba Posse',-13,-34),('Porto Vera Cruz',29,33),
        ('Panambí',-17,-26),('Santo Ângelo',13,1),('Giruá',10,15),
        ('Tuparendi',12,7),('Três de Maio',13,-8),('Horizontina',13,2),
        ('Campina das Missões',12,18),('Cerro Largo',-16,3)]
    for name,dx,dy in annotations:
        site = next(a for a in places if a['name']==name)
        x,y=geographic_xy(site)
        if abs(dy)>15:
            chart.line([(x,y),(x+dx*.79,y+dy-(7 if dy>0 else 0))],SECONDARY,1)
        chart.text(x+dx,y+dy,name,15,INK,690,'start' if dx>=0 else 'end')
        chart.items[-1] = chart.items[-1].replace('<text ', '<text stroke="#f6f6ed" stroke-width="3" paint-order="stroke" ')
    chart.box(1022,185,530,403,'white',18)
    chart.text(1050,230,'Pontos do horizonte',25,INK,740)
    chart.text(1050,267,'49 sedes no Brasil',19,TEAL,680)
    chart.text(1050,298,'18 localidades na Argentina',19,OCHRE,680)
    chart.text(1050,347,'Rio Uruguai',21,SKY,690)
    chart.text(1050,380,'35,7 km até a margem mais próxima',17)
    chart.text(1050,408,'218,6 km de divisa dentro do recorte',17)
    chart.text(1050,436,'134,0 km² de lâmina de água cartografada',17)
    chart.text(1050,493,'O anel externo inclui a faixa de 50 a 70 km.',17,SECONDARY)
    chart.text(1050,522,'A linha de visão depende da altura da câmera.',17,SECONDARY)
    chart.text(1050,551,'Os ícones indicam direção, mesmo atrás de morros.',17,SECONDARY)
    chart.box(1022,617,530,360,INK,18)
    chart.text(1050,665,'O que aparece do parque',24,'white',700)
    for i,(gate,title) in enumerate(zip(data['views'],['Porto Mauá','Porto Vera Cruz'])):
        y=718+i*118
        chart.text(1050,y,f'{title}    ·    {gate["azimuth"]}°',20,'#a6e1d5',680)
        chart.text(1050,y+33,'Maior faixa de água comum à fonte e à malha',16,'white',400)
        chart.text(1050,y+61,f'{number(gate["bestAzimuth"],1)}°    /    cerca de {number(gate["peakPixels"][0],2)} px na fonte',17,'white',550)
    chart.text(1028,1021,'Projeção estimada em 1.366 × 768, câmera a 656 m',15,SECONDARY)
    chart.text(1028,1048,'OSM / Overture · IBGE · INDEC / Georef · Copernicus',15,SECONDARY)
    chart.save(doc/'regiao.svg')



def roofs(doc,raw):
    from base64 import b64encode
    from io import BytesIO
    from PIL import Image
    from geo import Raster, geographic, utm

    sites = json.loads((doc/'telhados.json').read_text())
    plates = json.loads((doc/'registro-wpm.json').read_text())
    chart = Chart('Onde a planta e as coberturas divergem?',
        'O contraste nas duas datas indica diferenças em relação à planta. O ensaio conserva as posições originais dos lotes.',
        1664, 807)
    # Project two separate orthorectified pan bands into a chart with 1 px/m.
    left,top = -279,-181
    w,h = 600,383
    x,z = np.meshgrid(np.arange(w)+left+.5,np.arange(h)+top+.5)
    e,n = utm(32721).transform(*geographic(x,z))
    shifts = [(-24,-29),(-14,24),(23,-20),(-23,22),(24,20),(-42,-29),
              (29,-14),(32,12),(34,-24),(-22,-33),(-36,20),(-42,-2),(-30,-9)]
    for i,(key,cal) in enumerate(plates.items()):
        ox,oy = 44+616*i,216
        chart.text(ox,190,['12 de fevereiro de 2024   /   211–148','13 de janeiro de 2025   /   212–148'][i],22,INK,620)
        values = Raster(raw/(key+'.npz')).sample(e+cal['addEN'][0],n+cal['addEN'][1])
        # One stretch for both observations. Negative space remains unclassified.
        image = np.clip(99+171*np.log(np.maximum(values,90)/300),0,255).astype(np.uint8)
        stream = BytesIO()
        Image.fromarray(image).save(stream,format='PNG')
        uri = 'data:image/png;base64,'+b64encode(stream.getvalue()).decode()
        chart.items.append(f'<image width="{w}" height="{h}" x="{ox}" y="{oy}" href="{uri}"/>')
        for j,record in enumerate(sites['coordinates']):
            x0,z0 = record['centre']
            a,b = ox+x0-left,oy+z0-top
            dw,dh = np.divide(record['span'],2)
            line = [(a-dw,b-dh),(a+dw,b-dh),(a+dw,b+dh),(a-dw,b+dh),(a-dw,b-dh)]
            chart.line(line,INK,2.7)
            chart.line(line,'#89f6ef',1.4)
            if record['repeatable']:
                dx,dz = [s['offset'] for s in record['sides'][i]]
                chart.line([(a,b),(a+dx,b+dz)],INK,2.8)
                chart.line([(a,b),(a+dx,b+dz)],'#ffc556',1.5)
                chart.dot(a+dx,b+dz,3.3,'#ffbf3e',INK)
            cx,cy = a+shifts[j][0],b+shifts[j][1]
            chart.dot(cx,cy,10,INK,'#89f6ef',record['code'])
            chart.text(cx,cy+4.1,j+1,12,'white',600,'middle')
        chart.box(ox+8,oy+h-48,155,40,INK,5)
        chart.line([(ox+17,oy+h-21),(ox+117,oy+h-21)],'white',3)
        chart.text(ox+17,oy+h-29,'100 m',12,'white')
        dx,dz = AXES[1]
        rx,rz = ox+124,oy+h-36
        chart.line([(rx,rz),(rx+22*dx,rz+22*dz)],'white',1.7)
        chart.text(rx+23,rz+17,'N',12,'white',700)
    chart.box(1284,159,334,517,'white',13)
    chart.text(1305,192,'CÓDIGO TÉCNICO',15,TEAL,700)
    chart.text(1595,192,'DIFERENÇA',15,TEAL,700,'end')
    for i,record in enumerate(sites['coordinates']):
        y=230+i*33
        chart.text(1306,y,i+1,15,SECONDARY)
        chart.text(1343,y,record['code'],16)
        shown = number(record['residualM'],2)+' m' if record['repeatable'] else 'inconclusivo'
        chart.text(1597,y,shown,16,OCHRE if record['repeatable'] else SECONDARY,550,'end')
    chart.box(44,615,1216,61,INK,9)
    chart.line([(72,645),(105,645)],'#89f6ef',3)
    chart.text(119,652,'Limite da planta',18,'white')
    chart.dot(315,645,6,'#ffc556')
    chart.text(332,652,'Centro sugerido pelas bordas em cada data',18,'white')
    chart.text(1226,652,'Amostras de 2 m   /   Mesmo enquadramento',18,'#89f6ef',540,'end')
    stats = '   /   '.join(number(v,2)+' m' for v in sites['medianP95MaxM'])
    chart.text(45,720,f'{sites["check"]} de {len(sites["coordinates"])} pares repetíveis   ·   Mediana, P95 e máximo     {stats}',20,INK,650)
    chart.text(45,761,'INPE · CBERS-4A WPM L4 DN · CC BY 4.0. Banda 0 registrada no Sentinel-2, reamostrada e exibida em escala logarítmica. A planta pode divergir da cobertura.',17,SECONDARY)
    chart.save(doc/'controle.svg')



if __name__=='__main__':
    raw,doc=map(Path,sys.argv[1:])
    data=json.loads((doc/'cobertura.json').read_text())
    places=json.loads((doc/'localidades.json').read_text())['places']
    grid(doc,data)
    terrain(doc)
    regional(doc,raw,data,places)
    roofs(doc,raw)
