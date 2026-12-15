FROM mongo:7
RUN apt-get update && apt-get install -y --no-install-recommends rclone openssl curl ca-certificates \
  && rm -rf /var/lib/apt/lists/*
COPY backup.sh restore-test.sh entrypoint.sh /usr/local/bin/
RUN chmod +x /usr/local/bin/*.sh
VOLUME /backups
ENTRYPOINT ["/usr/local/bin/entrypoint.sh"]
