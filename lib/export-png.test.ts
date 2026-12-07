import assert from 'node:assert/strict';
import test from 'node:test';
import {
  buildExportFilename,
  buildExportSvg,
  type ExportOptions,
} from './export-png';
import { analyzeSpatialIssues } from './geometry';
import { createProjectFromTemplate } from './templates';

const DEFAULT_OPTIONS: ExportOptions = {
  scale: 2,
  theme: 'light',
  includeGrid: true,
  includeClearance: true,
  includeDimensions: true,
  includeLegend: true,
};

test('buildExportSvg produces valid self-contained SVG with zero CSS var(--*)', () => {
  const project = createProjectFromTemplate('studio-15m2', 'vi');
  const variant = project.variants[0]!;
  const issues = analyzeSpatialIssues(variant, project.mode);

  for (const theme of ['light', 'dark'] as const) {
    const result = buildExportSvg(
      project,
      variant,
      issues,
      { ...DEFAULT_OPTIONS, theme },
      'vi',
    );

    assert.ok(result.svg.startsWith('<svg xmlns="http://www.w3.org/2000/svg"'));
    assert.ok(result.svg.endsWith('</svg>'));
    assert.equal(result.svg.includes('var(--'), false);
    assert.ok(result.width >= 900);
    assert.ok(result.height >= 480);
    assert.ok(result.svg.includes('room.exe'));
    assert.ok(result.svg.includes(variant.label));
  }
});

test('buildExportSvg handles L-shape room and imperial units cleanly', () => {
  const project = createProjectFromTemplate('bedroom-lshape', 'en');
  project.unit = 'imperial';
  const variant = project.variants[0]!;
  const issues = analyzeSpatialIssues(variant, project.mode);

  const result = buildExportSvg(
    project,
    variant,
    issues,
    { ...DEFAULT_OPTIONS, theme: 'dark', scale: 3 },
    'en',
  );

  assert.equal(result.svg.includes('var(--'), false);
  assert.ok(result.svg.includes('sq ft'));
  assert.ok(result.svg.includes('room.exe'));
  assert.ok(result.svg.includes('Furniture'));
});

test('buildExportSvg escapes XML characters in project, variant, and item labels', () => {
  const project = createProjectFromTemplate('studio-15m2', 'en');
  project.name = 'Studio <A> & "B"';
  const variant = project.variants[0]!;
  variant.label = "Plan '1' & <2>";
  if (variant.items[0]) {
    variant.items[0].label = 'Bed <160> & "Oak"';
  }

  const result = buildExportSvg(project, variant, [], DEFAULT_OPTIONS, 'en');

  assert.ok(result.svg.includes('Studio &lt;A&gt; &amp; &quot;B&quot;'));
  assert.ok(result.svg.includes('Plan &#39;1&#39; &amp; &lt;2&gt;'));
  assert.ok(result.svg.includes('Bed &lt;160&gt; &amp; &quot;Oak&quot;'));
  assert.equal(result.svg.includes('<A>'), false);
});

test('buildExportSvg toggles grid, clearance/door swings, dimensions, and legend', () => {
  const project = createProjectFromTemplate('studio-15m2', 'en');
  const variant = project.variants[0]!;
  const issues = analyzeSpatialIssues(variant, project.mode);

  const full = buildExportSvg(project, variant, issues, DEFAULT_OPTIONS, 'en');
  const minimal = buildExportSvg(
    project,
    variant,
    issues,
    {
      scale: 2,
      theme: 'light',
      includeGrid: false,
      includeClearance: false,
      includeDimensions: false,
      includeLegend: false,
    },
    'en',
  );

  assert.ok(full.svg.includes('id="exp-grid-major"'));
  assert.equal(minimal.svg.includes('id="exp-grid-major"'), false);

  assert.ok(full.svg.includes('room.exe'));
  assert.equal(minimal.svg.includes('room.exe'), false);
  assert.ok(full.height > minimal.height);
});

test('buildExportSvg renders non-blocking rugs before solid furniture items', () => {
  const project = createProjectFromTemplate('studio-15m2', 'en');
  const variant = project.variants[0]!;
  variant.items.push({
    id: 'rug-test',
    presetId: 'rug-160x230',
    category: 'appliance',
    label: 'ZZZ_FLOOR_RUG',
    x: 40,
    y: 40,
    width: 160,
    depth: 200,
    rotation: 0,
    color: '#E6EBF1',
    nonBlocking: true,
  });

  const solidItem = variant.items.find((i) => !i.nonBlocking);
  assert.ok(solidItem);
  solidItem.label = 'AAA_SOLID_ITEM';

  const result = buildExportSvg(
    project,
    variant,
    [],
    { ...DEFAULT_OPTIONS, includeLegend: false },
    'en',
  );

  const rugIdx = result.svg.indexOf('ZZZ_FLOOR_RUG');
  const solidIdx = result.svg.indexOf('AAA_SOLID_ITEM');
  assert.ok(rugIdx > 0);
  assert.ok(solidIdx > rugIdx);
});

test('buildExportFilename creates clean ascii filenames with scale suffix', () => {
  assert.equal(
    buildExportFilename('Phòng trọ 15m²', 'Phương án A', 2),
    'phong-tro-15m-phuong-an-a-2x.png',
  );
  assert.equal(
    buildExportFilename('   ', 'Option B', 3),
    'room-plan-option-b-3x.png',
  );
});

test('buildExportSvg renders clean empty room state when all items are deleted', () => {
  const project = createProjectFromTemplate('empty-room', 'vi');
  const variant = project.variants[0]!;
  assert.equal(variant.items.length, 0);

  const result = buildExportSvg(project, variant, [], DEFAULT_OPTIONS, 'vi');
  assert.ok(result.svg.startsWith('<svg xmlns="http://www.w3.org/2000/svg"'));
  assert.equal(result.svg.includes('var(--'), false);
  assert.ok(result.svg.includes('Phòng đang trống'));
});

test('default templates produce zero spatial issues out of the box', () => {
  for (const templateId of ['rental-room-15m2', 'l-shape-bedroom', 'empty-room']) {
    const project = createProjectFromTemplate(templateId, 'vi');
    for (const variant of project.variants) {
      const issues = analyzeSpatialIssues(variant, project.mode);
      assert.equal(
        issues.length,
        0,
        `Expected 0 spatial issues for ${templateId} (${variant.label}), got ${JSON.stringify(issues)}`,
      );
    }
  }
});
