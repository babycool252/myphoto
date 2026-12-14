import test from "node:test";
import assert from "node:assert/strict";
import { uploadPhoto } from "../gallery-admin.js";
test("unsupported format rejected before upload", async () => {
  await assert.rejects(uploadPhoto({}, { type: "image/svg+xml" }), /格式/);
});
for (const fail of [false, true])
  test(
    "create draft only after both files succeed, failure=" + fail,
    async (t) => {
      const keys = [],
        rows = [];
      let closed = false;
      globalThis.createImageBitmap = async () => ({
        width: 3000,
        height: 2000,
        close() {
          closed = true;
        },
      });
      globalThis.document = {
        createElement: () => ({
          getContext: () => ({ drawImage() {} }),
          toBlob(cb, type) {
            cb({ type, size: 10 });
          },
        }),
      };
      t.after(() => {
        delete globalThis.createImageBitmap;
        delete globalThis.document;
      });
      const client = {
        storage: {
          from: () => ({
            upload(key) {
              keys.push(key);
              return {
                error: fail && keys.length === 2 ? Error("storage") : null,
              };
            },
          }),
        },
        from: () => ({
          insert(row) {
            rows.push(row);
            return {};
          },
        }),
      };
      const result = uploadPhoto(client, {
        type: "image/jpeg",
        name: "test.jpg",
      });
      if (fail) {
        await assert.rejects(result, /storage/);
        assert.equal(rows.length, 0);
      } else {
        const id = await result;
        assert.deepEqual(keys, [id + "/full.webp", id + "/thumb.webp"]);
        assert.equal(rows[0].status, "draft");
        assert.equal(rows[0].storage_key, keys[0]);
      }
      assert.ok(closed);
    },
  );
