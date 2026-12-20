#!/usr/bin/env bash
# Writes .env for local development or a real deployment. Generation already ran it once; rerun it
# to switch a checkout to a deployment.
set -euo pipefail
cd "$(dirname "$0")/.."

ENV_FILE=".env"
EXAMPLE_FILE=".env.example"
PREFIX="{{ cookiecutter.config_prefix }}"

if [ -f "$ENV_FILE" ]; then
  if [ -t 0 ]; then
    read -r -p "$ENV_FILE already exists - overwrite it? [y/N] " overwrite
    case "$overwrite" in
      y|Y) ;;
      *) echo "Leaving $ENV_FILE as-is."; exit 0 ;;
    esac
  else
    # Never overwrite silently.
    exit 0
  fi
fi

cp "$EXAMPLE_FILE" "$ENV_FILE"

if [ ! -t 0 ]; then
  # No terminal to prompt on; .env.example's values already work for local development.
  exit 0
fi

echo
echo "Set up {{ cookiecutter.project_name }} for:"
echo "  1) local development - .env.example's values already work, nothing else to decide"
echo "  2) a real deployment - generates strong secrets and asks for real configuration"
read -r -p "Choice [1]: " mode
mode="${mode:-1}"

if [ "$mode" != "2" ]; then
  echo "Wrote $ENV_FILE for local development."
  exit 0
fi

if ! command -v openssl >/dev/null 2>&1; then
  echo "openssl not found - can't generate strong secrets. Install it and rerun this script." >&2
  exit 1
fi

# Sets KEY in .env, commented out or not, appending it if absent. Python, not sed: a value may hold & or /.
set_var() {
  python3 - "$1" "$2" <<'PY'
import re
import sys

key, value = sys.argv[1], sys.argv[2]
text = open(".env").read()
pattern = re.compile(rf"^#?{re.escape(key)}=.*$", re.MULTILINE)
replacement = f"{key}={value}"
if pattern.search(text):
    # A function, not the string itself: re.sub reads backslashes in a replacement string as escapes.
    text = pattern.sub(lambda _: replacement, text, count=1)
else:
    text = text.rstrip("\n") + f"\n{replacement}\n"
open(".env", "w").write(text)
PY
}

random_hex() {
  openssl rand -hex "${1:-32}"
}

ask() {
  local prompt="$1" default="$2" reply
  read -r -p "$prompt [$default]: " reply
  echo "${reply:-$default}"
}

ask_secret() {
  local prompt="$1" reply
  read -r -s -p "$prompt (leave blank to skip): " reply
  echo >&2
  echo "$reply"
}

echo
echo "Generating secrets..."
set_var "${PREFIX}__DEBUG" "false"
set_var "${PREFIX}__SECRET_KEY" "$(random_hex 32)"
# A Fernet key: 32 random bytes, url-safe base64.
set_var "${PREFIX}__CREDENTIAL_KEY" "$(openssl rand -base64 32 | tr '+/' '-_')"
set_var "${PREFIX}__DB__PASSWORD" "$(random_hex 24)"
set_var "${PREFIX}__BROKER__PASSWORD" "$(random_hex 24)"
set_var "${PREFIX}__CACHE__PASSWORD" "$(random_hex 24)"
set_var "${PREFIX}__FRONTEND_KEY" "$(random_hex 32)"

superuser_password="$(random_hex 16)"
set_var "${PREFIX}__SETUP__SUPERUSER__PASSWORD" "$superuser_password"

domain="$(ask "Domain this deploys to" "{{ cookiecutter.domain }}")"
set_var "${PREFIX}__DOMAIN" "$domain"

echo
echo "TLS: self (nginx terminates it, off a Let's Encrypt certificate) or external (a load balancer you put"
echo "in front does, and sends nginx plain http)."
tls="$(ask "Who terminates TLS" "{{ cookiecutter.tls_termination }}")"
case "$tls" in
  self)
    set_var "COMPOSE_FILE" "docker-compose.yml:docker-compose.self-tls.yml"
    set_var "${PREFIX}__HTTP_BIND" "0.0.0.0"
    acme_email="$(ask "Contact email for Let's Encrypt (expiry/revocation notices)" "{{ cookiecutter.author_email }}")"
    set_var "${PREFIX}__TLS__ACME_EMAIL" "$acme_email"
    set_var "${PREFIX}__TRUSTED_PROXY_COUNT" "1"
    ;;
  external)
    set_var "COMPOSE_FILE" "docker-compose.yml"
    set_var "${PREFIX}__HTTP_BIND" "$(ask "Address nginx listens on, for the load balancer" "127.0.0.1")"
    echo "Every proxy in that chain has to append to X-Forwarded-For, not replace it."
    front_proxies="$(ask "How many proxies sit in front of nginx" "1")"
    if ! [[ "$front_proxies" =~ ^[0-9]+$ ]]; then
      echo "Expected a whole number, got '$front_proxies'." >&2
      exit 1
    fi
    # nginx appends too, so it counts as one more.
    set_var "${PREFIX}__TRUSTED_PROXY_COUNT" "$((front_proxies + 1))"
    ;;
  *)
    echo "TLS is self or external, not $tls." >&2
    exit 1
    ;;
esac
superuser_email="$(ask "Superuser email" "admin@${domain}")"
set_var "${PREFIX}__SETUP__SUPERUSER__EMAIL" "$superuser_email"


superuser_username="$(ask "Superuser username (ignored if signups ask for no handle)" "admin")"
set_var "${PREFIX}__SETUP__SUPERUSER__USERNAME" "$superuser_username"
{%- if cookiecutter.phone == "required" %}

superuser_phone="$(ask "Superuser phone number, with its + and country code" "+15555550100")"
set_var "${PREFIX}__SETUP__SUPERUSER__PHONE" "$superuser_phone"
{%- endif %}

{%- if cookiecutter.email == "smtp" %}

echo
echo "DEBUG=false switches email from console to real SMTP - needed for password reset and"
echo "verification links to actually go anywhere."
smtp_host="$(ask "SMTP host" "")"
if [ -n "$smtp_host" ]; then
  set_var "${PREFIX}__EMAIL__SMTP__HOST" "$smtp_host"
  set_var "${PREFIX}__EMAIL__SMTP__PORT" "$(ask "SMTP port" "587")"
  set_var "${PREFIX}__EMAIL__SMTP__USER" "$(ask "SMTP username" "")"
  set_var "${PREFIX}__EMAIL__SMTP__PASSWORD" "$(ask_secret "SMTP password")"
  set_var "${PREFIX}__EMAIL__DEFAULT_FROM" "$(ask "Default from address" "noreply@${domain}")"
else
  echo "Skipped - fill in ${PREFIX}__EMAIL__SMTP__* in $ENV_FILE yourself before going live, or no email will send."
fi
{%- endif %}
{%- if cookiecutter.phone != "excluded" and cookiecutter.sms == "twilio" %}

echo
echo "DEBUG=false switches SMS from the log to Twilio, which texts the codes that verify phone numbers."
twilio_sid="$(ask "Twilio account SID" "")"
if [ -n "$twilio_sid" ]; then
  set_var "${PREFIX}__SMS__TWILIO__ACCOUNT_SID" "$twilio_sid"
  set_var "${PREFIX}__SMS__TWILIO__AUTH_TOKEN" "$(ask_secret "Twilio auth token")"
  set_var "${PREFIX}__SMS__TWILIO__FROM" "$(ask "Twilio number to send from, with its + and country code" "")"
else
  echo "Skipped - fill in ${PREFIX}__SMS__TWILIO__* in $ENV_FILE yourself before going live, or startup fails."
fi
{%- endif %}


# Takes one bundled service out of COMPOSE_PROFILES, keeping the rest.
drop_profile() {
  profiles="$(sed -n 's/^COMPOSE_PROFILES=//p' .env | tr ',' '\n' | { grep -vx "$1" || true; } | paste -sd, -)"
  set_var "COMPOSE_PROFILES" "$profiles"
}

# Puts one bundled service in COMPOSE_PROFILES, keeping the rest.
add_profile() {
  drop_profile "$1"
  profiles="$(sed -n 's/^COMPOSE_PROFILES=//p' .env)"
  set_var "COMPOSE_PROFILES" "${profiles:+$profiles,}$1"
}

echo
echo "Uploads: disk (a volume on this host), garage (the bundled object storage) or s3 (a provider's:"
echo "AWS S3, Cloudflare R2, Backblaze B2, ...)."
storage="$(ask "Where uploads go" "{{ cookiecutter.storage }}")"
case "$storage" in
  disk)
    set_var "${PREFIX}__STORAGE__BACKEND" "disk"
    drop_profile local-storage
    echo "Uploads stay on this host's media volume - back that volume up."
    ;;
  garage)
    set_var "${PREFIX}__STORAGE__BACKEND" "s3"
    add_profile local-storage
    # The bundled Garage takes the key it is given: GK and 24 hex digits, with a 64-hex-digit secret.
    set_var "${PREFIX}__STORAGE__ACCESS_KEY_ID" "GK$(random_hex 12)"
    set_var "${PREFIX}__STORAGE__SECRET_ACCESS_KEY" "$(random_hex 32)"
    set_var "${PREFIX}__STORAGE__RPC_SECRET" "$(random_hex 32)"
    # Only the test suite makes buckets; a deployment's key reads and writes its own.
    set_var "${PREFIX}__STORAGE__KEY_CAN_CREATE_BUCKETS" "false"
    echo "Uploads go to the bundled Garage, on this host's storage_data volume - back that volume up."
    ;;
  s3)
    set_var "${PREFIX}__STORAGE__BACKEND" "s3"
    # Off the local-storage profile, so the bundled Garage never starts here.
    drop_profile local-storage
    set_var "${PREFIX}__STORAGE__ENDPOINT_URL" "$(ask "S3 endpoint URL (blank for AWS's, by region)" "")"
    set_var "${PREFIX}__STORAGE__BUCKET_NAME" "$(ask "Bucket name" "{{ cookiecutter.repo_slug }}")"
    set_var "${PREFIX}__STORAGE__REGION_NAME" "$(ask "Region" "us-east-1")"
    set_var "${PREFIX}__STORAGE__ADDRESSING_STYLE" "$(ask "Addressing style, path or virtual (AWS: virtual)" "path")"
    set_var "${PREFIX}__STORAGE__ACCESS_KEY_ID" "$(ask "Access key ID" "")"
    set_var "${PREFIX}__STORAGE__SECRET_ACCESS_KEY" "$(ask_secret "Secret access key")"
    echo "Create that bucket yourself: the app never creates one, so its keys need no s3:CreateBucket."
    ;;
  *)
    echo "Uploads go to disk, garage or s3, not $storage." >&2
    exit 1
    ;;
esac


echo
echo "Backups: always to this host's backups volume. A remote keeps a second, encrypted copy off this host:"
echo "s3 (AWS, Cloudflare R2, Hetzner, ...), sftp, gcs or azure - or none."
backup_remote="$(ask "Backup remote" "none")"
case "$backup_remote" in
  none) echo "Backups stay on this host only: losing the host loses them." ;;
  s3)
    set_var "${PREFIX}__BACKUP__REMOTE__TYPE" "s3"
    set_var "${PREFIX}__BACKUP__REMOTE__S3_ENDPOINT" "$(ask "S3 endpoint host (e.g. s3.us-east-1.amazonaws.com)" "")"
    set_var "${PREFIX}__BACKUP__REMOTE__S3_BUCKET" "$(ask "Bucket (create it yourself)" "{{ cookiecutter.repo_slug }}-backups")"
    set_var "${PREFIX}__BACKUP__REMOTE__S3_REGION" "$(ask "Region" "us-east-1")"
    set_var "${PREFIX}__BACKUP__REMOTE__S3_URI_STYLE" "$(ask "Addressing style, path or host (AWS: host)" "path")"
    set_var "${PREFIX}__BACKUP__REMOTE__S3_KEY" "$(ask "Access key ID" "")"
    set_var "${PREFIX}__BACKUP__REMOTE__S3_KEY_SECRET" "$(ask_secret "Secret access key")"
    ;;
  sftp|gcs|azure)
    set_var "${PREFIX}__BACKUP__REMOTE__TYPE" "$backup_remote"
    echo "Fill in ${PREFIX}__BACKUP__REMOTE__$(echo "$backup_remote" | tr '[:lower:]' '[:upper:]')_* in $ENV_FILE yourself: .env.example lists them."
    ;;
  *)
    echo "The backup remote is none, s3, sftp, gcs or azure, not $backup_remote." >&2
    exit 1
    ;;
esac
if [ "$backup_remote" != none ]; then
  backup_passphrase="$(openssl rand -base64 48 | tr -d '\n')"
  set_var "${PREFIX}__BACKUP__REMOTE__PASSPHRASE" "$backup_passphrase"
fi

{%- if cookiecutter.social_login != "excluded" %}
echo
{%- if cookiecutter.social_login_only %}
social_login_providers="$(ask "Social login providers, as comma-separated allauth ids (sign-in is through them only)" "")"
if [ -z "$social_login_providers" ]; then
  echo "  With ${PREFIX}__SOCIAL_LOGIN__ONLY on, the backend refuses to start until"
  echo "  ${PREFIX}__SOCIAL_LOGIN__PROVIDERS names one - set it in $ENV_FILE."
fi
{%- else %}
social_login_providers="$(ask "Social login providers, as comma-separated allauth ids (blank for none)" "")"
{%- endif %}
if [ -n "$social_login_providers" ]; then
  set_var "${PREFIX}__SOCIAL_LOGIN__PROVIDERS" "$social_login_providers"
  echo "Their credentials (leave blank to configure later - that provider's button just won't"
  echo "complete its flow until you do):"
  # The list comes in on fd 3: the prompts inside the loop need stdin, or they would read the list.
  while IFS= read -r provider <&3; do
    [ -z "$provider" ] && continue
    # An OpenID Connect issuer's variables are named for the issuer: openid_connect:corp is CORP.
    key="$(echo "${provider#openid_connect:}" | tr '[:lower:]-' '[:upper:]_')"
    client_id="$(ask "  $provider client ID" "")"
    if [ -n "$client_id" ]; then
      set_var "${PREFIX}__OAUTH__${key}__CLIENT_ID" "$client_id"
      set_var "${PREFIX}__OAUTH__${key}__CLIENT_SECRET" "$(ask_secret "  $provider client secret")"
    fi
  done 3<<< "$(echo "$social_login_providers" | tr ',' '\n' | tr -d ' ')"
  if echo ",$social_login_providers," | tr -d ' ' | grep -q ",openid_connect:"; then
    echo "  Each openid_connect:<issuer> also needs ${PREFIX}__OAUTH__<ISSUER>__SERVER_URL - set it in $ENV_FILE directly."
  fi
fi
{%- endif %}

{%- if cookiecutter.oauth_provider != "excluded" %}

echo
oauth_provider_mode="$(ask "Let other apps sign their users in with this project? off, approval (a superuser approves each app) or auto" "{{ cookiecutter.oauth_provider }}")"
set_var "${PREFIX}__OAUTH_PROVIDER__MODE" "$oauth_provider_mode"
if [ "$oauth_provider_mode" != "off" ]; then
  # A .env value is one line, so line breaks are written \n, which the backend reads back. Replaces any development key.
  set_var "${PREFIX}__OAUTH_PROVIDER__SIGNING_KEY" \
    "$(openssl genpkey -algorithm RSA -pkeyopt rsa_keygen_bits:2048 2>/dev/null | awk '{printf "%s\\n", $0}')"
fi
{%- endif %}

echo
sentry_dsn="$(ask "Backend Sentry DSN" "")"
[ -n "$sentry_dsn" ] && set_var "${PREFIX}__SENTRY__DSN" "$sentry_dsn"

frontend_sentry_dsn="$(ask "Frontend (browser) Sentry DSN" "")"
[ -n "$frontend_sentry_dsn" ] && set_var "NEXT_PUBLIC_SENTRY_DSN" "$frontend_sentry_dsn"

echo
echo "Wrote $ENV_FILE for a real deployment."
echo "Superuser: $superuser_email / $superuser_password - save this, it's only shown once."
if [ "$backup_remote" != none ]; then
  echo "Backup passphrase: $backup_passphrase - save it off this host: the remote backups can't be read without it."
fi
echo
if [ "$tls" = self ]; then
  echo "Point $domain, api.$domain, admin.$domain, and auth.$domain's DNS at this host's public IP"
  echo "before running 'docker compose up -d' - certbot needs them resolving for its HTTP-01"
  echo "challenge to succeed on first boot. nginx serves a throwaway certificate until it does."
else
  echo "nginx ({{ cookiecutter.project_slug }}-server/) serves plain HTTP here - put a TLS-terminating"
  echo "load balancer or reverse proxy in front of it before going live."
fi
