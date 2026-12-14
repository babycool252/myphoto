import { listPhotos } from "./gallery-data.js";

function unpack({ data, error }) {
  if (error) throw error;
  return data;
}

async function encode(image, size) {
  const scale = Math.min(1, size / Math.max(image.width, image.height));
  const canvas = document.createElement("canvas");
  canvas.width = Math.max(1, Math.round(image.width * scale));
  canvas.height = Math.max(1, Math.round(image.height * scale));
  canvas.getContext("2d").drawImage(image, 0, 0, canvas.width, canvas.height);
  const blob = await new Promise((resolve) =>
    canvas.toBlob(resolve, "image/webp", 0.85),
  );
  if (blob?.type !== "image/webp" || blob.size > 4194304)
    throw Error("转换失败或超过 4 MB");
  return blob;
}

export async function uploadPhoto(client, file) {
  if (!["image/jpeg", "image/png", "image/webp"].includes(file.type))
    throw Error("不支持的格式");
  const image = await createImageBitmap(file);
  try {
    const id = crypto.randomUUID();
    const bucket = client.storage.from("gallery-images");
    for (const [name, size] of [
      ["full", 2048],
      ["thumb", 480],
    ]) {
      const blob = await encode(image, size);
      unpack(
        await bucket.upload(id + "/" + name + ".webp", blob, {
          contentType: "image/webp",
        }),
      );
    }
    unpack(
      await client.from("photos").insert({
        id,
        storage_key: id + "/full.webp",
        status: "draft",
        title: file.name.slice(0, 250).trim() || "未命名",
      }),
    );
    return id;
  } finally {
    image.close();
  }
}

export function setupAdmin(client, url, refresh) {
  const $ = (s) => document.querySelector(s);
  const login = $("#login"),
    manager = $("#manager"),
    edit = $("#edit");
  const entries = $("#entries"),
    filter = $("#filter"),
    status = $("#status");
  const labels = { draft: "草稿", published: "已发布", hidden: "已隐藏" };
  let rows = [];
  $("#adminToggle").hidden = $("#emptyAdd").hidden = false;

  function select() {
    const row = rows.find((r) => r.id === entries.value);
    edit.hidden = !row;
    if (!row) return;
    $("#preview").src = row.thumbnail;
    for (const name of ["title", "category", "sort_order", "status", "tags"]) {
      edit.elements.namedItem(name).value =
        name === "tags" ? row.tags.join(", ") : row[name];
    }
  }
  function display(id) {
    const visible = rows.filter(
      (r) => !filter.value || filter.value === r.status,
    );
    entries.replaceChildren(
      ...visible.map(
        (r) => new Option(labels[r.status] + " · " + r.title, r.id),
      ),
    );
    if (visible.some((r) => r.id === id)) entries.value = id;
    select();
  }
  entries.onchange = select;
  filter.onchange = () => display();
  async function reload(id) {
    rows = await listPhotos(client, url, true);
    display(id);
  }
  function action(fn) {
    return async (event) => {
      event.preventDefault();
      const controls = $("#admin").querySelectorAll("button,input,select");
      controls.forEach((el) => (el.disabled = true));
      status.textContent = "处理中…";
      try {
        status.textContent = await fn();
      } catch (error) {
        status.textContent = error.message || "操作失败，请重试";
      } finally {
        controls.forEach((el) => (el.disabled = false));
      }
    };
  }
  login.onsubmit = action(async () => {
    const { email, password } = login.elements;
    const result = await client.auth.signInWithPassword({
      email: email.value.trim(),
      password: password.value,
    });
    password.value = "";
    unpack(result);
    try {
      if (!unpack(await client.rpc("is_gallery_admin")))
        throw Error("此账号没有管理权限");
      await reload();
    } catch (error) {
      await client.auth.signOut({ scope: "local" });
      throw error;
    }
    manager.hidden = false;
    login.hidden = true;
    return "登录成功";
  });
  $("#logout").onclick = action(async () => {
    unpack(await client.auth.signOut({ scope: "local" }));
    rows = [];
    display();
    edit.reset();
    $("#preview").removeAttribute("src");
    manager.hidden = true;
    login.hidden = false;
    return "已退出";
  });
  edit.onsubmit = action(async () => {
    const value = (name) => edit.elements.namedItem(name).value.trim();
    const id = entries.value;
    unpack(
      await client
        .from("photos")
        .update({
          title: value("title"),
          category: value("category"),
          tags: value("tags")
            .split(/[,，]/)
            .map((t) => t.trim())
            .filter(Boolean),
          sort_order: Number(value("sort_order")),
          status: value("status"),
        })
        .eq("id", id)
        .select("id")
        .single(),
    );
    filter.value = "";
    await reload(id);
    await refresh();
    return "已保存";
  });
  $("#upload").onchange = action(async () => {
    const files = Array.from($("#upload").files);
    const errors = [];
    let id;
    for (const [index, file] of files.entries()) {
      status.textContent = "上传中 " + (index + 1) + " / " + files.length;
      try {
        id = await uploadPhoto(client, file);
      } catch (error) {
        errors.push(file.name + "：" + error.message);
      }
    }
    $("#upload").value = "";
    filter.value = "draft";
    await reload(id);
    return (
      "已上传 " + (files.length - errors.length) + " 张。" + errors.join("；")
    );
  });
}
