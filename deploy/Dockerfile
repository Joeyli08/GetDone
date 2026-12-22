# The server and the built web app, nothing else. Built from the directory deploy/build.sh fills,
# which holds a static Linux server binary for each architecture and `web/`.
FROM scratch
ARG TARGETARCH
LABEL org.opencontainers.image.source=https://github.com/Joeyli08/GetDone \
      org.opencontainers.image.description="GetDone 服务端和网页端" \
      org.opencontainers.image.licenses=MIT
COPY getdone-server-${TARGETARCH} /getdone-server
COPY web /web
ENV GETDONE_DATA=/data GETDONE_WEB=/web GETDONE_LISTEN=0.0.0.0:8080
USER 65534:65534
EXPOSE 8080
ENTRYPOINT ["/getdone-server"]
CMD ["serve"]
