"use strict";

(function exposeCore(root, factory) {
  const core = factory();

  if (typeof module === "object" && module.exports) {
    module.exports = core;
    return;
  }

  root.AprilGridCore = core;
})(typeof globalThis === "undefined" ? this : globalThis, () => {
  const GRID_ROWS = 6;
  const GRID_COLS = 6;
  const TAG_SPACING = 0.30;
  const TAG_MODULES = 8;
  const TAG_PIXEL_STEP = 40;
  const MARGIN_IN_TAGS = 0.50;

  // OpenCV DICT_APRILTAG_36h11 IDs 0..35, one hex byte per 8-pixel row.
  const TAGS = Object.freeze([
    "ffefcbf5f3a3a9ff", "ffb7a5f3e18bc9ff", "ffc7efb7fddb89ff",
    "fff3d9b58d8fb1ff", "ffddfdd785e1d1ff", "ffe5c795c9b9e1ff",
    "ffafdfa3b5cbbfff", "ffeb8fc5ebcfefff", "ffa5d1838f95f7ff",
    "ffd9bbfb95adb7ff", "ffcfc5bbd187a7ff", "ffab99ddad8187ff",
    "ffd3d79bb7d1fbff", "ff83bd9fa5e9bbff", "ffb587ede9b59bff",
    "ffc5cdebf3edebff", "fff1eba983b3cbff", "ffe7b9c9c59fd3ff",
    "ffbbf78ddbc1d3ff", "ffd591f3af9d83ff", "ff85dbb7b5a3fdff",
    "ffe9b5b1e7f3bdff", "ffc18bd3eba79dff", "ff8b97e78fd98dff",
    "ffe3dde1d5e5f5ff", "ff958da7cbe395ff", "fff9c1a1b1cbe5ff",
    "ffd1e5c3bfe7c5ff", "ffa3c7b991ade9ff", "ffddadbd83fda9ff",
    "ffc9bf9dc5d7b1ff", "ffd387d5b1a397ff", "fff1b3e7fba1fbff",
    "ffbba7c1dfddabff", "ffadb581bbe7b3ff", "ffd5fff9a9cfd3ff"
  ]);

  function asPositiveNumber(value) {
    const number = Number(value);
    return Number.isFinite(number) && number > 0 ? number : null;
  }

  function compatibleTagPixels(value) {
    const positiveValue = asPositiveNumber(value) || TAG_PIXEL_STEP;
    return Math.max(
      TAG_PIXEL_STEP,
      Math.floor(positiveValue / TAG_PIXEL_STEP) * TAG_PIXEL_STEP
    );
  }

  function fitTagPixels(availableWidth, availableHeight) {
    const width = asPositiveNumber(availableWidth) || TAG_PIXEL_STEP;
    const height = asPositiveNumber(availableHeight) || TAG_PIXEL_STEP;
    const gridFactor = GRID_COLS + (GRID_COLS - 1) * TAG_SPACING;
    const totalFactor = gridFactor + 2 * MARGIN_IN_TAGS;
    return compatibleTagPixels(Math.min(width, height) / totalFactor);
  }

  function calculateLayout(tagPixelsInput) {
    const tagPixels = compatibleTagPixels(tagPixelsInput);
    const gapPixels = Math.round(tagPixels * TAG_SPACING);
    const marginPixels = Math.round(tagPixels * MARGIN_IN_TAGS);
    const modulePixels = tagPixels / TAG_MODULES;
    const gridPixels = GRID_COLS * tagPixels + (GRID_COLS - 1) * gapPixels;
    const totalPixels = gridPixels + 2 * marginPixels;

    return Object.freeze({
      tagPixels,
      gapPixels,
      marginPixels,
      modulePixels,
      gridPixels,
      totalPixels
    });
  }

  function markerRects(hex, originX, originY, modulePixels) {
    let output = "";

    for (let row = 0; row < TAG_MODULES; row += 1) {
      const bits = Number.parseInt(hex.slice(row * 2, row * 2 + 2), 16);
      for (let col = 0; col < TAG_MODULES; col += 1) {
        if ((bits & (1 << (7 - col))) !== 0) {
          output += `<rect x="${originX + col * modulePixels}" y="${originY + row * modulePixels}" width="${modulePixels}" height="${modulePixels}"/>`;
        }
      }
    }

    return output;
  }

  function buildTargetMarkup(layout) {
    let output = `<rect width="${layout.totalPixels}" height="${layout.totalPixels}" fill="#fff"/>`;
    output += '<g fill="#000">';

    for (let row = 0; row < GRID_ROWS; row += 1) {
      for (let col = 0; col < GRID_COLS; col += 1) {
        const id = row * GRID_COLS + col;
        const x = layout.marginPixels + col * (layout.tagPixels + layout.gapPixels);
        const y = layout.marginPixels + row * (layout.tagPixels + layout.gapPixels);
        output += markerRects(TAGS[id], x, y, layout.modulePixels);
      }
    }

    return `${output}</g>`;
  }

  function physicalTagSize({ measuredTagMm, screenWidthMm, nativeWidthPx, tagPixels }) {
    const measured = asPositiveNumber(measuredTagMm);
    if (measured !== null) {
      return Object.freeze({ millimeters: measured, source: "尺子实测" });
    }

    const screenWidth = asPositiveNumber(screenWidthMm);
    const nativeWidth = asPositiveNumber(nativeWidthPx);
    if (screenWidth !== null && nativeWidth !== null) {
      return Object.freeze({
        millimeters: tagPixels * screenWidth / nativeWidth,
        source: "屏幕参数估算"
      });
    }

    return Object.freeze({ millimeters: null, source: "未设置" });
  }

  function createKalibrYaml(tagMillimeters) {
    const size = asPositiveNumber(tagMillimeters);
    if (size === null) {
      throw new TypeError("tagMillimeters must be a positive number");
    }

    return [
      "target_type: 'aprilgrid'",
      `tagCols: ${GRID_COLS}`,
      `tagRows: ${GRID_ROWS}`,
      `tagSize: ${(size / 1000).toFixed(8)}`,
      `tagSpacing: ${TAG_SPACING.toFixed(2)}`,
      ""
    ].join("\n");
  }

  return Object.freeze({
    GRID_ROWS,
    GRID_COLS,
    TAG_SPACING,
    TAG_MODULES,
    TAG_PIXEL_STEP,
    MARGIN_IN_TAGS,
    TAGS,
    asPositiveNumber,
    compatibleTagPixels,
    fitTagPixels,
    calculateLayout,
    markerRects,
    buildTargetMarkup,
    physicalTagSize,
    createKalibrYaml
  });
});
