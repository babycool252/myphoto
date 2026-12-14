import { readFileSync } from "node:fs";
import { createClient } from "@supabase/supabase-js";
import { legacyPhoto, checkProject } from "../gallery-data.js";

const rows = JSON.parse(readFileSync("gallery.json", "utf8")).map(
  (item, index) => {
    const { url, title, category, tags, hidden, created } = legacyPhoto(item);
    return {
      legacy_url: url,
      title,
      category,
      tags,
      sort_order: index + 1,
      created_at: new Date(created).toISOString(),
      status: hidden ? "hidden" : "published",
    };
  },
);
if (new Set(rows.map((r) => r.legacy_url)).size !== rows.length)
  throw Error("清单路径重复");
if (!process.argv.includes("--dry-run")) {
  const client = createClient(
    checkProject(process.env.SUPABASE_URL),
    process.env.SUPABASE_SERVICE_ROLE_KEY,
    { auth: { persistSession: false, autoRefreshToken: false } },
  );
  for (let i = 0; i < rows.length; i += 100) {
    const { error } = await client
      .from("photos")
      .upsert(rows.slice(i, i + 100), {
        onConflict: "legacy_url",
        ignoreDuplicates: true,
      });
    if (error) throw error;
  }
  console.log("导入完成，已存在的路径保持不变");
}
console.log("清单校验通过", rows.length);
