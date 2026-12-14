import {
  readFileSync,
  writeFileSync,
  copyFileSync,
  mkdirSync,
  readdirSync,
  statSync,
  rmSync,
} from "node:fs";
import { execFileSync } from "node:child_process";
import { legacyPhoto, publicConfig } from "../gallery-data.js";

const local = process.argv.includes("--static");
const config = local
  ? { mode: "static" }
  : publicConfig(
      process.env.SUPABASE_URL,
      process.env.SUPABASE_PUBLISHABLE_KEY,
    );
const site = "_site/";
rmSync(site, { recursive: true, force: true });
mkdirSync(site);
for (const file of [
  "app.js",
  "style.css",
  "gallery-data.js",
  "gallery-admin.js",
])
  copyFileSync(file, site + file);
let html = readFileSync("index.html", "utf8");
if (local) copyFileSync("gallery.json", site + "gallery.json");
else {
  copyFileSync(
    "node_modules/@supabase/supabase-js/dist/umd/supabase.js",
    site + "supabase.js",
  );
  html = html
    .replace("<!-- client -->", '<script src="supabase.js"></script>')
    .replace(/(img-src|connect-src) 'self'/g, "$1 'self' " + config.url);
}
writeFileSync(
  site + "gallery-config.js",
  "export default " + JSON.stringify(config),
);
for (const archive of readdirSync(".").filter((name) =>
  /^atelier-images-portrait-\d+\.zip$/.test(name),
)) {
  execFileSync("unzip", ["-oq", archive, "-d", site]);
}
const items = JSON.parse(readFileSync("gallery.json", "utf8"));
for (const item of items) {
  const { url, thumbnail } = legacyPhoto(item);
  for (const path of [url, thumbnail]) {
    const file = statSync(site + path);
    if (!file.isFile() || !file.size) throw Error(path);
  }
}
writeFileSync(site + "index.html", html);
console.log(config.mode, items.length, "张旧图及缩略图已校验");
