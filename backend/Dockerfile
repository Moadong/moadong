# syntax=docker/dockerfile:1

# ./gradlew bootJar로 만든 JAR를 빌더의 아키텍처에서 한 번만 분리한다.
FROM --platform=$BUILDPLATFORM eclipse-temurin:17-jre AS extract
WORKDIR /builder
COPY build/libs/moadong.jar ./
RUN java -Djarmode=tools -jar moadong.jar extract --layers --destination layers \
    && find layers -exec touch -d @0 {} +

# 새 빌더에서도 같은 레이어가 나오도록 추출 시각을 고정하고,
# COPY --link가 시각이 다른 상위 디렉터리를 만들지 않게 한 단계 경로에 복사한다.
FROM eclipse-temurin:17-jre
WORKDIR /moadong/backend
COPY --link --from=extract /builder/layers/dependencies/ /moadong/
COPY --link --from=extract /builder/layers/spring-boot-loader/ /moadong/
COPY --link --from=extract /builder/layers/snapshot-dependencies/ /moadong/
COPY --link --from=extract /builder/layers/application/ /moadong/
ENTRYPOINT ["java", "-jar", "/moadong/moadong.jar"]
