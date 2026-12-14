"use strict";

const fs = require("node:fs");
const path = require("node:path");
const fontkit = require("fontkit");
const { decompress } = require("wawoff2");

/** Resolve a static Latin face from the versions pinned in package-lock.json. */
function fontFile(family, weight) {
  return require.resolve(
    `@fontsource/${family}/files/${family}-latin-${weight}-normal.woff2`,
  );
}

const instrument = fontFile("chakra-petch", 400);

/** Load the three faces used for the baked-in labels. */
function loadFonts() {
  return {
    runner: fontkit.openSync(fontFile("unbounded", 600)),
    title: fontkit.openSync(fontFile("bodoni-moda", 400)),
    instrument: fontkit.openSync(instrument),
  };
}

/**
 * ANT loads live widget fonts from disk as TrueType. Expand the same face
 * used in the video and keep its redistribution notice alongside it.
 * @param {string} directory Build output directory.
 */
async function prepareWidgets(directory) {
  const ttf = await decompress(fs.readFileSync(instrument));
  fs.writeFileSync(path.join(directory, "ChakraPetch.ttf"), ttf);
  fs.copyFileSync(
    require.resolve("@fontsource/chakra-petch/LICENSE"),
    path.join(directory, "ChakraPetch-OFL.txt"),
  );
}

if (require.main === module) {
  prepareWidgets(process.cwd()).catch((error) => {
    console.error(error);
    process.exitCode = 1;
  });
}

module.exports = { loadFonts, prepareWidgets };
