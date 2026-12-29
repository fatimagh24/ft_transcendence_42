# Build context: backend/
FROM eclipse-temurin:21-jdk AS build
WORKDIR /src
COPY halaqa-backend/mvnw halaqa-backend/pom.xml ./
COPY halaqa-backend/.mvn .mvn
RUN sh mvnw -q -B dependency:go-offline
COPY halaqa-backend/src src
# Tests need Docker (Testcontainers); they run in CI and before every push, not inside the image build.
RUN sh mvnw -q -B package -DskipTests && cp target/halaqa-backend-*.jar app.jar

FROM eclipse-temurin:21-jre
RUN useradd --system --uid 10001 --home-dir /app halaqa \
    && mkdir -p /app /data/files \
    && chown -R halaqa:halaqa /app /data
WORKDIR /app
COPY --from=build --chown=halaqa:halaqa /src/app.jar app.jar
USER halaqa
EXPOSE 8080
# No curl in the JRE image: bash's /dev/tcp asks the health endpoint directly.
HEALTHCHECK --interval=15s --timeout=5s --start-period=60s --retries=5 \
    CMD bash -c 'exec 3<>/dev/tcp/127.0.0.1/8080 && printf "GET /actuator/health HTTP/1.0\r\nHost: localhost\r\n\r\n" >&3 && grep -q "\"UP\"" <&3'
ENTRYPOINT ["java", "-XX:MaxRAMPercentage=75", "-jar", "app.jar"]
