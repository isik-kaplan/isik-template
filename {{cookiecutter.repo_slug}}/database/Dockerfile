# Don't override shared_preload_libraries: naming pg_search alone drops pg_cron, which ParadeDB's first boot needs.
FROM paradedb/paradedb:0.24.3-pg18

# pgBackRest, from the PostgreSQL apt repository the image already has. Its repo directory belongs to postgres, so
# the `backups` volume mounted over it does too.
RUN apt-get update \
    && apt-get install -y --no-install-recommends pgbackrest \
    && rm -rf /var/lib/apt/lists/* \
    && install -d -o postgres -g postgres -m 0750 /var/lib/pgbackrest
COPY --chmod=0755 backup.py /usr/local/bin/backup
RUN printf '#!/bin/sh\nexec /usr/local/bin/backup pgbackrest "$@"\n' > /usr/local/bin/pgbackrest-env \
    && chmod 0755 /usr/local/bin/pgbackrest-env
