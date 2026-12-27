import { describe, expect, it } from "vitest";
import { loadConfig } from "../src/config.js";

describe("loadConfig", () => {
  it("uses defaults when no variables are set", () => {
    expect(loadConfig({})).toEqual({
      port: 3000,
      databasePath: "./data/inventory.db",
      cookieSecure: false,
    });
  });

  it("reads values from the environment", () => {
    expect(
      loadConfig({
        PORT: "8080",
        DATABASE_PATH: "/tmp/shop.db",
        COOKIE_SECURE: "true",
      }),
    ).toEqual({
      port: 8080,
      databasePath: "/tmp/shop.db",
      cookieSecure: true,
    });
  });

  it.each(["abc", "", "0", "65536", "80.5"])(
    "rejects PORT=%j and names the variable",
    (port) => {
      expect(() => loadConfig({ PORT: port })).toThrow(/PORT/);
    },
  );

  it("rejects an empty DATABASE_PATH and names the variable", () => {
    expect(() => loadConfig({ DATABASE_PATH: "" })).toThrow(/DATABASE_PATH/);
  });

  it("accepts COOKIE_SECURE=false", () => {
    expect(loadConfig({ COOKIE_SECURE: "false" }).cookieSecure).toBe(false);
  });

  it.each(["yes", "", "1", "TRUE"])(
    "rejects COOKIE_SECURE=%j and names the variable",
    (value) => {
      expect(() => loadConfig({ COOKIE_SECURE: value })).toThrow(
        /COOKIE_SECURE/,
      );
    },
  );
});
