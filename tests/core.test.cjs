"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const core = require("../src/shared/core.js");

test("the target contains the expected 6 x 6 AprilTags", () => {
  assert.equal(core.GRID_ROWS, 6);
  assert.equal(core.GRID_COLS, 6);
  assert.equal(core.TAGS.length, 36);
  assert.equal(new Set(core.TAGS).size, 36);
});

test("tag sizes stay aligned to complete 8 x 8 modules and 0.30 gaps", () => {
  assert.equal(core.compatibleTagPixels(39), 40);
  assert.equal(core.compatibleTagPixels(119), 80);
  assert.equal(core.compatibleTagPixels(120), 120);

  const layout = core.calculateLayout(120);
  assert.deepEqual(layout, {
    tagPixels: 120,
    gapPixels: 36,
    marginPixels: 60,
    modulePixels: 15,
    gridPixels: 900,
    totalPixels: 1020
  });
});

test("automatic fitting selects the largest compatible size", () => {
  assert.equal(core.fitTagPixels(1020, 1200), 120);
  assert.equal(core.fitTagPixels(1019, 1200), 80);
});

test("a measured tag size takes precedence over a screen estimate", () => {
  const measured = core.physicalTagSize({
    measuredTagMm: 24.8,
    screenWidthMm: 600,
    nativeWidthPx: 3840,
    tagPixels: 160
  });
  assert.deepEqual(measured, { millimeters: 24.8, source: "尺子实测" });

  const estimated = core.physicalTagSize({
    measuredTagMm: null,
    screenWidthMm: 600,
    nativeWidthPx: 3840,
    tagPixels: 160
  });
  assert.deepEqual(estimated, { millimeters: 25, source: "屏幕参数估算" });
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
  const layout = core.calculateLayout(120);
  const markup = core.buildTargetMarkup(layout);
  assert.match(markup, /^<rect width="1020" height="1020" fill="#fff"\/>/);

  const numbers = [...markup.matchAll(/(?:x|y|width|height)="([0-9.]+)"/g)]
    .map((match) => Number(match[1]));
  assert.ok(numbers.length > 100);
  assert.ok(numbers.every(Number.isInteger));
});
