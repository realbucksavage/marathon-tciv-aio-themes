"use strict";

const { Resvg } = require("@resvg/resvg-js");

/**
 * @typedef {[number, number, number]} Widget Horizontal position, vertical position and font size.
 * @typedef {{x:number, y:number, width:number, angle:number}} Ship Center in pixels and clockwise rotation in degrees.
 * @typedef {{panelY:number, grid:[number,number,number], ship:Ship, widgets:Widget[]}} Theme
 * @typedef {keyof typeof themes} ThemeName
 * @typedef {"instrument"|"runner"|"title"} Face
 * @typedef {{paths:string, box:{width:number,height:number,minX:number,maxY:number}}} Outline
 */

/**
 * Widget order matches archive.json: CPU and GPU temperatures, RAM usage,
 * CPU and GPU usage, day, month and time. The packager reorders these for ANT.
 * Grid entries are the vertical center and the two radii of the projected map.
 * @satisfies {Record<string, Theme>}
 */
const themes = {
  horizon: {
    widgets: [
      [71, 187, 18],
      [160, 187, 18],
      [249, 187, 15],
      [71, 218, 14],
      [160, 218, 14],
      [98, 254, 13],
      [129, 254, 13],
      [195, 254, 14],
    ],
    panelY: 164,
    grid: [98, 141, 76],
    ship: { x: 157, y: 103, width: 237, angle: 15 },
  },
  overhead: {
    widgets: [
      [76, 202, 17],
      [160, 202, 17],
      [244, 202, 14],
      [76, 229, 13],
      [160, 229, 13],
      [98, 265, 13],
      [129, 265, 13],
      [195, 265, 14],
    ],
    panelY: 180,
    grid: [104, 141, 76],
    ship: { x: 158, y: 108, width: 251, angle: 10 },
  },
  splitPanel: {
    widgets: [
      [59, 147, 18],
      [261, 147, 18],
      [189, 234, 15],
      [59, 181, 14],
      [261, 181, 14],
      [98, 265, 13],
      [129, 265, 13],
      [195, 265, 14],
    ],
    panelY: 228,
    grid: [129, 157, 91],
    ship: { x: 150, y: 132, width: 188, angle: -32 },
  },
};

const black = "#040407";
const lime = "#d2ff00";
const white = "#f6f6ee";
const blue = "#334cff";
const frameCount = 120;

/**
 * Collect SVG in paint order on a 320 by 320 logical display.
 */
class Canvas {
  /**
   * @param {(word:string, face:Face) => Outline} shape Cached font outlines for this batch.
   */
  constructor(shape) {
    this.shape = shape;
    this.svg = "";
  }

  /**
   * @param {number} x Left edge.
   * @param {number} y Top edge.
   * @param {number} width
   * @param {number} height
   * @param {string} color
   */
  rect(x, y, width, height, color) {
    this.svg += `<rect x="${x}" y="${y}" width="${width}" height="${height}" fill="${color}"/>`;
  }

  /**
   * @param {number} x Center X.
   * @param {number} y Center Y.
   * @param {number} radius
   * @param {string} color
   */
  dot(x, y, radius, color) {
    this.svg += `<circle cx="${x}" cy="${y}" r="${radius}" fill="${color}"/>`;
  }

  /**
   * @param {number[][]} points Ordered x,y pairs. Repeat the first point to close the path.
   * @param {string} color
   * @param {number} [width] Stroke width in display pixels.
   */
  line(points, color, width = 1) {
    this.svg += `<polyline points="${points.join(" ")}" stroke="${color}" fill="none" stroke-width="${width}"/>`;
  }

  /**
   * Fit the visible glyphs to a box centered on (x, y).
   * @param {string} word
   * @param {number} x
   * @param {number} y
   * @param {number} width
   * @param {number} height
   * @param {string} color
   * @param {Face} [face]
   */
  label(word, x, y, width, height, color, face = "instrument") {
    const { paths, box } = this.shape(word, face);
    // Font coordinates run upward. Flip Y while fitting the ink to the label.
    const transform = [
      `translate(${x - width / 2} ${y - height / 2})`,
      `scale(${width / box.width} ${-height / box.height})`,
      `translate(${-box.minX} ${-box.maxY})`,
    ].join(" ");
    this.svg += `<g fill="${color}" transform="${transform}">${paths}</g>`;
  }

  /**
   * @returns {Buffer} A 640 by 640 PNG for the Lanczos downsampling pass.
   */
  png() {
    const source = `<svg xmlns="http://www.w3.org/2000/svg" width="320" height="320">${this.svg}</svg>`;
    return new Resvg(source, { fitTo: { mode: "width", value: 640 } })
      .render()
      .asPng();
  }
}

/**
 * Share shaped text across frames while keeping each SVG independent.
 * @param {object} options
 * @param {Record<Face, {layout: Function}>} options.fonts Fontkit faces keyed by label role.
 * @param {string} options.shipBase64 PNG payload without a data URL prefix.
 * @param {string} options.tag Runner name printed above the map.
 * @returns {(theme:ThemeName, frame:number) => Buffer} Render a zero-based frame as PNG.
 */
function createRenderer({ fonts, shipBase64, tag }) {
  const cache = new Map();

  function shape(word, face) {
    const key = face + ":" + word;
    if (cache.has(key)) return cache.get(key);

    const { bbox: box, glyphs, positions } = fonts[face].layout(word);
    let offset = 0;
    let paths = "";
    for (const [index, glyph] of glyphs.entries()) {
      if (!glyph.id) throw new Error(`Missing glyph in label: ${word}`);
      paths += `<path transform="translate(${offset} 0)" d="${glyph.path.toSVG()}"/>`;
      offset += positions[index].xAdvance;
    }
    if (!(box.width > 0 && box.height > 0))
      throw new Error(`Empty label: ${word}`);
    const result = { paths, box };
    cache.set(key, result);
    return result;
  }

  return function render(theme, frame) {
    const { grid, ship, panelY } = themes[theme];
    const pen = new Canvas(shape);
    drawDial(pen, frame);
    pen.svg +=
      '<defs><clipPath id="map"><circle cx="160" cy="160" r="146"/></clipPath></defs><g clip-path="url(#map)">';
    drawMap(pen, grid, frame);
    if (theme === "horizon") drawWaves(pen, panelY);
    drawShip(pen, ship, shipBase64, frame);
    if (theme === "splitPanel") drawSidePanels(pen, panelY);
    else drawColumns(pen, theme, panelY);
    pen.svg += "</g>";

    const dateY = theme === "horizon" ? 265 : 276;
    pen.rect(112, dateY + 3, 3, 3, lime);
    pen.rect(147, dateY - 8, 2, 16, lime);
    pen.rect(94, 18, 132, 18, black);
    pen.label(tag, 160, 27, 122, 13, white, "runner");
    return pen.png();
  };
}

/**
 * @param {Canvas} pen
 * @param {number} frame
 */
function drawDial(pen, frame) {
  pen.rect(0, 0, 320, 320, black);
  for (let tick = 0; tick < frameCount; tick++) {
    const angle = (tick * Math.PI) / (frameCount / 2);
    const point = (radius) => [
      160 + radius * Math.cos(angle),
      160 + radius * Math.sin(angle),
    ];
    const lit = (tick - frame + frameCount) % frameCount < 9;
    pen.line([point(tick % 5 ? 154 : 149), point(157)], lit ? lime : blue, 1.5);
  }
}

// Map the two-unit square onto a diamond. Swapping axes mirrors the near rail.
/**
 * @param {Canvas} pen
 * @param {[number,number,number]} grid Projected center Y and horizontal and vertical radii.
 * @param {number} frame Zero-based loop position.
 */
function drawMap(pen, [centerY, rx, ry], frame) {
  const project = (a, b) => [
    160 + (rx * (a - b)) / 2,
    centerY - ry + (ry * (a + b)) / 2,
  ];

  const axes = [project, (a, b) => project(b, a)];
  for (let tick = 0; tick <= 20; tick++) {
    const at = tick / 10;
    const major = tick % 5 === 0;
    for (const point of axes) {
      pen.line(
        [point(at, 0), point(at, 2)],
        major ? "#4a4c53" : "#303238",
        major ? 0.85 : 0.55,
      );
      pen.line([point(at, 2), point(at, 1.94)], "#0b0c12");
    }
  }

  for (const [side, point] of axes.entries()) {
    pen.line([point(0, 2), point(2, 2)], "#555b65", 7);
    for (let tick = 0; tick <= 40; tick++) {
      const major = tick % 5 === 0;
      const at = tick / 20;
      pen.line(
        [point(at, 2.04), point(at, major ? 1.93 : 2)],
        "#13151c",
        major ? 1.2 : 0.65,
      );
    }

    for (const [index, text] of ["44", "P8", "99"].entries()) {
      const [x, y] = point(0.23 + index * 0.52, 1.83);
      pen.svg += `<g transform="translate(${x} ${y}) rotate(${side ? 28 : -28})">`;
      pen.label(text, 0, 0, 10, 5, "#9c9fa6");
      pen.svg += "</g>";
    }

    const cursor = (frame / (frameCount / 2) + side) % 2;
    pen.line([point(cursor, 2), point(cursor + 0.07, 2)], "#ff483e", 3);
  }

  for (const [a, b] of [
    [0.2, 1.6],
    [1.6, 0.2],
    [1.8, 1.1],
    [0.6, 0.3],
  ]) {
    const [x, y] = project(a, b);
    pen.line(
      [
        [x - 6, y],
        [x, y - 3],
        [x + 6, y],
        [x, y + 3],
        [x - 6, y],
      ],
      "#787d86",
      1,
    );
    pen.dot(x, y, 1.1, "#7e8490");
  }
}

/**
 * @param {Canvas} pen
 * @param {number} panelY
 */
function drawWaves(pen, panelY) {
  for (let row = 0; row < 8; row++) {
    const points = [];
    for (let x = 0; x <= 320; x += 4) {
      points.push([x, panelY - 12 + row * 2 + (x - 160) ** 2 * 0.00095]);
    }
    const color = row % 3 ? "#17189e" : "#080865";
    pen.line(points, row === 0 ? "#89d478" : color, row === 0 ? 1 : 2.3);
  }
}

/**
 * @param {Canvas} pen
 * @param {Ship} placement
 * @param {string} image Base64 PNG payload.
 * @param {number} frame Zero-based loop position.
 */
function drawShip(pen, { x, y, width, angle }, image, frame) {
  const height = (width * 296) / 432;
  pen.svg += `<g transform="translate(${x} ${y}) rotate(${angle})">
 <image href="data:image/png;base64,${image}" x="${-width / 2}" y="${-height / 2}" width="${width}" height="${height}"/>`;

  // The reticle follows the ship's rotation and pulses twice per loop.
  const radius = 10 + 2 * Math.sin(((frame * Math.PI) / (frameCount / 2)) * 2);
  for (const dx of [-1, 1]) {
    for (const dy of [-1, 1]) {
      const cornerX = width * 0.114 + dx * radius;
      const cornerY = width * 0.022 + dy * radius;
      pen.line(
        [
          [cornerX - dx * 5, cornerY],
          [cornerX, cornerY],
          [cornerX, cornerY - dy * 5],
        ],
        lime,
        1.3,
      );
    }
  }
  pen.svg += "</g>";
}

/**
 * @param {Canvas} pen
 * @param {ThemeName} theme
 * @param {number} panelY Top edge of the telemetry panel.
 */
function drawColumns(pen, theme, panelY) {
  const bright = theme === "horizon";
  pen.rect(0, panelY, 320, 320 - panelY, black);
  pen.rect(0, panelY - 1, 320, 23, bright ? "#242ada" : black);
  for (const [index, name] of ["CPU", "GPU", "RAM"].entries()) {
    const [x] = themes[theme].widgets[index];
    pen.label(name, x, panelY + 11, 42, 12, bright ? white : "#91a7ff");
  }
  for (const x of [116, 204]) {
    pen.rect(x, panelY + 2, 1, 70, bright ? "#303058" : "#32323c");
  }
  pen.label("USED", 239, bright ? 230 : 239, 38, 9, "#a5a5b5");
  pen.label("CRYO", 96, 70, 49, 14, white, "title");
  pen.label("ARCHIVE", 96, 88, 76, 14, white, "title");
  if (bright) pen.label("TAU CETI IV", 160, 292, 88, 9, "#9cafff");
}

/**
 * @param {Canvas} pen
 * @param {number} panelY
 */
function drawSidePanels(pen, panelY) {
  pen.rect(0, panelY, 320, 320 - panelY, black);
  for (const [index, name] of ["CPU", "GPU"].entries()) {
    const [x] = themes.splitPanel.widgets[index];
    pen.rect(x - 43, 120, 86, 92, black);
    pen.label(name, x, 134, 44, 12, white);
    pen.rect(x - 27, 144, 54, 2, blue);
  }
  pen.label("RAM", 108, 246, 43, 12, "#a2acff");
}

module.exports = { themes, createRenderer, frameCount };
