const legacy = /^images\/atelier-\d{4}\.webp$/;
const uuid = /^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/;

export function checkProject(url) {
  if (
    typeof url !== "string" ||
    !/^https:\/\/[a-z0-9]{20}\.supabase\.co$/.test(url)
  )
    throw Error("需要 Supabase 项目 URL");
  return url;
}

export function publicConfig(url, key) {
  checkProject(url);
  if (typeof key === "string" && /^sb_publishable_[\w-]{20,}$/.test(key))
    return { mode: "supabase", url, key };
  if (typeof key === "string" && /^eyJ[\w-]+\.[\w-]+\.[\w-]+$/.test(key)) {
    const claims = JSON.parse(
      atob(key.split(".")[1].replaceAll("-", "+").replaceAll("_", "/")),
    );
    if (
      claims.role === "anon" &&
      claims.ref === new URL(url).hostname.split(".")[0]
    )
      return { mode: "supabase", url, key };
  }
  throw Error("仅可使用公开 publishable 或 anon key");
}

export function legacyPhoto(item) {
  if (
    typeof item.url !== "string" ||
    !legacy.test(item.url) ||
    item.thumbnail !== item.url.replace("images/", "images/thumbs/")
  )
    throw Error("旧图片路径无效");
  return item;
}

export function photo(row, url) {
  if (row.legacy_url != null && row.storage_key == null)
    return legacyPhoto({
      ...row,
      url: row.legacy_url,
      thumbnail: row.legacy_url.replace("images/", "images/thumbs/"),
    });
  if (
    row.legacy_url != null ||
    !uuid.test(row.id) ||
    row.storage_key !== row.id + "/full.webp"
  )
    throw Error("存储路径无效");
  const prefix =
    checkProject(url) +
    "/storage/v1/object/public/gallery-images/" +
    row.id +
    "/";
  return {
    ...row,
    url: prefix + "full.webp",
    thumbnail: prefix + "thumb.webp",
  };
}

export async function listPhotos(client, url, admin = false) {
  const rows = [];
  for (;;) {
    let query = client.from("photos").select("*");
    if (!admin) query = query.eq("status", "published");
    const { data, error } = await query
      .order("sort_order")
      .order("id")
      .range(rows.length, rows.length + 199);
    if (error) throw error;
    if (!data.length) return rows.map((row) => photo(row, url));
    rows.push(...data);
  }
}

export async function staticPhotos() {
  const response = await fetch("gallery.json", { cache: "no-store" });
  if (!response.ok) throw Error("无法读取清单");
  return (await response.json())
    .map(legacyPhoto)
    .filter((item) => !item.hidden);
}
