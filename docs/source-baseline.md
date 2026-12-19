# 통합 기준과 공개 범위

| 구성 | 운영 기준 커밋 |
| --- | --- |
| 랜딩, Station One 서울역, COMMONS | Sites v90 · `94de57040b9b9e6fb39b7877f886f1823a68ec84` |
| 공개 제보, 승인, 편집기, MCP | Sites v26 · `caaed434443036f264f9d78ac6b0936917e6dbf3` |

서비스에서 유지하던 v14 편집기 사본을 v26 소스와 비교한 뒤, 최상위 `toolkit/`로 통합했습니다. 예전 서비스 GitHub `main`의 추가 변경은 영상 제작물과 그 안내에 해당합니다. 이 저장소는 서비스와 편집기의 소스 및 승인된 운영 정적 자료를 기준으로 새 이력을 시작합니다.

- 배포는 각 환경에서 사이트 프로젝트와 바인딩을 구성합니다. 서비스 Worker는 D1 `DB`, 편집기 Worker는 D1 `DB`와 R2 `UPLOADS`를 사용합니다. 샘플 환경 파일은 서비스에 있습니다.
- 정적 지도 자료와 승인된 파사드는 로컬에서 같은 흐름을 실행할 수 있도록 포함합니다. 이미지 두 장의 위치·편집 메타데이터를 제거했습니다. 가공 매출과 모형이 추정한 유동 수치의 출처는 [유동인구 파이프라인](../service/docs/footfall-data-pipeline.md)을 참조하세요.
- 제보·승인 연습은 로컬 SQLite와 임시 승인자로 실행합니다. 시연영상은 소스 검토와 별개로 바로 볼 수 있도록 경량 MP4로 제공합니다.
- 의존성은 공개본 설치 시 알려진 보안 패치가 적용되도록 Vite, sharp, source-map-js, Drizzle 도구의 하위 esbuild 버전을 조정했습니다.

## 서울역 여행체험 업데이트
2026년 12월 20일 기준으로 v84의 모바일 메뉴와 하단 안내를 유지하면서 v85의 2·3층 조명, 1인칭 이동, 행선안내 전용 화면을 통합했습니다. 원본 지도와 여행체험에 [같은 표시 면과 현장 사진](../service/docs/commons-station-light.md)을 적용합니다. 촬영 원본은 포함하지 않습니다.

v86에서는 2·3층 입체 전환과 여행자별 맞춤 저장을 추가하고, 기존 매표 단말기와 3층 내벽을 복원했습니다. 당시 플랫폼111 오른쪽에는 촬영본을 사용했습니다. 향후 승인된 피드를 연결할 때 필요한 [데이터 항목과 확인 절차](../service/docs/commons-station-light.md)를 별도로 정리했습니다.

v89에서는 플랫폼111 오른쪽에 [TAGO 출발 예정 시간표](../service/docs/commons-station-light.md)를 표시합니다. 인증키가 없을 때는 [공개된 서울역 시간표](https://oneul.ttpk.co.kr/train/station/seoul)의 2026년 12월 20일과 21일 자료를 씁니다. 다른 날짜는 참고용으로 표시합니다. 인증키는 서버에만 설정합니다.

서버는 편집에 필요한 검증 자료를 압축해 두고 처음 조회할 때만 풉니다. 빌드한 뒤 `service/`에서 `node tools/test-editor-grid.mjs`를 실행하면 보행점 일치 여부와 재사용을 확인할 수 있습니다.

원본 지도는 기기 부하에 따라 실내 조명과 반사 효과를 조절합니다. 여행체험은 맞이방에서 캐릭터를 고르는 화면으로 바로 시작하며, 소개 페이지에서도 체험 장소를 미리 볼 수 있습니다.

v90에서는 현장 사진의 상단 일러스트와 하단 출입구 안내를 그대로 사용해 원래 양식으로 복원했습니다. 시각과 날짜, 10개 열차 칸은 갱신하며 공표되지 않은 타는 곳과 지연 정보는 추정하지 않습니다.

## 두 원격에 변경 반영

GitHub의 `main`을 통합 기준으로 사용합니다. 첫 설정에서 공공 GitLab 원격을 추가합니다.

```bash
git remote add public-gitlab https://gitlab.aigov.go.kr/Kminer2053/yanerdstation.git
```

검토와 테스트를 마친 변경이 로컬 `main`에 들어오면 같은 브랜치를 두 곳에 푸시합니다.

```bash
git push origin main
git push public-gitlab main
git ls-remote --exit-code origin refs/heads/main
git ls-remote --exit-code public-gitlab refs/heads/main
```

두 조회 결과의 첫 열이 일치하면 같은 커밋이 공개된 상태입니다. 한쪽 푸시가 실패하면 해당 오류를 해결한 뒤 그 원격에 다시 푸시합니다. 두 원격의 파일을 각각 웹에서 수정하면 이력이 갈라질 수 있으므로 변경은 통합 `main`에서 관리합니다.
