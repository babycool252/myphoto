import test from "node:test";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { publicConfig } from "../gallery-data.js";
const url = "https://abcdefghijklmnopqrst.supabase.co";
const key = "sb_publishable_abcdefghijklmnopqrst";
test("reject missing or privileged config", () => {
  assert.equal(publicConfig(url, key).mode, "supabase");
  for (const bad of [
    undefined,
    "sb_secret_abcdefghijklmnopqrst",
    "eyJ0.e30.signature",
  ])
    assert.throws(() => publicConfig(url, bad));
  for (const bad of [
    url + "/path",
    url + ".example.org",
    url.replace("https", "http"),
  ])
    assert.throws(() => publicConfig(bad, key));
  assert.throws(() =>
    execFileSync(process.execPath, ["scripts/build-pages.mjs"], {
      env: {},
      stdio: "pipe",
    }),
  );
});
test("legacy import validates the entire archive without credentials", () => {
  assert.match(
    execFileSync(process.execPath, [
      "scripts/import-gallery.mjs",
      "--dry-run",
    ]).toString(),
    /979/,
  );
});
