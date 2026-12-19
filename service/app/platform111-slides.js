// The geographic viewer and the travel game use the same two rectified stills.
import config from './seoul-platform111.json' with {type:'json'};

export const PLATFORM111_MEDIA = Object.freeze({
  images: Object.freeze({'2F': config.media.image, '3F': config.media.image}),
  departures: config.tids.image,
  basis: '왼쪽은 서울역에서 촬영한 미디어 작품, 오른쪽은 국토교통부 TAGO 서울역 출발 예정 시간표입니다. 2·3층에서 같은 전광판을 봅니다.',
  creditHtml: '서울역 플랫폼111 · <a href="https://www.data.go.kr/data/15098552/openapi.do" target="_blank" rel="noopener noreferrer">국토교통부 TAGO 열차정보</a> 기준이며 실시간 정보가 아닙니다. 기본 자료는 <a href="https://oneul.ttpk.co.kr/train/station/seoul" target="_blank" rel="noopener noreferrer">2026년 12월 20·21일 서울역 공개 시간표</a>입니다. 다른 날은 평일·주말별 기준일을 표시합니다. 방면은 확인된 정차역 기준으로 실제 종착역과 다를 수 있습니다. 연결 오류 시 2026년 9월 11일 촬영본을 표시합니다.',
});
