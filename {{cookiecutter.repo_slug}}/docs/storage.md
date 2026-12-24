# File storage

Uploads (`FileField`/`ImageField`, anything through `default_storage`) go where
`{{ cookiecutter.config_prefix }}__STORAGE__BACKEND` says, `{{ "disk" if cookiecutter.storage == "disk" else "s3" }}` by default:

- **disk**: under `/media` on the `media` volume, mounted into the backend and the worker, and read-only into
  nginx. Back that volume up.
- **s3**: a bucket, through django-storages. Either the `storage` service, a one-node
  [Garage](https://garagehq.deuxfleurs.fr/) that runs under the `local-storage` compose profile, with its
  data on the `storage_data` volume (back it up), or a provider's (AWS S3, Cloudflare R2, Backblaze B2,
  ...) with `{{ cookiecutter.config_prefix }}__STORAGE__*` pointed at it and the profile left off. `bash scripts/setup.sh`
  asks which and sets both.

The app never creates a bucket - `s3:CreateBucket` is a provisioning permission the web process should
not hold - so `storage/entrypoint.sh` makes sure of the key and the bucket on every start. Only the test
suite makes buckets of its own, so `{{ cookiecutter.config_prefix }}__STORAGE__KEY_CAN_CREATE_BUCKETS` is on in
`.env.example` and off in a deployment. Inspect the bucket by hand on the loopback port Garage publishes:

```
aws --endpoint-url=http://localhost:3900 s3 ls s3://{{ cookiecutter.repo_slug }}/
```

The backend tests cover both backends whichever one runs, so switching the variable switches to tested
code: each pytest worker gets a directory and a bucket of its own (`<bucket>-test-<worker>`) in a real
Garage, never a mock, the way it gets a database of its own. So the tests need the `storage` service up
even where uploads go to disk.

Nothing is public: no URL reaches a stored file without a view deciding who may have it first. The
view answers with `apps.common.files.serve_file()`, and nginx sends the file itself, off the volume or fetched from the
bucket over a presigned URL that lives a minute and never reaches the client:

```python
def download(request, pk):
    report = get_object_or_404(Report, pk=pk, owner=request.user)
    return serve_file(report.file.name, as_attachment=True)
```

So a large download never ties up a uwsgi worker, and ranges work. nginx sends every stored file with
`X-Content-Type-Options: nosniff` and a sandboxing `Content-Security-Policy`, so an uploaded HTML or
SVG file cannot run as a page on the API's origin.

## Watch out for

- Never put a file's own URL in an answer or a page. Serve it through a view, as above.
- The backup service covers the database, not the files: see [backups](backups.md).
