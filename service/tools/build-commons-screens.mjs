// The primary viewer and Commons consume the same checked-in field photos.
// Never re-encode them during a build, or bake a second perspective transform.
import assert from 'node:assert/strict';
import sharp from 'sharp';
import {PLATFORM111,PLATFORM111_SURFACES} from '../app/seoul-platform111.js';
import {PLATFORM111_MEDIA} from '../app/platform111-slides.js';

assert.notEqual(PLATFORM111.media.image, PLATFORM111.tids.image);
for(const floor of PLATFORM111.visibleFloors){
  assert.equal(PLATFORM111_MEDIA.images[floor],PLATFORM111.media.image);
}
assert.equal(PLATFORM111_MEDIA.departures,PLATFORM111.tids.image);
await Promise.all(PLATFORM111_SURFACES.map(async surface=>{
  const url=new URL('../public'+surface.image,import.meta.url);
  const info=await sharp(decodeURIComponent(url.pathname)).metadata();
  const ratio=(surface.end-surface.start)/PLATFORM111.height;
  assert.equal(info.format,'webp',surface.id);
  assert.equal(info.width,surface.imageWidth,surface.id);
  assert.equal(info.height,surface.imageHeight,surface.id);
  assert.ok(Math.abs(info.width/info.height/ratio-1)<.003,surface.id+' 화면 비율 오류');
  assert.ok(!info.exif&&!info.xmp&&!info.iptc,surface.id+' 촬영 메타데이터가 포함돼 있습니다.');
  assert.equal(info.pages??1,1,surface.id+' 정지 사진만 사용할 수 있습니다.');
}));
console.log('플랫폼111의 현장 사진 2장과 매체·행선안내 영역 비율을 확인했습니다.');
