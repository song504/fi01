# 사멸리: 영안병동

사후세계의 병원에서 깨어난 주인공이 자신의 기억을 찾아 내려가는 PC용 1인칭 공포 게임입니다. 현재 완성된 플레이 범위는 7층 병실에서 4층 수문까지의 프롤로그이며, 4층부터 1층까지의 수문장과 최종 결말은 아직 포함하지 않습니다.

## 플레이

- 시작·이어하기·게임 계속하기 후 마우스를 움직이면 바로 시점이 회전합니다. WASD로 걷고 E 또는 왼쪽 클릭으로 가까운 물건을 조사합니다.
- F: 손전등, J: 단서 수첩, ESC: 일시정지 및 커서 해제.
- 조사창에서는 마우스로 서랍을 당기고 사진을 뒤집습니다. 환경 설정에서 마우스 감도와 음량을 조절할 수 있습니다.
- 조사창을 닫으면 시점 조작이 다시 이어집니다. 마우스 잠금이 제한된 환경에서도 게임 화면 위에서 버튼을 누르지 않고 둘러볼 수 있습니다. 이 경우 창 가장자리의 이동 제한이 있으며, WASD로 이동할 때 잠금을 다시 시도합니다.
- 시작 또는 이어하기를 누른 뒤 소리가 재생됩니다. 저장은 해당 브라우저의 로컬 저장소에 남습니다. 서로 다른 사이트 주소의 저장 데이터는 공유되지 않습니다.

## 구현 범위

실제 3D 공간의 이동과 충돌, 사진과 사물 조사, 비밀번호 퍼즐, 손전등을 끄고 숨는 복도 위협, 장면과 동기화한 유리 파손·비명, BGM, 자동/수동 저장, 위치와 시점 복구를 포함합니다. WebGL이 없는 브라우저에는 화질이 낮은 Canvas 렌더러가 적용됩니다.

이번 시각 개선에는 GLB 병상·침대 옆 서랍·의료 카트·커튼, 실제 표면 크기에 맞춘 벽·타일·금속 PBR 재질, 접지 그림자, 손전등과 천장 조명의 실시간 그림자, 뼈대가 있는 3D 위협 캐릭터의 대기·걷기 동작이 포함됩니다. 병상은 둥근 철제 난간·캐스터·접힌 이불·눌린 베개를 별도 입체 구조로 제작했습니다.

환경 설정의 `그래픽 품질`에서 고화질 또는 성능 우선을 고릅니다. WebGL을 사용할 수 없으면 간소화 모드임을 화면에 표시하고 더 가벼운 모델을 불러옵니다. 이 모드에는 PBR 법선 재질과 실시간 투영 그림자가 없습니다. 첫 실행에는 모델 로딩 화면이 표시됩니다.

환경 그래픽 보강: 회색 타일의 2K 색상 텍스처, 아이보리 벽과 녹색 하단 벽, 벽의 균열·누수 흔적, 모서리의 접촉 음영을 적용했습니다. 병실에는 창가의 차가운 빛, 단서 서랍 위의 작은 스탠드, 라디에이터, 산소·전기 패널과 입원 기록을 배치했습니다. 고화질 모드는 2048×2048 손전등 그림자, HDR 조명 번짐, FXAA 가장자리 보정을 적용하고 성능 모드는 후처리와 실시간 그림자를 생략합니다. 고화질 GPU의 실측 프레임 속도와 최종 명암은 아직 검증하지 못했습니다.

복도 휠체어는 무료 Higgsfield 3D Jutsu에서 추가 제작하고 검토한 원본 모델입니다. 바퀴살·브레이크·손잡이·처진 좌석이 입체 구조로 들어가며, 통로 충돌 범위도 함께 반영했습니다. 프로젝트의 제작본은 https://higgsfield.ai/3d-jutsu/d1466d59-e54e-4330-b485-081671863489 에 있습니다.

## 개발 및 검증

원본 프로젝트에서는 `npm ci` 후 `npm run dev`로 실행합니다. 정적 배포 파일은 `dist/`에 있으며 GitHub Pages 사본은 그 파일들을 저장소 루트에 배치합니다. 정적 파일은 HTTP 서버로 실행해야 합니다.

`node --test tests/*.test.mjs`로 진행·저장·경로·충돌·위협 규칙을 검증하고, `python tests/validate-static.py`로 파일 참조와 음원을 확인합니다. `python tests/validate-models.py`는 GLB 내장 버퍼·인덱스·스킨 가중치·애니메이션과 PBR 이미지 파일을 검사합니다. Python 검사에는 NumPy와 Pillow, 음원 검사에는 ffmpeg가 필요합니다. 이전 프롤로그 전체 경로 및 저장 복구, 이번 가구 교체 후 서랍 접근과 단서 획득을 브라우저에서 확인했습니다. 테스트 브라우저는 WebGL이 비활성화되어 실제 Windows GPU의 그림자 품질과 프레임 속도는 검증하지 못했습니다.

원본 Blender 제작 스크립트는 `tools/assets/`에 있습니다. Blender 4.3에서 `blender -b --python tools/assets/props/build_props.py`, `blender -b --python tools/assets/creature/builder.py`, `blender -b --python tools/assets/materials/build_materials.py`를 실행하면 각 스크립트 폴더에 모델·재질과 검토 이미지가 생성됩니다. 이어서 `tools/assets/build_lods.py`를 Blender로 실행하여 간소화 모델을 만듭니다. 완성 파일을 `dist/assets/models/`와 `dist/assets/materials/`에 복사합니다. Three.js 번들 원본은 `tools/three-entry.mjs`이며 GLTFLoader, SkeletonUtils, RoundedBoxGeometry, RoomEnvironment를 포함합니다.

`dist/ward-details.js`는 원본 절차적 표면 텍스처와 환경 소품을 생성합니다. `node tools/build-three.mjs`로 Three.js와 EffectComposer·RenderPass·UnrealBloomPass·OutputPass·FXAAPass를 다시 번들링할 수 있습니다. 후처리 순서는 장면 렌더 → HDR bloom → 톤 매핑·색 공간 변환 → FXAA입니다.

이미지·음원·외부 코드의 출처는 [ASSET_CREDITS.md](ASSET_CREDITS.md)를 참조하세요. Three.js의 MIT 라이선스는 정적 파일의 `vendor/THREE-LICENSE.txt`에 포함됩니다.
