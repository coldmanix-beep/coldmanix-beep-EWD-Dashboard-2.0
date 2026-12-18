const fs=require('fs'),es=require('esbuild');
const js=es.buildSync({entryPoints:['pilot/lw.js'],bundle:true,format:'iife',write:false,minify:true,target:'chrome110',define:{__KA_VERSION__:'"0.6.0-alpha.3"'}}).outputFiles[0].text;
if(/<\/script/i.test(js))throw Error('script');
fs.writeFileSync('EWD-LW-Praxistest-04.html',fs.readFileSync('pilot/lw.html','utf8').replace('/*BUNDLE*/',()=>js));
