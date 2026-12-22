"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const core = require("../src/shared/core.js");

const kalibr = core.getTargetSpec("kalibr36h11");
const opencv = core.getTargetSpec("opencv36h11");

test("the target contains 36 unique AprilTag 36h11 codes", () => {
  assert.equal(core.GRID_ROWS, 6);
  assert.equal(core.GRID_COLS, 6);
  assert.equal(core.DATA_MODULES, 6);
  assert.equal(core.TAGS.length, 36);
  assert.equal(new Set(core.TAGS).size, 36);
});

test("the two target specifications define their detector borders", () => {
  assert.deepEqual(
    {
      moduleCount: kalibr.moduleCount,
      borderModules: kalibr.borderModules,
      pixelStep: kalibr.pixelStep,
      rotation: kalibr.rotation,
      idRowsFromBottom: kalibr.idRowsFromBottom,
      symmetricCorners: kalibr.symmetricCorners
    },
    {
      moduleCount: 10,
      borderModules: 2,
      pixelStep: 10,
      rotation: 2,
      idRowsFromBottom: true,
      symmetricCorners: true
    }
  );
  assert.deepEqual(
    {
      moduleCount: opencv.moduleCount,
      borderModules: opencv.borderModules,
      pixelStep: opencv.pixelStep,
      rotation: opencv.rotation,
      idRowsFromBottom: opencv.idRowsFromBottom,
      symmetricCorners: opencv.symmetricCorners
    },
    {
      moduleCount: 8,
      borderModules: 1,
      pixelStep: 40,
      rotation: 0,
      idRowsFromBottom: false,
      symmetricCorners: false
    }
  );
  assert.throws(() => core.getTargetSpec("toString"), RangeError);
});

test("Kalibr keeps official bottom-up tag IDs while OpenCV keeps the legacy order", () => {
  assert.equal(core.tagIdAtVisualPosition(0, 0, kalibr), 30);
  assert.equal(core.tagIdAtVisualPosition(5, 0, kalibr), 0);
  assert.equal(core.tagIdAtVisualPosition(0, 5, kalibr), 35);
  assert.equal(core.tagIdAtVisualPosition(0, 0, opencv), 0);
  assert.equal(core.tagIdAtVisualPosition(5, 5, opencv), 35);
});

test("tag sizes stay aligned for both module layouts", () => {
  assert.equal(core.compatibleTagPixels(39, opencv), 40);
  assert.equal(core.compatibleTagPixels(119, opencv), 80);
  assert.equal(core.compatibleTagPixels(120, opencv), 120);
  assert.equal(core.compatibleTagPixels(39, kalibr), 40);
  assert.equal(core.compatibleTagPixels(119, kalibr), 110);
  assert.equal(core.compatibleTagPixels(120, kalibr), 120);

  assert.deepEqual(core.calculateLayout(120, opencv), {
    specId: "opencv36h11",
    tagPixels: 120,
    gapPixels: 36,
    marginPixels: 60,
    modulePixels: 15,
    gridPixels: 900,
    totalPixels: 1020,
    moduleCount: 8,
    borderModules: 1
  });
  assert.deepEqual(core.calculateLayout(120, kalibr), {
    specId: "kalibr36h11",
    tagPixels: 120,
    gapPixels: 36,
    marginPixels: 60,
    modulePixels: 12,
    gridPixels: 900,
    totalPixels: 1020,
    moduleCount: 10,
    borderModules: 2
  });
});

test("automatic fitting selects the largest compatible size per specification", () => {
  assert.equal(core.fitTagPixels(1020, 1200, opencv), 120);
  assert.equal(core.fitTagPixels(1019, 1200, opencv), 80);
  assert.equal(core.fitTagPixels(1020, 1200, kalibr), 120);
  assert.equal(core.fitTagPixels(1019, 1200, kalibr), 110);
});

test("Kalibr and OpenCV matrices share the code area and use different borders", () => {
  for (let id = 0; id < core.TAGS.length; id += 1) {
    const cvMatrix = core.markerMatrix(core.TAGS[id], opencv);
    const kalibrMatrix = core.markerMatrix(core.TAGS[id], kalibr);

    assert.equal(cvMatrix.length, 8);
    assert.equal(kalibrMatrix.length, 10);
    for (let row = 0; row < 10; row += 1) {
      for (let col = 0; col < 10; col += 1) {
        const inBorder = row < 2 || col < 2 || row >= 8 || col >= 8;
        if (inBorder) {
          assert.equal(kalibrMatrix[row][col], true, `ID ${id} border`);
        }
      }
    }
    for (let row = 0; row < 6; row += 1) {
      for (let col = 0; col < 6; col += 1) {
        assert.equal(
          kalibrMatrix[row + 2][col + 2],
          cvMatrix[6 - row][6 - col],
          `ID ${id} data at ${row},${col}`
        );
      }
    }
  }
});

test("ID 0 matches the known OpenCV and official Kalibr rasters", () => {
  const rows = (matrix) => matrix.map((row) => (
    row.map((module) => module ? "1" : "0").join("")
  ));

  assert.deepEqual(rows(core.markerMatrix(core.TAGS[0], opencv)), [
    "11111111",
    "11101111",
    "11001011",
    "11110101",
    "11110011",
    "10100011",
    "10101001",
    "11111111"
  ]);
  assert.deepEqual(rows(core.markerMatrix(core.TAGS[0], kalibr)), [
    "1111111111",
    "1111111111",
    "1100101011",
    "1110001011",
    "1110011111",
    "1101011111",
    "1110100111",
    "1111101111",
    "1111111111",
    "1111111111"
  ]);
});

test("all Kalibr data rasters match the independent official 36h11 table", () => {
  const officialCodes = [
    "d5d628584", "d97f18b49", "dd280910e", "e479e9c98", "ebcbca822", "f31dab3ac",
    "056a5d085", "10652e1d4", "22b1dfead", "265ad0472", "34fe91b86", "3ff962cd5",
    "43a25329a", "474b4385f", "4e9d243e9", "5246149ae", "5997f5538", "683bb6c4c",
    "6be4a7211", "7e3158eea", "81da494af", "858339a74", "8cd51a5fe", "9f21cc2d7",
    "a2cabc89c", "adc58d9eb", "b16e7dfb0", "b8c05eb3a", "d25ef139d", "d607e1962",
    "e4aba3076", "2dde6a3da", "43d40c678", "5620be351", "64c47fa65", "686d7002a"
  ];

  for (const [id, codeText] of officialCodes.entries()) {
    const code = BigInt(`0x${codeText}`);
    const actual = core.markerMatrix(core.TAGS[id], kalibr)
      .slice(2, 8)
      .map((row) => row.slice(2, 8));
    const expected = Array.from({ length: 6 }, (_, row) => (
      Array.from({ length: 6 }, (_, col) => {
        const sourceRow = 5 - row;
        const sourceCol = 5 - col;
        const bitIndex = BigInt(6 * sourceRow + sourceCol);
        return (code & (1n << bitIndex)) === 0n;
      })
    ));
    assert.deepEqual(actual, expected, `ID ${id} official raster`);
  }
});

test("a measured tag size takes precedence over a screen estimate", () => {
  const measured = core.physicalTagSize({
    measuredTagMm: 24.8,
    screenWidthMm: 600,
    nativeWidthPx: 3840,
    tagPixels: 160
  });
  assert.deepEqual(measured, { millimeters: 24.8, source: "Measured" });

  const estimated = core.physicalTagSize({
    measuredTagMm: null,
    screenWidthMm: 600,
    nativeWidthPx: 3840,
    tagPixels: 160
  });
  assert.deepEqual(estimated, { millimeters: 25, source: "Estimated from display" });
});

test("Kalibr YAML uses metres and a stable trailing newline", () => {
  assert.equal(
    core.createKalibrYaml(25),
    [
      "target_type: 'aprilgrid'",
      "tagCols: 6",
      "tagRows: 6",
      "tagSize: 0.02500000",
      "tagSpacing: 0.30",
      ""
    ].join("\n")
  );
  assert.throws(() => core.createKalibrYaml(0), TypeError);
});

test("SVG generation keeps every rectangle on integer device pixels", () => {
  for (const spec of [opencv, kalibr]) {
    const layout = core.calculateLayout(120, spec);
    const markup = core.buildTargetMarkup(layout, spec);
    assert.match(
      markup,
      new RegExp(`^<rect width="1020" height="1020" fill="#fff"/>`)
    );

    const numbers = [...markup.matchAll(/(?:x|y|width|height)="([0-9.]+)"/g)]
      .map((match) => Number(match[1]));
    assert.ok(numbers.length > 100);
    assert.ok(numbers.every(Number.isInteger));

    const cornerPatchCount = (markup.match(/width="36" height="36"/g) || []).length;
    assert.equal(cornerPatchCount, spec.symmetricCorners ? 49 : 0);
  }
});
