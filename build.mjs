// Bundle a single HTML document for Pages. No runtime asset requests.
import {createRequire} from 'node:module';
import {readFileSync,writeFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
const {buildSync} = createRequire(import.meta.url)('esbuild');
const read = path => readFileSync(path,'utf8').replaceAll('\r\n','\n');
const data = (name,type) => 'data:'+type+';base64,'+readFileSync(name).toString('base64');
const digest = code => "'sha256-"+createHash('sha256').update(code).digest('base64')+"'";
const css = read('style.css').replace(/url\((fonts\/[^)]+)\)/g, (_,path)=>'url('+data(path,'font/woff2')+')');
const js = buildSync({entryPoints:['app.js'],bundle:true,write:false,minify:true,target:'es2020',format:'iife'}).outputFiles[0].text;
const policy = "default-src 'none'; connect-src https://mantledb.sh; img-src data:; font-src data:; style-src "+digest(css)+"; script-src "+digest(js)+"; base-uri 'none'; form-action 'none'";
const html = read('template.html')
  .replace(/content="default-src [^"]+"/, 'content="'+policy+'"')
  .replace('href="favicon.svg"','href="'+data('favicon.svg','image/svg+xml')+'"')
  .replace('src="sjtu.png"','src="'+data('sjtu.png','image/png')+'"')
  .replace('src="campus.webp"','src="'+data('campus.webp','image/webp')+'"')
  .replace(/<link rel="preload".*\n/,'')
  .replace(/<link rel="stylesheet".*>/,()=>'<style>'+css+'</style>')
  .replace(/<script type="module".*<\/script>/,'')
  .replace('</body>',()=>'<script>'+js+'</script></body>');
if (html.includes('data-invite=') || html.includes('data-view=') || html.includes('src="sjtu.png"')) throw Error('Check template');
writeFileSync('index.html',html);
// Package only the public calendar. Never include an invitation or saved data.
const {execFileSync} = createRequire(import.meta.url)('node:child_process');
execFileSync('python', ['-c', "from zipfile import ZipFile, ZIP_DEFLATED; z=ZipFile('SJTU-Meeting.zip','w',compression=ZIP_DEFLATED); z.write('index.html','SJTU-Meeting.html'); z.close()"]);
