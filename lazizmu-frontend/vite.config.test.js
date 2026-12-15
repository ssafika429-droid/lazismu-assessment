import assert from "node:assert/strict";
import { test } from "node:test";
import { assertProductionApiBaseUrl } from "./vite.config.js";

test("production API URL must be an absolute HTTP(S) URL", () => {
  for (const value of [
    "",
    "  ",
    "/api",
    "ftp://api.example.org",
    "https://user:password@api.example.org",
  ]) {
    assert.throws(() => assertProductionApiBaseUrl(value));
  }
});

test("production API URL cannot use local or loopback hosts", () => {
  for (const value of [
    "http://localhost:8000",
    "http://api.localhost:8000",
    "http://127.0.0.1:8000",
    "http://127.0.2.3:8000",
    "http://[::1]:8000",
    "http://0.0.0.0:8000",
  ]) {
    assert.throws(() => assertProductionApiBaseUrl(value));
  }
});

test("production API URL accepts an absolute staging origin", () => {
  assert.doesNotThrow(() =>
    assertProductionApiBaseUrl("https://api.staging.example.org"),
  );
});
