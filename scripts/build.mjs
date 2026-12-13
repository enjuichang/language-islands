import {mkdir, copyFile, readFile, writeFile, mkdtemp, rename, rm} from "node:fs/promises";
import {createHash} from "node:crypto";
import {fileURLToPath} from "node:url";
import {join} from "node:path";

// Only browser assets may be published. Stage a fresh directory on each build.
const root = fileURLToPath(new URL("../", import.meta.url));
const out = join(root, "dist");
const stage = await mkdtemp(join(root, ".build-"));
try {
  // Keep the entry module and all its relative imports on the same release.
  const names=["styles.css","app.js","history-slider.js","history-calendar.js","history-events.js","history-worker.js","map.js","viewport.js","contours.js","bunpro-map.js","continents.js","proficiency.js","map-mode.js","orthography.js","relief.js","terrain.js","collection.js","reference.js"];
  const digest=createHash("sha256");
  const assets=new Map();
  for (const name of names) {
    const bytes=await readFile(join(root,"site",name));
    digest.update(name).update("\0").update(bytes).update("\0");
    assets.set(name,bytes);
  }
  const folder="assets/"+digest.digest("hex").slice(0,16);
  await mkdir(join(stage,folder),{recursive:true});
  for (const [name,bytes] of assets) await writeFile(join(stage,folder,name),bytes);
  const html=await readFile(join(root,"site","index.html"),"utf8");
  await writeFile(join(stage,"index.html"),html.replace('src="./app.js"','src="./'+folder+'/app.js"')
    .replace('href="./styles.css"','href="./'+folder+'/styles.css"'));
  await copyFile(join(root,"site","seal.svg"),join(stage,"seal.svg"));
  await copyFile(join(root,"site","bunpro-atlas.json"),join(stage,"bunpro-atlas.json"));
  await copyFile(join(root,"docs","Sample-Words.csv"),join(stage,"Sample-Words.csv"));
  await copyFile(join(root,"CNAME"),join(stage,"CNAME"));
  await writeFile(join(stage,".nojekyll"),"");
  await mkdir(out, {recursive:true});
  await rm(out, {recursive:true});
  await rename(stage,out);
} finally {
  await rm(stage,{recursive:true,force:true});
}
