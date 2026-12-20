# Deploying Pocket Master to Google Cloud Run + Cloud SQL (PostgreSQL)

This guide uses **Windows PowerShell** and `gcloud` CLI to deploy Pocket Master safely with Secret Manager, Cloud SQL (Unix socket), a separate Cloud Run Migration Job (`prisma migrate deploy`), and cost-safe autoscaling defaults.

> **Never run `prisma migrate deploy` on container startup** and **never bake secrets into Docker images or `.env` files**.

---

## 1. Set Variables & Enable Required APIs

```powershell
$PROJECT_ID = "your-gcp-project-id"
$REGION = "asia-south1"            # Mumbai (or us-central1)
$SERVICE = "pocket-master"
$REPO = "pocket-master-repo"
$SQL_INSTANCE = "pocket-master-pg"
$DB_NAME = "pocket_master"
$DB_USER = "pocket_app"

gcloud config set project $PROJECT_ID

gcloud services enable `
  run.googleapis.com `
  sqladmin.googleapis.com `
  secretmanager.googleapis.com `
  artifactregistry.googleapis.com `
  cloudbuild.googleapis.com
```

---

## 2. Create Artifact Registry & Smallest Cloud SQL PostgreSQL Instance (Cost-Safe)

Uses the smallest shared-core PostgreSQL tier (`db-f1-micro`, zonal availability, 10 GB SSD) to keep pilot/judge costs minimal:

```powershell
gcloud artifacts repositories create $REPO `
  --repository-format=docker `
  --location=$REGION `
  --description="Pocket Master container images"

gcloud sql instances create $SQL_INSTANCE `
  --database-version=POSTGRES_16 `
  --tier=db-f1-micro `
  --region=$REGION `
  --availability-type=zonal `
  --storage-type=SSD `
  --storage-size=10GB `
  --backup-start-time=02:00

gcloud sql databases create $DB_NAME --instance=$SQL_INSTANCE

# Generate a strong DB password and create the application DB user (URL-safe base64 avoids URI escaping issues)
$DB_PASS = node -e "console.log(require('crypto').randomBytes(24).toString('base64url'))"
gcloud sql users create $DB_USER --instance=$SQL_INSTANCE --password=$DB_PASS

$CONNECTION_NAME = gcloud sql instances describe $SQL_INSTANCE --format="value(connectionName)"
```

---

## 3. Store Runtime Secrets in Secret Manager

All sensitive values (`AUTH_SECRET`, `GEMINI_API_KEY`, `DATABASE_URL`, `TEACHER_INVITE_CODE`) are read strictly from environment variables mounted from **Google Secret Manager**:

```powershell
# 1. AUTH_SECRET (>= 32 chars required in production)
$AUTH_SECRET = node -e "console.log(require('crypto').randomBytes(32).toString('base64url'))"
$AUTH_SECRET | gcloud secrets create pocket-master-auth-secret --data-file=-

# 2. DATABASE_URL using Cloud SQL Auth Proxy Unix socket format:
#    postgresql://USER:PASS@localhost/DB?host=/cloudsql/PROJECT:REGION:INSTANCE
$DATABASE_URL = "postgresql://${DB_USER}:${DB_PASS}@localhost/${DB_NAME}?host=/cloudsql/${CONNECTION_NAME}"
$DATABASE_URL | gcloud secrets create pocket-master-database-url --data-file=-

# 3. GEMINI_API_KEY (enter your Google AI Studio key interactively so it stays out of shell history)
$GEMINI_KEY = Read-Host -Prompt "Paste GEMINI_API_KEY" -AsSecureString
$GEMINI_PLAIN = [Runtime.InteropServices.Marshal]::PtrToStringAuto([Runtime.InteropServices.Marshal]::SecureStringToBSTR($GEMINI_KEY))
$GEMINI_PLAIN | gcloud secrets create pocket-master-gemini-key --data-file=-
Clear-Variable GEMINI_KEY, GEMINI_PLAIN

# 4. TEACHER_INVITE_CODE (strong school admin invite code; leave unset to disable teacher self-registration)
$TEACHER_CODE = node -e "console.log('PM-TCH-' + require('crypto').randomBytes(8).toString('hex').toUpperCase())"
Write-Host "Save this TEACHER_INVITE_CODE securely for teacher onboarding: $TEACHER_CODE"
$TEACHER_CODE | gcloud secrets create pocket-master-teacher-invite --data-file=-
Clear-Variable AUTH_SECRET, DB_PASS, DATABASE_URL, TEACHER_CODE
```

Grant the Cloud Run runtime service account access to Secret Manager and Cloud SQL:

```powershell
$PROJECT_NUMBER = gcloud projects describe $PROJECT_ID --format="value(projectNumber)"
$SA_EMAIL = "${PROJECT_NUMBER}-compute@developer.gserviceaccount.com"

gcloud projects add-iam-policy-binding $PROJECT_ID `
  --member="serviceAccount:${SA_EMAIL}" `
  --role="roles/cloudsql.client"

foreach ($secret in @("pocket-master-auth-secret", "pocket-master-database-url", "pocket-master-gemini-key", "pocket-master-teacher-invite")) {
  gcloud secrets add-iam-policy-binding $secret `
    --member="serviceAccount:${SA_EMAIL}" `
    --role="roles/secretmanager.secretAccessor"
}
```

---

## 4. Build & Push the Standalone Container Image

```powershell
$IMAGE = "${REGION}-docker.pkg.dev/${PROJECT_ID}/${REPO}/${SERVICE}:v1"
gcloud builds submit --tag $IMAGE .
```

---

## 5. Run Database Migrations as a Separate Cloud Run Job (Never on Startup)

```powershell
gcloud run jobs create "${SERVICE}-migrate" `
  --image=$IMAGE `
  --region=$REGION `
  --set-cloudsql-instances=$CONNECTION_NAME `
  --set-secrets="DATABASE_URL=pocket-master-database-url:latest" `
  --command="npx" `
  --args="prisma,migrate,deploy" `
  --max-retries=1

gcloud run jobs execute "${SERVICE}-migrate" --region=$REGION --wait
```

*(On subsequent releases, run `gcloud run jobs update "${SERVICE}-migrate" --image=$NEW_IMAGE --region=$REGION` and execute it BEFORE updating the Cloud Run web service.)*

---

## 6. Deploy the Cloud Run Web Service (Cost-Safe Defaults)

- `--min-instances=0`: scales to zero when idle (zero compute cost between classes/demos).
- `--max-instances=3`: prevents runaway scaling costs during traffic spikes.
- `TRUSTED_IP_HEADER=x-forwarded-for`: Cloud Run's Google Front End overwrites/appends the trusted client IP on `x-forwarded-for`.

```powershell
gcloud run deploy $SERVICE `
  --image=$IMAGE `
  --region=$REGION `
  --platform=managed `
  --allow-unauthenticated `
  --port=8080 `
  --cpu=1 `
  --memory=512Mi `
  --min-instances=0 `
  --max-instances=3 `
  --add-cloudsql-instances=$CONNECTION_NAME `
  --set-env-vars="NODE_ENV=production,AUTH_TRUST_HOST=true,TRUSTED_IP_HEADER=x-forwarded-for,AI_DAILY_LIMIT_PER_USER=300,GEMINI_MAX_CONCURRENCY=6" `
  --set-secrets="AUTH_SECRET=pocket-master-auth-secret:latest,DATABASE_URL=pocket-master-database-url:latest,GEMINI_API_KEY=pocket-master-gemini-key:latest,TEACHER_INVITE_CODE=pocket-master-teacher-invite:latest"
```

---

## 7. Verify Live Deployment

```powershell
$SERVICE_URL = gcloud run services describe $SERVICE --region=$REGION --format="value(status.url)"
Invoke-RestMethod -Uri "${SERVICE_URL}/api/health"
```

Expected response (`HTTP 200`):
```json
{ "status": "ok", "database": "ok", "aiMode": "gemini_live" }
```

*(If enabling Google OAuth in production, also add `GOOGLE_CLIENT_ID` and `GOOGLE_CLIENT_SECRET` via Secret Manager and register `${SERVICE_URL}/api/auth/callback/google` in Google Cloud OAuth Consent Screen.)*
