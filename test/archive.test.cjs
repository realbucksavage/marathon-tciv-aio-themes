"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const { Resvg } = require("@resvg/resvg-js");
const {
  slots,
  mapSlots,
  layouts,
  runnerName,
  batches,
  main,
  encode,
} = require("../src/archive.cjs");
const { themes, createRenderer } = require("../src/frame.cjs");

test("explicit name bypasses Steam", () => {
  assert.equal(
    runnerName("RUNNER", () => assert.fail()),
    "RUNNER",
  );
});

test("Steam fallback requires exactly one profile", () => {
  const profile = '"PersonaName"  "Test User"';
  assert.equal(
    runnerName(undefined, () => profile),
    "Test User",
  );
  for (const input of ["", profile + "\n" + profile]) {
    assert.throws(() => runnerName(undefined, () => input), /RUNNER_NAME/);
  }
});

test("preview and full batches cover each frame once", () => {
  assert.deepEqual(batches(1), [[0, 1]]);
  for (const count of [16, 120]) {
    const frames = batches(count).flatMap(([start, size]) => {
      assert.ok(size > 0 && size <= 15);
      return Array.from({ length: size }, (_, i) => start + i);
    });
    assert.deepEqual(
      frames,
      Array.from({ length: count }, (_, i) => i),
    );
  }
});

test("invalid CLI inputs fail before reading assets or writing output", () => {
  assert.throws(() => main(["typo"]), /Expected/);
  for (const args of [
    [-1, 1, slots.horizon],
    [119, 2, slots.horizon],
    [0, 0, slots.horizon],
    [0, 1, 0],
    [0.5, 1, slots.overhead],
    [],
  ]) {
    assert.throws(() => main(["batch", ...args]), /Invalid/);
  }
});

test("encoding limits preview frames even when full build files remain", () => {
  for (const count of [1, 120]) {
    const calls = [];
    encode(slots.overhead, count, (command, args) => {
      assert.equal(command, "ffmpeg");
      calls.push(args);
    });
    const [video, poster] = calls;
    assert.equal(video[video.indexOf("-frames:v") + 1], String(count));
    assert.equal(video[video.indexOf("-framerate") + 1], "24");
    assert.equal(video.at(-1), `TC${slots.overhead}.mp4`);
    assert.equal(poster[poster.indexOf("-i") + 1], video.at(-1));
    assert.equal(poster.at(-1), `TC${slots.overhead}.png`);
  }
});

test("nonconsecutive slots follow their assigned theme", () => {
  const mapping = mapSlots({ splitPanel: 33, overhead: 24, horizon: 37 });
  assert.deepEqual(
    [...mapping],
    [
      [37, "horizon"],
      [24, "overhead"],
      [33, "splitPanel"],
    ],
  );
});

test("slot assignments must be complete, unique and positive integers", () => {
  for (const horizon of [
    0,
    -1,
    1.5,
    "2",
    slots.overhead,
    undefined,
    2147483648,
  ]) {
    assert.throws(() => mapSlots({ ...slots, horizon }), /slot/);
  }
  assert.throws(() => mapSlots({ ...slots, unknown: 19 }), /slot/);
  assert.throws(() => mapSlots({}), /slot/);
});

test("packager receives eight widgets per slot", () => {
  for (const [name, theme] of Object.entries(themes))
    assert.deepEqual(layouts[slots[name]], theme.widgets);
  assert.equal(Object.keys(layouts).length, Object.keys(themes).length);
  for (const widgets of Object.values(layouts)) {
    assert.equal(widgets.length, 8);
    for (const [x, y, size] of widgets)
      assert.ok(x > 0 && x < 320 && y > 0 && y < 320 && size > 0);
  }
});

// A triangle and a square stand in for the ship and font outlines.
const shipBase64 = new Resvg(
  '<svg xmlns="http://www.w3.org/2000/svg" width="12" height="8"><path fill="red" d="M0 0L12 4L0 8Z"/></svg>',
)
  .render()
  .asPng()
  .toString("base64");

function fixture(id = 1) {
  const font = {
    layout: () => ({
      glyphs: [{ id, path: { toSVG: () => "M0 0H10V10H0Z" } }],
      positions: [{ xAdvance: 10 }],
      bbox: { minX: 0, maxY: 10, width: 10, height: 10 },
    }),
  };
  return createRenderer({
    fonts: { runner: font, instrument: font, title: font },
    shipBase64,
    tag: "RUNNER",
  });
}

test("all themes render distinct animated PNGs without leaking frame state", () => {
  const render = fixture();
  const images = [];
  for (const theme of Object.keys(themes)) {
    const first = render(theme, 0);
    assert.equal(first.toString("ascii", 1, 4), "PNG");
    assert.equal(first.readUInt32BE(16), 640);
    assert.equal(first.readUInt32BE(20), 640);
    assert.notDeepEqual(render(theme, 119), first);
    assert.deepEqual(render(theme, 0), first);
    images.push(first);
  }
  assert.notDeepEqual(images[0], images[1]);
  assert.notDeepEqual(images[0], images[2]);
  assert.notDeepEqual(images[1], images[2]);
});

test("missing glyph reports the affected label", () => {
  assert.throws(() => fixture(0)("horizon", 0), /Missing glyph in label: 44/);
});

test("the open fonts render all three themes without local font files", () => {
  const { loadFonts } = require("../src/fonts.cjs");
  const fonts = loadFonts();
  const render = createRenderer({ fonts, shipBase64, tag: "RUNNER" });
  for (const theme of Object.keys(themes)) {
    assert.equal(render(theme, 0).toString("ascii", 1, 4), "PNG");
  }
});

test("the packaged widget font matches the installer and covers live readings", async (t) => {
  const fs = require("node:fs");
  const path = require("node:path");
  const { createHash } = require("node:crypto");
  const { prepareWidgets } = require("../src/fonts.cjs");
  const dir = fs.mkdtempSync(path.join(require("node:os").tmpdir(), "cryo-"));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  await prepareWidgets(dir);
  const data = fs.readFileSync(path.join(dir, "ChakraPetch.ttf"));
  const font = require("fontkit").create(data);
  assert.equal(font.familyName, "Chakra Petch");
  for (const char of "0123456789%\u00b0:") {
    assert.ok(font.hasGlyphForCodePoint(char.codePointAt(0)), char);
  }
  const checksum = createHash("sha256")
    .update(data)
    .digest("hex")
    .toUpperCase();
  const installer = fs.readFileSync(
    path.join(__dirname, "../installer/Install.ps1"),
    "utf8",
  );
  assert.ok(installer.includes(checksum));
  assert.match(
    fs.readFileSync(path.join(dir, "ChakraPetch-OFL.txt"), "utf8"),
    /SIL Open Font License/i,
  );
});
