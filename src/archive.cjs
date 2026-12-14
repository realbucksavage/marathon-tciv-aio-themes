"use strict";
const fs = require("node:fs");
const path = require("node:path");
const { execFileSync } = require("node:child_process");
const { themes, createRenderer, frameCount } = require("./frame.cjs");

/**
 * Resolve the configured slots in display order before writing any frames.
 * @param {Record<string, number>} config Theme keys from slots.json.
 * @returns {Map<number, string>} ANT slot to renderer key.
 */
function mapSlots(config) {
  const names = Object.keys(themes);
  if (!config || Object.keys(config).length !== names.length) {
    throw new Error("Expected one slot per theme in slots.json");
  }
  const result = new Map();
  for (const name of names) {
    const slot = config[name];
    if (!Number.isInteger(slot) || slot < 1 || slot > 2147483647) {
      throw new Error(`Invalid slot for ${name} in slots.json`);
    }
    if (result.has(slot))
      throw new Error(`Duplicate slot ${slot} in slots.json`);
    result.set(slot, name);
  }
  return result;
}

const slots = require("../slots.json");
const themeBySlot = mapSlots(slots);
const layouts = Object.fromEntries(
  Array.from(themeBySlot, ([slot, name]) => [slot, themes[name].widgets]),
);

const batchSize = 15;
const steamFile = "C:/Program Files (x86)/Steam/config/loginusers.vdf";

/**
 * @param {string=} override RUNNER_NAME takes precedence over Steam.
 * @param {() => string} [readSteam] Read loginusers.vdf only when needed.
 * @returns {string} The name shown on the dial.
 * @throws {Error} If Steam has no unambiguous profile.
 */
function runnerName(
  override,
  readSteam = () => fs.readFileSync(steamFile, "utf8"),
) {
  if (override?.trim()) return override;
  const profiles = [...readSteam().matchAll(/"PersonaName"\s+"([^"]+)"/g)];
  if (profiles.length !== 1 || !profiles[0][1].trim())
    throw new Error("Set RUNNER_NAME or select a single Steam profile");
  return profiles[0][1];
}

/**
 * @param {number} count Number of frames to render.
 * @returns {Array<[number, number]>} Zero-based start and length of each worker batch.
 */
function batches(count) {
  /** @type {Array<[number, number]>} */

  const result = [];
  for (let start = 0; start < count; start += batchSize) {
    result.push([start, Math.min(batchSize, count - start)]);
  }

  return result;
}

/**
 * Write consecutive PNGs into the slot directory created by the parent.
 * @param {number} start First frame, inclusive.
 * @param {number} count Batch length.
 * @param {number} slot ANT installation slot.
 */
function renderBatch(start, count, slot) {
  if (
    !themeBySlot.has(slot) ||
    !Number.isInteger(start) ||
    start < 0 ||
    !Number.isInteger(count) ||
    count < 1 ||
    start + count > frameCount
  )
    throw new Error("Invalid slot or frame range");

  const { loadFonts } = require("./fonts.cjs");
  const local = (file) => path.resolve(__dirname, "..", file);

  const render = createRenderer({
    fonts: loadFonts(),
    tag: runnerName(process.env.RUNNER_NAME),
    shipBase64: fs.readFileSync(local("assets/cryoShip.png"), "base64"),
  });

  for (let frame = start; frame < start + count; frame++) {
    const file = "f" + String(frame).padStart(3, "0") + ".png";
    fs.writeFileSync(
      path.join(`archive${slot}`, file),
      render(themeBySlot.get(slot), frame),
    );
  }
}

/**
 * Encode the cooler video and extract its first decoded frame for the preview.
 * @param {number} slot ANT installation slot.
 * @param {number} count Number of source frames to consume.
 * @param {typeof execFileSync} [execute] Process runner.
 */
function encode(slot, count, execute = execFileSync) {
  const ff = (...args) =>
    execute("ffmpeg", ["-loglevel", "error", "-y", ...args]);
  const video = `TC${slot}.mp4`;

  // A preview can share its directory with 119 frames from an earlier build.
  // prettier-ignore
  ff(
    "-framerate", "24",
    "-i", `archive${slot}/f%03d.png`,
    "-frames:v", String(count),
    "-vf", "scale=320:320:flags=lanczos",
    "-c:v", "libx264",
    "-profile:v", "baseline",
    "-pix_fmt", "yuv420p",
    "-crf", "11",
    video,
  );
  ff("-i", video, "-frames:v", "1", `TC${slot}.png`);
}

/**
 * Run from the build directory. test renders one frame and full renders a loop.
 * @param {string[]} argv Mode followed by start, count and slot for batch workers.
 */
function main([mode = "full", ...args]) {
  if (mode === "batch") return renderBatch(...args.map(Number));
  if (!["test", "full"].includes(mode))
    throw new Error("Expected test, full or batch");
  const count = mode === "test" ? 1 : frameCount;
  fs.writeFileSync("archive.json", JSON.stringify(layouts));
  for (const slot of themeBySlot.keys()) {
    fs.mkdirSync(`archive${slot}`, { recursive: true });
    // Short-lived workers bound native renderer memory during full builds.
    for (const [start, size] of batches(count)) {
      execFileSync(process.execPath, [__filename, "batch", start, size, slot], {
        stdio: "inherit",
      });
    }
    encode(slot, count);
  }
}

if (require.main === module) main(process.argv.slice(2));
module.exports = {
  mapSlots,
  slots,
  layouts,
  runnerName,
  batches,
  encode,
  main,
};
