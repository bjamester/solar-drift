import assert from 'node:assert/strict';
import { after, test } from 'node:test';
import { createServer } from 'vite';

const server = await createServer({ configFile: false, server: { middlewareMode: true, hmr: false, ws: false } });
after(() => server.close());

const { TARGET_OBJECTS } = await server.ssrLoadModule('/src/simulation/bodies.ts');
const { BODY_INFO } = await server.ssrLoadModule('/src/ui/bodyInfoData.ts');

test('every selectable object has a complete, sourced information entry', () => {
  for (const { id } of TARGET_OBJECTS) {
    const info = BODY_INFO[id];
    assert.ok(info, `Missing information for ${id}`);
    for (const field of ['description', 'diameter', 'mass', 'temperature', 'composition', 'atmosphere', 'sunDistance', 'orbit', 'additional']) {
      assert.ok(info[field]?.trim(), `Missing ${field} for ${id}`);
    }
    assert.ok(info.sources.length > 0, `Missing sources for ${id}`);
    for (const source of info.sources) {
      assert.ok(source.label.trim());
      assert.equal(new URL(source.url).protocol, 'https:');
    }
  }
});
