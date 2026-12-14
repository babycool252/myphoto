import test from "node:test";
import assert from "node:assert/strict";
import { photo, listPhotos, legacyPhoto } from "../gallery-data.js";
const url = "https://abcdefghijklmnopqrst.supabase.co";
const id = "00000000-0000-4000-8000-000000000001";
test("Storage objects must match their row UUID", () => {
  const row = { id, storage_key: id + "/full.webp" };
  assert.equal(
    photo(row, url).thumbnail,
    url + "/storage/v1/object/public/gallery-images/" + id + "/thumb.webp",
  );
  for (const storage_key of [
    "../full.webp",
    id + "/full.webp?x",
    "https://example.org",
    id + "/thumb.webp",
  ])
    assert.throws(() => photo({ id, storage_key }, url));
  assert.throws(() =>
    photo({ ...row, legacy_url: "images/atelier-0001.webp" }, url),
  );
});
test("legacy thumbnail matches photo", () => {
  for (const thumbnail of [
    "images/thumbs/atelier-0002.webp",
    "https://example.org",
    "../x",
  ])
    assert.throws(() =>
      legacyPhoto({ url: "images/atelier-0001.webp", thumbnail }),
    );
});
for (const admin of [true, false])
  test("pagination with server cap, admin=" + admin, async () => {
    const calls = [];
    const client = {
      from() {
        let filter;
        return {
          select() { return this; },
          order() {
            return this;
          },
          eq(k, v) {
            filter = [k, v];
            return this;
          },
          range(offset) {
            calls.push([offset, filter]);
            return {
              data:
                offset < 2
                  ? [{ legacy_url: "images/atelier-000" + offset + ".webp" }]
                  : [],
            };
          },
        };
      },
    };
    const rows = await listPhotos(client, url, admin);
    assert.equal(rows.length, 2);
    assert.deepEqual(
      calls,
      [0, 1, 2].map((n) => [n, admin ? undefined : ["status", "published"]]),
    );
  });
