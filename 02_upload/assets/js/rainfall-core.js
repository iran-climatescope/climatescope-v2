/* Iran ClimateScope: static monthly precipitation archive. Leaflet geometries use true EPSG:4326 coordinates. */
window.Rain = (() => {
  'use strict';
  const cache = new Map();
  const base = new URL('data/', document.baseURI);
  const scales = [1,3,6,12];
  const colors = ['#f7fbff','#deebf7','#c6dbef','#9ecae1','#6baed6','#3182bd','#08519c','#08306b'];
  const diverge = ['#8c2d04','#d94801','#fdae6b','#fff5eb','#eff3ff','#9ecae1','#4292c6','#084594'];
  const missing = '#b8bfc1';
  function request(path,binary=false) {
    if (!cache.has(path)) {
      cache.set(path,fetch(new URL(path,base)).then(r=>{
        if(!r.ok)throw new Error(`${path}: HTTP ${r.status}`);
        return binary?r.arrayBuffer():r.json();
      }).catch(e=>{cache.delete(path);throw e;}));
    }
    return cache.get(path);
  }
  let state;
  async function init(){
    if(state)return state;
    const [manifest,province,cells,stations]=await Promise.all([request('manifest.json'),request('province.geojson'),request('rainfall_cells.geojson'),request('stations.json')]);
    const g=manifest.grid;
    if(g.crs!=='EPSG:4326'||manifest.encoding.dtype!=='float32'||manifest.encoding.layout!=='month,row,column')throw Error('Unsupported archive encoding');
    state={manifest,province,cells,stations,g,N:g.width*g.height};return state;
  }
  function decode(buf,len){if(buf.byteLength!==len*4)throw Error('Invalid binary length');const dv=new DataView(buf);const out=new Float32Array(len);for(let i=0;i<len;i++)out[i]=dv.getFloat32(i*4,true);return out;}
  const yearCache=new Map();
  async function year(pid,y){const s=await init(),p=s.manifest.products[pid];if(!p||!p.years[y])return null;let k=pid+':'+y;if(!yearCache.has(k))yearCache.set(k,request(p.years[y],true).then(b=>decode(b,12*s.N)).catch(e=>{yearCache.delete(k);throw e;}));return yearCache.get(k);}
  function split(t){return [Math.floor(t/12),t%12+1];}
  function serial(y,m){return y*12+m-1;}
  function dateString(t){const [y,m]=split(t);return `${y}-${String(m).padStart(2,'0')}`;}
  function available(p,t,k){const [y,m]=split(t);const [a,b]=split(t-k+1);return Boolean(p.years[y]&&p.years[a]&&dateString(t)<=p.end&&dateString(t-k+1)>=p.start);}
  async function accumulate(pid,t,k){
    const s=await init(),p=s.manifest.products[pid];const result=new Float64Array(s.N).fill(NaN);
    if(!available(p,t,k))return result;
    const months=await Promise.all(Array.from({length:k},(_,i)=>{const [y,m]=split(t-i);return year(pid,y).then(a=>a?.subarray((m-1)*s.N,m*s.N));}));
    if(months.some(a=>!a))return result;
    for(let i=0;i<s.N;i++){let sum=0;for(const a of months){if(!Number.isFinite(a[i])){sum=NaN;break;}sum+=a[i];}result[i]=sum;}
    return result;
  }
  const normalCache=new Map();
  async function normal(pid,t,k){const s=await init(),p=s.manifest.products[pid];if(!normalCache.has(pid))normalCache.set(pid,request(p.normal_file,true).then(b=>decode(b,4*12*s.N)).catch(e=>{normalCache.delete(pid);throw e;}));let a=await normalCache.get(pid);let i=(scales.indexOf(k)*12+split(t)[1]-1)*s.N;return a.subarray(i,i+s.N);}
  async function values(pid,t,k,metric){let a=await accumulate(pid,t,k);if(metric==='rain')return a;let n=await normal(pid,t,k);for(let i=0;i<a.length;i++){a[i]=!Number.isFinite(a[i])||!Number.isFinite(n[i])?NaN:metric==='anomaly'?a[i]-n[i]:n[i]>0?100*a[i]/n[i]:NaN;}return a;}
  function palette(metric,k){
    if(metric==='percent')return {breaks:[25,50,75,100,125,150,200],colors:diverge,unit:'%'};
    if(metric==='anomaly')return {breaks:[-100,-50,-25,0,25,50,100].map(v=>v*Math.sqrt(k)),colors:diverge,unit:'mm'};
    return {breaks:[1,5,10,25,50,100,200].map(v=>v*Math.sqrt(k)),colors,unit:'mm'};
  }
  function color(v,pal){if(!Number.isFinite(v))return missing;let i=pal.breaks.findIndex(b=>v<b);return pal.colors[i<0?pal.colors.length-1:i];}
  function cellIndex(lat,lon,g){let [w,s,e,n]=g.bounds;if(lon<w||lon>=e||lat>s+g.height*g.resolution||lat<=s)return -1;let r=Math.floor((n-lat)/g.resolution+1e-9),c=Math.floor((lon-w)/g.resolution+1e-9);return r>=0&&r<g.height&&c>=0&&c<g.width?r*g.width+c:-1;}
  function makeMap(el,s,{mini=false}={}){
    if(!window.L)throw Error('Leaflet library could not load');
    const map=L.map(el,{zoomControl:!mini,attributionControl:true,scrollWheelZoom:false,dragging:!mini,doubleClickZoom:!mini,touchZoom:!mini,boxZoom:!mini,keyboard:!mini,zoomSnap:mini?0:0.25,preferCanvas:true});
    map.attributionControl.setPrefix('<a href="https://leafletjs.com/">Leaflet</a>');
    map.attributionControl.addAttribution('FAO GAUL 2025');
    const renderer=L.canvas({padding:0.2});
    const province=L.geoJSON(s.province,{interactive:false,renderer,style:{fillColor:missing,fillOpacity:1,stroke:false}}).addTo(map);
    const bounds=province.getBounds();map.fitBounds(bounds,{padding:mini?[5,5]:[25,25]});
    const layer=L.geoJSON(s.cells,{renderer,interactive:!mini,style:{stroke:false,fillColor:missing,fillOpacity:1}}).addTo(map);
    L.geoJSON(s.province,{renderer,interactive:false,style:{stroke:true,color:'#263c43',weight:mini?0.75:1.5,fill:false}}).addTo(map);
    let vals,pal,cellClick=null;
    const markers=[];
    if(!mini){for(const st of s.stations){let m=L.circleMarker([st.lat,st.lon],{radius:6,color:'#132d35',weight:2,fillColor:'#fff',fillOpacity:1}).addTo(map);m.bindTooltip(st.name,{direction:'top'});markers.push([st,m]);}}
    layer.eachLayer(l=>l.on('click',e=>{if(!vals||!cellClick)return;L.DomEvent.stopPropagation(e);cellClick(l.feature.properties.i,e.latlng);}));
    const repaint=(a,p)=>{vals=a;pal=p;layer.setStyle(f=>({fillColor:color(a[f.properties.i],p),fillOpacity:1,stroke:false}));};
    if(window.ResizeObserver){new ResizeObserver(()=>{map.invalidateSize({pan:false});if(mini)map.fitBounds(bounds,{padding:[5,5]});}).observe(el);}
    return {map,bounds,markers,repaint,onCell(fn){cellClick=fn;}};
  }
  return {init,year,serial,split,dateString,available,accumulate,normal,values,palette,color,cellIndex,makeMap,missing,scales};
})();
