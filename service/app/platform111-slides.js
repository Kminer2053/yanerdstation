// The geographic viewer and the travel game use the same two rectified stills.
import config from './seoul-platform111.json' with {type:'json'};

export const PLATFORM111_MEDIA = Object.freeze({
  images: Object.freeze({'2F': config.media.image, '3F': config.media.image}),
  departures: config.tids.image,
  basis: '서울역 현장 사진을 바탕으로 왼쪽 미디어 화면과 오른쪽 열차행선안내 화면을 분리했습니다. 두 층에서 동일한 전광판을 봅니다.',
  creditHtml: '서울역 플랫폼111 · 기본 사진은 2026년 9월 11일 현장 촬영본입니다. 미디어는 17시 37분, 행선안내는 17시 46분에 촬영했으며 실시간 정보가 아닙니다. 연결된 운행 안내에는 별도로 기준 시각을 표시합니다.',
});
