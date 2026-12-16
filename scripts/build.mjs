import {mkdir, copyFile, readdir, readFile, writeFile, mkdtemp, rename, rm} from "node:fs/promises";
import {createHash} from "node:crypto";
import {fileURLToPath} from "node:url";
import {dirname, join, resolve, sep} from "node:path";
import {parseArgs} from "node:util";
import {locales, localizeHtml} from "../site/i18n.js";
import {moduleGraph} from "./module-graph.mjs";

// Only browser assets may be published. Stage a fresh directory on each build.
const root = fileURLToPath(new URL("../", import.meta.url));
// --out writes somewhere other than dist/, which the tests use to build into a temporary folder.
const marker = ".kotoba-build";
const {values:options} = parseArgs({options:{out:{type:"string"}}});
const out = options.out ? resolve(options.out) : join(root, "dist");
// Each build carries a marker file. The build replaces out wholesale, so refuse anything that could hold other files.
if (options.out) {
  const existing = await readdir(out).catch(error => {if (error.code==="ENOENT") return null; throw error;});
  if (existing?.length && !existing.includes(marker)) throw Error("--out must be a new folder or an earlier build: "+out);
  if ((root+sep).startsWith(out+sep)) throw Error("--out must not contain the repository: "+out);
  await mkdir(dirname(out),{recursive:true});
}
const stage = await mkdtemp(join(options.out ? dirname(out) : root, ".build-"));
try {
  // Keep the entry module and every module it reaches, the worker included, on the same release.
  const names=["styles.css",...await moduleGraph(join(root,"site"),["app.js"])];
  const digest=createHash("sha256");
  const assets=new Map();
  for (const name of names) {
    const bytes=await readFile(join(root,"site",name));
    digest.update(name).update("\0").update(bytes).update("\0");
    assets.set(name,bytes);
  }
  const folder="assets/"+digest.digest("hex").slice(0,16);
  for (const [name,bytes] of assets) {
    await mkdir(dirname(join(stage,folder,name)),{recursive:true});
    await writeFile(join(stage,folder,name),bytes);
  }
  // Link previews need an absolute image address, on the custom domain the site is served from.
  const domain=(await readFile(join(root,"CNAME"),"utf8")).trim();
  const html=(await readFile(join(root,"site","index.html"),"utf8")).replace('src="./app.js"','src="./'+folder+'/app.js"')
    .replace('href="./styles.css"','href="./'+folder+'/styles.css"')
    .replace('content="./og-image.png"','content="https://'+domain+'/og-image.png"')
    // Only the build is installable: the dev server has no service worker.
    .replace('<link rel="icon" href="./seal.svg">','<link rel="icon" href="./seal.svg">\n  <link rel="manifest" href="./manifest.webmanifest">');
  await writeFile(join(stage,"index.html"),html);
  // Each language folder gets a pre-rendered copy that points at the same hashed assets.
  for (const {code,path} of locales.filter(l=>l.path)) {
    await mkdir(join(stage,path),{recursive:true});
    await writeFile(join(stage,path,"index.html"),localizeHtml(html,code));
  }
  await copyFile(join(root,"site","seal.svg"),join(stage,"seal.svg"));
  await copyFile(join(root,"site","og-image.png"),join(stage,"og-image.png"));
  for (const icon of ["icon-192.png","icon-512.png"]) await copyFile(join(root,"site",icon),join(stage,icon));
  // Installable and offline: a manifest, and a service worker that precaches this release.
  await writeFile(join(stage,"manifest.webmanifest"),JSON.stringify({
    name:"Kotoba Islands · ことば諸島",short_name:"Kotoba Islands",description:"A personal atlas of Japanese vocabulary islands.",
    start_url:"./",scope:"./",display:"standalone",background_color:"#f9f8f1",theme_color:"#f9f8f1",
    icons:[{src:"./icon-192.png",sizes:"192x192",type:"image/png"},{src:"./icon-512.png",sizes:"512x512",type:"image/png"},
      {src:"./seal.svg",sizes:"any",type:"image/svg+xml"}],
  },null,2)+"\n");
  const precache=["./",...locales.filter(l=>l.path).map(l=>"./"+l.path),...names.map(name=>"./"+folder+"/"+name),
    "./bunpro-atlas.json","./seal.svg","./icon-192.png","./manifest.webmanifest"];
  const worker=await readFile(join(root,"site","service-worker.js"),"utf8");
  const placeholder='/* build */{version:"dev",precache:[]}';
  if (!worker.includes(placeholder)) throw Error("site/service-worker.js no longer has the build placeholder.");
  const atlasHash=createHash("sha256").update(await readFile(join(root,"site","bunpro-atlas.json"))).digest("hex").slice(0,8);
  await writeFile(join(stage,"sw.js"),worker.replace(placeholder,JSON.stringify({version:folder.slice(7)+"-"+atlasHash,precache})));
  await copyFile(join(root,"site","bunpro-atlas.json"),join(stage,"bunpro-atlas.json"));
  // The whole-vocabulary layout for visitors' maps, once it has been fitted and exported.
  for (const name of ["bunpro-catalog.json","bunpro-catalog-neighbors.json"]) {
    try {await copyFile(join(root,"site",name),join(stage,name));}
    catch (error) {if (error.code!=="ENOENT") throw error;}
  }
  // A one-file exporter for visitors: the shared fetch module inlined in place of its import.
  const fetcher=await readFile(join(root,"site","bunpro-fetch.js"),"utf8");
  const exporter=await readFile(join(root,"scripts","bunpro-export.mjs"),"utf8");
  const importLine='import {fetchVocabulary, paced, reader} from "../site/bunpro-fetch.js";';
  if (!exporter.includes(importLine)) throw Error("The exporter no longer imports the fetch module as expected.");
  await writeFile(join(stage,"bunpro-export.mjs"),exporter.replace(importLine,"// Inlined from site/bunpro-fetch.js.\n"+fetcher));
  await copyFile(join(root,"docs","Sample-Words.csv"),join(stage,"Sample-Words.csv"));
  // The custom domain is set in the repository's Pages settings. The file keeps it on record.
  await copyFile(join(root,"CNAME"),join(stage,"CNAME"));
  await writeFile(join(stage,".nojekyll"),"");
  await writeFile(join(stage,marker),"Built by scripts/build.mjs. The next build replaces this folder.\n");
  await mkdir(out, {recursive:true});
  await rm(out, {recursive:true});
  await rename(stage,out);
} finally {
  await rm(stage,{recursive:true,force:true});
}
