# 이번 역은 빌런입니다

서울 지하철 한 칸에서 승객들 사이에 숨어 상대를 찾는 90초짜리 3D 대전 게임입니다. 한 열차에 플레이어 두 명과 승객 NPC 열두 명이 탑승합니다.

[게임 열기](https://chill7549.github.io/ProjectHoV/) · [대전 서버를 Render에 배포](https://render.com/deploy?repo=https://github.com/chill7549/ProjectHoV)

![단소를 들고 있는 빌런과 지하철 승객들](public/cover.png)

## 플레이

- **바로 탑승**을 누르면 상대를 기다리는 동안 봇과 연습합니다. 다른 플레이어가 도착하면 새 대결이 시작됩니다.
- **친구 초대**로 전용 방을 만들고 복사한 링크를 한 명에게 보내세요. 두 명이 들어오면 자동으로 시작합니다.
- **혼자 연습**은 대전 서버에 연결하지 않고 브라우저에서 실행됩니다. 역할을 직접 고를 수 있습니다.

히어로는 목격담을 듣고 빌런을 찾아 소동 3회를 막습니다. 단소빌런은 제자리에서 3초 동안 시비를 걸어야 소동 점수를 얻습니다. 두 역할 모두 상대를 두 번 맞히면 이깁니다. 빨간 표식이 있는 가장 가까운 승객이 공격 대상입니다. NPC도 비슷한 차림으로 단소를 내밀며, NPC를 두 번 때리면 강제 하차합니다.

| 행동 | PC | 모바일 |
|---|---|---|
| 이동 | WASD 또는 방향키 | 왼쪽 조이스틱 |
| 천천히 걷기 | Shift와 이동 키 | 조이스틱을 살짝 밀기 |
| 휴대폰 위장 | Q | 위장 |
| 목격담 또는 단소 시비 | E | 역할별 기술 |
| 공격 | Space 또는 객실 클릭 | 공격 |

## 실행

Node.js 24와 npm을 사용합니다. 저장소 루트에서 다음 명령을 실행한 뒤 [로컬 게임](http://127.0.0.1:2567/)을 두 탭에 열면 대전을 시험할 수 있습니다.

```sh
npm ci
npm run dev
```

배포용 빌드는 `npm run build`로 만들고 `npm start`로 실행합니다. 서버가 정적 게임 파일과 Colyseus WebSocket을 한 포트에서 제공합니다. 기본 주소는 루프백이며 환경 변수 `HOST`와 `PORT`로 변경할 수 있습니다.

## GitHub Pages와 별도 서버

1. 위 Render 배포 링크에서 무료 웹 서비스 한 개를 배포합니다. 서비스는 `render.yaml`을 사용합니다. 게임은 메모리에 방을 유지하므로 인스턴스는 하나만 사용하세요.
2. 발급된 서비스의 HTTPS 주소에서 메인 화면을 열어 확인합니다. `/health` 경로는 준비 상태를 반환합니다. 무료 인스턴스는 한동안 이용하지 않으면 다시 깨어나는 데 시간이 걸릴 수 있습니다.
3. GitHub 저장소의 Settings → Secrets and variables → Actions → Variables에서 `VITE_GAME_SERVER`에 Render 서비스의 HTTPS 주소를 넣습니다. 이 값은 빌드에 포함되므로 비밀번호나 초대 키를 넣지 마세요.
4. Settings → Pages에서 GitHub Actions를 선택하고 Actions → Publish game → Run workflow를 실행합니다. 이후 main 브랜치에 변경 사항을 푸시할 때마다 자동 배포됩니다. 서버 주소가 비어 있으면 Pages에서는 혼자 연습만 가능합니다.

## 테스트

`npm test`는 시뮬레이션과 매칭 규칙을 확인합니다. 서버 실행 중에는 `node tests/network.mjs`로 실제 소켓 두 개를 연결하고 `npm run check:browser`로 Chrome의 PC 및 터치 화면에서 대결과 재경기를 확인합니다.

## 디자인

[7호선 단소 시비](https://www.joongang.co.kr/article/21496029), [헤드폰을 쓴 지하철 댄서](https://www.youtube.com/watch?v=-JXxUe30OzY), [금빛 갑옷 승객](https://www.ohmynews.com/NWS_Web/View/at_pg.aspx?CNTN_CD=A0003044024), [3호선 통로 춤](https://news.sbs.co.kr/news/endPage.do?news_id=N1006544465)에서 의상과 몸짓에 대한 아이디어를 얻었습니다. 캐릭터와 모션은 직접 구성한 가상 인물이며 타이틀 일러스트는 이미지 생성 도구로 제작했습니다. 효과음은 Web Audio로 합성합니다.
