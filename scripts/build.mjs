import {mkdir, copyFile, writeFile, mkdtemp, rename, rm} from "node:fs/promises";
import {fileURLToPath} from "node:url";
import {join} from "node:path";

// Only browser assets may be published. Stage a fresh directory on each build.
const root = fileURLToPath(new URL("../", import.meta.url));
const out = join(root, "dist");
const stage = await mkdtemp(join(root, ".build-"));
try {
  for (const name of ["index.html","styles.css","app.js","map.js","viewport.js","contours.js","bunpro-map.js","continents.js","proficiency.js","climate.js","orthography.js","relief.js","terrain.js","collection.js","reference.js","seal.svg"]) {
    await copyFile(join(root,"site",name),join(stage,name));
  }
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
