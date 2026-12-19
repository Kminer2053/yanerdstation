// Run after npm run build. Exercise the actual bundled worker without a server.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { DEMO_PASSWORD } from '../server/demo.js';
const grid = JSON.parse(readFileSync(new URL('../server/data/validation.json', import.meta.url)));
const expected = grid.points.filter(p => p.record_kind === 'walk_point')
  .map(p => [p.review_id,p.floor,...p.geometry.coordinates]);
const original = globalThis.DecompressionStream;
let inflations = 0;
try {
  globalThis.DecompressionStream = class extends original {
    constructor(format) { super(format); inflations++; }
  };
  const { default: worker } = await import('../dist/server/index.js');
  const origin = 'https://station.test';
  const call = (path,options) => worker.fetch(new Request(origin + path, options), { DB: {} });
  assert.equal((await call('/api/demo/points')).status,401);
  assert.equal((await (await call('/api/seoul/departures')).json()).mode,'schedule');
  const login = await call('/api/demo/login',{
    method:'POST',headers:{Origin:origin,'Content-Type':'application/json'},
    body:JSON.stringify({password:DEMO_PASSWORD})
  });
  assert.equal(login.status,200);
  const cookie = login.headers.get('set-cookie').split(';')[0];
  assert.equal(inflations,0);
  for (let i=0;i<2;i++) {
    const response = await call('/api/demo/points',{headers:{cookie}});
    assert.equal(response.status,200);
    assert.deepEqual(await response.json(),expected);
    assert.equal(inflations,1);
  }
  const snapshot = await worker.fetch(new Request(origin+'/api/toolkit/seoul'),{
    ASSETS:{fetch:async () => Response.json({})}
  });
  assert.equal(snapshot.status,200);
  assert.deepEqual((await snapshot.json()).validation_points,
    grid.points.filter(p=>!p.review_id.startsWith('GRID-')));
  assert.equal(inflations,1);
  console.log('PASS: '+expected.length+'개 보행점 동일, 편집 요청 전 압축 해제 없음, 반복 조회 시 캐시 재사용');
} finally {
  globalThis.DecompressionStream = original;
}
