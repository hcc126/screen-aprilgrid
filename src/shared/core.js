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
  const DATA_MODULES = 6;
  const TAG_SPACING = 0.30;
  // Kept for the deterministic application icon, which uses the OpenCV raster.
  const TAG_MODULES = 8;
  const TAG_PIXEL_STEP = 40;
  const MARGIN_IN_TAGS = 0.50;
  const DEFAULT_TARGET_SPEC_ID = "kalibr36h11";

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

  // Kalibr's official target rotates each code by 180 degrees and numbers tag
  // rows from the physical bottom so detector corners match the target model.
  const TARGET_SPECS = Object.freeze({
    kalibr36h11: Object.freeze({
      id: "kalibr36h11",
      label: "Kalibr / ethz_apriltag2",
      detail: "10 x 10, 2-module border",
      moduleCount: 10,
      borderModules: 2,
      pixelStep: 10,
      minimumTagPixels: 40,
      rotation: 2,
      idRowsFromBottom: true,
      symmetricCorners: true,
      yamlFileName: "aprilgrid_6x6_kalibr.yaml"
    }),
    opencv36h11: Object.freeze({
      id: "opencv36h11",
      label: "OpenCV AprilTag 36h11",
      detail: "8 x 8, 1-module border",
      moduleCount: 8,
      borderModules: 1,
      pixelStep: 40,
      minimumTagPixels: 40,
      rotation: 0,
      idRowsFromBottom: false,
      symmetricCorners: false,
      yamlFileName: "aprilgrid_6x6_opencv.yaml"
    })
  });
  const TARGET_SPEC_IDS = Object.freeze(Object.keys(TARGET_SPECS));

  function getTargetSpec(specInput = DEFAULT_TARGET_SPEC_ID) {
    const specId = specInput && typeof specInput === "object"
      ? specInput.id
      : specInput;
    const normalizedId = String(specId);
    if (!Object.hasOwn(TARGET_SPECS, normalizedId)) {
      throw new RangeError(`Unknown target specification: ${specId}`);
    }
    return TARGET_SPECS[normalizedId];
  }

  function asPositiveNumber(value) {
    const number = Number(value);
    return Number.isFinite(number) && number > 0 ? number : null;
  }

  function compatibleTagPixels(value, specInput = DEFAULT_TARGET_SPEC_ID) {
    const spec = getTargetSpec(specInput);
    const positiveValue = asPositiveNumber(value) || spec.minimumTagPixels;
    return Math.max(
      spec.minimumTagPixels,
      Math.floor(positiveValue / spec.pixelStep) * spec.pixelStep
    );
  }

  function fitTagPixels(
    availableWidth,
    availableHeight,
    specInput = DEFAULT_TARGET_SPEC_ID
  ) {
    const spec = getTargetSpec(specInput);
    const width = asPositiveNumber(availableWidth) || TAG_PIXEL_STEP;
    const height = asPositiveNumber(availableHeight) || TAG_PIXEL_STEP;
    const gridFactor = GRID_COLS + (GRID_COLS - 1) * TAG_SPACING;
    const totalFactor = gridFactor + 2 * MARGIN_IN_TAGS;
    return compatibleTagPixels(Math.min(width, height) / totalFactor, spec);
  }

  function calculateLayout(
    tagPixelsInput,
    specInput = DEFAULT_TARGET_SPEC_ID
  ) {
    const spec = getTargetSpec(specInput);
    const tagPixels = compatibleTagPixels(tagPixelsInput, spec);
    const gapPixels = Math.round(tagPixels * TAG_SPACING);
    const marginPixels = Math.round(tagPixels * MARGIN_IN_TAGS);
    const modulePixels = tagPixels / spec.moduleCount;
    const gridPixels = GRID_COLS * tagPixels + (GRID_COLS - 1) * gapPixels;
    const totalPixels = gridPixels + 2 * marginPixels;

    return Object.freeze({
      specId: spec.id,
      tagPixels,
      gapPixels,
      marginPixels,
      modulePixels,
      gridPixels,
      totalPixels,
      moduleCount: spec.moduleCount,
      borderModules: spec.borderModules
    });
  }

  function dataBit(hex, row, col) {
    const bits = Number.parseInt(hex.slice((row + 1) * 2, (row + 2) * 2), 16);
    return (bits & (1 << (DATA_MODULES - col))) !== 0;
  }

  function rotatedDataCoordinates(row, col, rotation) {
    switch (rotation % 4) {
      case 1:
        return [DATA_MODULES - 1 - col, row];
      case 2:
        return [DATA_MODULES - 1 - row, DATA_MODULES - 1 - col];
      case 3:
        return [col, DATA_MODULES - 1 - row];
      default:
        return [row, col];
    }
  }

  function markerMatrix(hex, specInput = DEFAULT_TARGET_SPEC_ID) {
    const spec = getTargetSpec(specInput);
    const matrix = [];

    for (let row = 0; row < spec.moduleCount; row += 1) {
      const matrixRow = [];
      for (let col = 0; col < spec.moduleCount; col += 1) {
        const inBorder = row < spec.borderModules
          || col < spec.borderModules
          || row >= spec.moduleCount - spec.borderModules
          || col >= spec.moduleCount - spec.borderModules;
        if (inBorder) {
          matrixRow.push(true);
          continue;
        }

        const dataRow = row - spec.borderModules;
        const dataCol = col - spec.borderModules;
        const [sourceRow, sourceCol] = rotatedDataCoordinates(
          dataRow,
          dataCol,
          spec.rotation
        );
        matrixRow.push(dataBit(hex, sourceRow, sourceCol));
      }
      matrix.push(matrixRow);
    }

    return matrix;
  }

  function markerRects(
    hex,
    originX,
    originY,
    modulePixels,
    specInput = DEFAULT_TARGET_SPEC_ID
  ) {
    const spec = getTargetSpec(specInput);
    const matrix = markerMatrix(hex, spec);
    let output = "";

    for (let row = 0; row < spec.moduleCount; row += 1) {
      for (let col = 0; col < spec.moduleCount; col += 1) {
        if (matrix[row][col]) {
          output += `<rect x="${originX + col * modulePixels}" y="${originY + row * modulePixels}" width="${modulePixels}" height="${modulePixels}"/>`;
        }
      }
    }

    return output;
  }

  function tagIdAtVisualPosition(row, col, specInput = DEFAULT_TARGET_SPEC_ID) {
    const spec = getTargetSpec(specInput);
    const tagRow = spec.idRowsFromBottom ? GRID_ROWS - 1 - row : row;
    return tagRow * GRID_COLS + col;
  }

  function symmetricCornerRects(layout, specInput = layout?.specId) {
    const spec = getTargetSpec(specInput);
    if (!spec.symmetricCorners) {
      return "";
    }

    let output = "";
    for (let row = 0; row <= GRID_ROWS; row += 1) {
      const y = layout.marginPixels - layout.gapPixels
        + row * (layout.tagPixels + layout.gapPixels);
      for (let col = 0; col <= GRID_COLS; col += 1) {
        const x = layout.marginPixels - layout.gapPixels
          + col * (layout.tagPixels + layout.gapPixels);
        output += `<rect x="${x}" y="${y}" width="${layout.gapPixels}" height="${layout.gapPixels}"/>`;
      }
    }

    return output;
  }

  function buildTargetMarkup(layout, specInput = layout?.specId) {
    const spec = getTargetSpec(specInput);
    if (layout.specId !== undefined && layout.specId !== spec.id) {
      throw new RangeError("Layout and target specifications must match");
    }

    let output = `<rect width="${layout.totalPixels}" height="${layout.totalPixels}" fill="#fff"/>`;
    output += '<g fill="#000">';
    output += symmetricCornerRects(layout, spec);

    for (let row = 0; row < GRID_ROWS; row += 1) {
      for (let col = 0; col < GRID_COLS; col += 1) {
        const id = tagIdAtVisualPosition(row, col, spec);
        const x = layout.marginPixels + col * (layout.tagPixels + layout.gapPixels);
        const y = layout.marginPixels + row * (layout.tagPixels + layout.gapPixels);
        output += markerRects(TAGS[id], x, y, layout.modulePixels, spec);
      }
    }

    return `${output}</g>`;
  }

  function physicalTagSize({ measuredTagMm, screenWidthMm, nativeWidthPx, tagPixels }) {
    const measured = asPositiveNumber(measuredTagMm);
    if (measured !== null) {
      return Object.freeze({ millimeters: measured, source: "Measured" });
    }

    const screenWidth = asPositiveNumber(screenWidthMm);
    const nativeWidth = asPositiveNumber(nativeWidthPx);
    if (screenWidth !== null && nativeWidth !== null) {
      return Object.freeze({
        millimeters: tagPixels * screenWidth / nativeWidth,
        source: "Estimated from display"
      });
    }

    return Object.freeze({ millimeters: null, source: "Not set" });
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
    DATA_MODULES,
    TAG_SPACING,
    TAG_MODULES,
    TAG_PIXEL_STEP,
    MARGIN_IN_TAGS,
    DEFAULT_TARGET_SPEC_ID,
    TARGET_SPECS,
    TARGET_SPEC_IDS,
    TAGS,
    asPositiveNumber,
    getTargetSpec,
    compatibleTagPixels,
    fitTagPixels,
    calculateLayout,
    markerMatrix,
    markerRects,
    tagIdAtVisualPosition,
    symmetricCornerRects,
    buildTargetMarkup,
    physicalTagSize,
    createKalibrYaml
  });
});
