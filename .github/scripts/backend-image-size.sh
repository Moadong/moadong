#!/usr/bin/env bash
set -euo pipefail

# latest가 바뀌더라도 방금 푸시한 인덱스와 그 하위 매니페스트만 조회한다.
image=${1:?image required}
index=$(docker buildx imagetools inspect --raw "$image@${2:?digest required}")

echo
echo '| 플랫폼 | 압축 레이어 합계 (MB) | 앱 레이어 (MB) |'
echo '| --- | ---: | ---: |'
for arch in arm64 amd64; do
  digest=$(jq -er --arg arch "$arch" '
    [.manifests[] | select(.platform.os == "linux" and .platform.architecture == $arch)]
    | if length == 1 then .[0].digest else error("Expected one linux/" + $arch + " image") end
  ' <<< "$index")

  # Dockerfile에서 마지막 COPY가 application 레이어다.
  docker buildx imagetools inspect --raw "$image@$digest" |
    jq -er --arg arch "$arch" '
      def mb: . / 10000 | round / 100;
      "| linux/\($arch) | \([.layers[].size] | add | mb) | \(.layers[-1].size | mb) |"
    '
done
