# Stage 1: React / Vite Frontend bauen (nativ auf BUILDPLATFORM für schnelle Multi-Arch-Builds)
FROM --platform=$BUILDPLATFORM node:24-alpine AS ui-build
WORKDIR /src/hallOfGameUi

RUN corepack enable && corepack prepare pnpm@12 --activate

COPY hallOfGameUi/package.json hallOfGameUi/pnpm-lock.yaml ./
RUN pnpm install --frozen-lockfile

COPY hallOfGameUi/ ./
ENV VITE_API_BASE_URL=/api
RUN pnpm build

# Stage 2: .NET 11 Backend bauen & publizieren
FROM --platform=$BUILDPLATFORM mcr.microsoft.com/dotnet/sdk:11.0 AS api-build
ARG TARGETARCH
WORKDIR /src/hallOfGameApi

COPY hallOfGameApi/hallOfGameApi.csproj ./
RUN dotnet restore hallOfGameApi.csproj -a "$TARGETARCH"

COPY hallOfGameApi/ ./
RUN dotnet publish hallOfGameApi.csproj \
    -c Release \
    -a "$TARGETARCH" \
    --no-restore \
    -o /app/publish \
    /p:UseAppHost=false

# Stage 3: Non-Root Runtime-Image (K3s- & OpenShift-kompatibel)
FROM mcr.microsoft.com/dotnet/aspnet:11.0 AS final
WORKDIR /app

ENV ASPNETCORE_HTTP_PORTS=8080 \
    ASPNETCORE_ENVIRONMENT=Production

COPY --from=api-build /app/publish ./
COPY --from=ui-build /src/hallOfGameUi/dist ./wwwroot

# Gruppenlesbare Rechte für OpenShift Arbitrary-UID-Support (Gruppe 0)
RUN chgrp -R 0 /app && chmod -R g+rX /app

EXPOSE 8080
USER $APP_UID

ENTRYPOINT ["dotnet", "hallOfGameApi.dll"]
