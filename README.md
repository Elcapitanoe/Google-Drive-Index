# Google Drive Index

A fast, responsive, client-side directory indexer and download gateway for Google Drive, built with React 19, TypeScript 6, and Vite 6.

## Overview

Google Drive Index connects directly from the browser to the Google Drive v3 REST API. It indexes files and folders from a shared Google Drive directory into a clean web interface where visitors can browse, filter, inspect metadata, and download files directly.

Because everything runs in the browser, there is no backend server, database, or runtime to maintain. You can deploy the built static files (`dist/`) to any static hosting provider, CDN, or web server.

## Features

- **Direct Downloads & Link Sharing**: One-click file downloads and clipboard link copying with instant feedback.
- **Zero-Latency Navigation**: In-memory LRU folder cache (up to 50 folders, 60-second TTL) with automatic `AbortController` cancellation for in-flight requests.
- **Instant Filtering & Sorting**: Real-time search (`/` to focus, `Esc` to clear) and sortable columns by name, size, or modified date.
- **Table & Grid Views**: Switch between a compact table view and a responsive card grid view.
- **Dark & Light Themes**: Automatic system theme detection with manual toggle and `localStorage` persistence.
- **Responsive Across All Screens**: Adapts cleanly across mobile phones (320px+), tablets, laptops, and desktop monitors, with touch-friendly controls.
- **Built-in Demo Mode**: Works immediately without an API key using sample files so you can preview the UI before configuring credentials.

## Prerequisites

- **Node.js** `18.0.0` or higher (Node 20 LTS or 22 LTS recommended)
- **npm** `9.0.0` or higher (or `pnpm` / `yarn` / `bun`)
- A **Google Cloud** account with the **Google Drive API** enabled

## Step 1: Google Cloud & Drive Setup

Before deploying, create a restricted API key and make sure your target Drive folder is publicly viewable.

### 1. Create an API Key

1. Open the [Google Cloud Console](https://console.cloud.google.com/).
2. Create a new project or select an existing one.
3. Go to **APIs & Services** > **Library**.
4. Search for **Google Drive API** and click **Enable**.
5. Go to **APIs & Services** > **Credentials**.
6. Click **Create Credentials** > **API key** and copy the generated key.

### 2. Restrict Your API Key (Recommended)

Because this app runs in the browser, your API key is visible in client requests. Restricting it prevents unauthorized use:

1. Click your newly created API key in **APIs & Services** > **Credentials**.
2. Under **Application restrictions**, select **Websites** (HTTP referrers) and add your domains:
   - `http://localhost:3000/*` (for local testing)
   - `https://your-domain.com/*` (for production)
3. Under **API restrictions**, select **Restrict key** and choose **Google Drive API**.
4. Click **Save**.

### 3. Share Your Target Folder

1. Open [Google Drive](https://drive.google.com/) and right-click the folder you want to index.
2. Click **Share** > **Share**.
3. Under **General access**, change **Restricted** to **Anyone with the link** with the role set to **Viewer**.
4. Copy the folder ID from the folder URL:
   - Example URL: `https://drive.google.com/drive/folders/1AbC2dEfG3hIjKlMnOpQrStUvWxYz`
   - Folder ID: `1AbC2dEfG3hIjKlMnOpQrStUvWxYz`

## Step 2: Local Setup & Configuration

Clone the repository and install dependencies:

```bash
git clone https://github.com/Elcapitanoe/Google-Drive-Index.git
cd Google-Drive-Index
npm install
```

You can configure credentials in two ways:

### Option A: Build-Time Environment Variables (Recommended for Public Deployments)

Copy the example environment file and fill in your values:

```bash
cp .env.example .env
```

Edit `.env`:

```env
VITE_GDRIVE_API_KEY=AIzaSyYourApiKeyHere
VITE_GDRIVE_ROOT_ID=1AbC2dEfG3hIjKlMnOpQrStUvWxYz
```

- `VITE_GDRIVE_API_KEY`: Your Google Cloud API key.
- `VITE_GDRIVE_ROOT_ID`: The shared folder ID (defaults to `root` if omitted).

### Option B: Runtime Settings Modal

If you deploy without `.env` variables, visitors (or you) can click **Settings** in the top-right header to enter an API key and folder ID (or full Google Drive folder URL). Values entered in the modal are saved locally in the browser via `localStorage`.

### Local Commands

| Command           | Description                                      |
| ----------------- | ------------------------------------------------ |
| `npm run dev`     | Start the local dev server at `localhost:3000`   |
| `npm run build`   | Type-check with TypeScript and build into `dist/`|
| `npm run preview` | Preview the production `dist/` bundle locally    |
| `npm run lint`    | Run ESLint across the codebase                   |

## Step 3: Deployment Guides

Running `npm run build` compiles the entire app into static files inside the `dist/` directory. Pick any deployment method below.

### Cloudflare Pages

#### Via Dashboard (Git Integration)

1. Push your repository to GitHub or GitLab.
2. Log in to the [Cloudflare Dashboard](https://dash.cloudflare.com/) and go to **Workers & Pages** > **Create** > **Pages** > **Connect to Git**.
3. Select your repository and configure:
   - **Framework preset**: `Vite`
   - **Build command**: `npm run build`
   - **Build output directory**: `dist`
4. Expand **Environment variables** and add:
   - `VITE_GDRIVE_API_KEY` = your API key
   - `VITE_GDRIVE_ROOT_ID` = your folder ID
5. Click **Save and Deploy**.

#### Via Wrangler CLI

```bash
npm run build
npx wrangler pages deploy dist --project-name=google-drive-index
```

### Vercel

#### Via Dashboard (Git Integration)

1. Import your repository in the [Vercel Dashboard](https://vercel.com/new).
2. Confirm the build settings:
   - **Framework Preset**: `Vite`
   - **Build Command**: `npm run build`
   - **Output Directory**: `dist`
3. Under **Environment Variables**, add `VITE_GDRIVE_API_KEY` and `VITE_GDRIVE_ROOT_ID`.
4. Click **Deploy**.

#### Via Vercel CLI

```bash
npm run build
npx vercel --prod
```

### Netlify

#### Via Dashboard

1. Log in to [Netlify](https://app.netlify.com/) and click **Add new site** > **Import an existing project**.
2. Connect your Git repository and set:
   - **Build command**: `npm run build`
   - **Publish directory**: `dist`
3. Go to **Site configuration** > **Environment variables** and add `VITE_GDRIVE_API_KEY` and `VITE_GDRIVE_ROOT_ID`.
4. Trigger a deploy.

#### Via Netlify CLI

```bash
npm run build
npx netlify deploy --prod --dir=dist
```

### GitHub Pages

If deploying to `https://<username>.github.io/<repo-name>/`, set `base: '/<repo-name>/'` in `vite.config.ts` (skip this if using a custom domain or `<username>.github.io` root repo).

1. In your GitHub repository, go to **Settings** > **Secrets and variables** > **Actions** and add `VITE_GDRIVE_API_KEY` and `VITE_GDRIVE_ROOT_ID` as repository variables or secrets.
2. Add `.github/workflows/deploy.yml`:

```yaml
name: Deploy to GitHub Pages

on:
  push:
    branches: [main]

permissions:
  contents: read
  pages: write
  id-token: write

jobs:
  build-and-deploy:
    environment:
      name: github-pages
      url: ${{ steps.deployment.outputs.page_url }}
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
      - uses: actions/setup-node@v4
        with:
          node-version: 22
          cache: npm
      - run: npm ci
      - run: npm run build
        env:
          VITE_GDRIVE_API_KEY: ${{ secrets.VITE_GDRIVE_API_KEY }}
          VITE_GDRIVE_ROOT_ID: ${{ secrets.VITE_GDRIVE_ROOT_ID }}
      - uses: actions/upload-pages-artifact@v3
        with:
          path: dist
      - id: deployment
        uses: actions/deploy-pages@v4
```

3. Under **Settings** > **Pages**, set **Source** to **GitHub Actions**.

### Docker & Nginx

Create a `Dockerfile` in the project root:

```dockerfile
FROM node:22-alpine AS builder
WORKDIR /app
COPY package*.json ./
RUN npm ci
COPY . .
ARG VITE_GDRIVE_API_KEY
ARG VITE_GDRIVE_ROOT_ID=root
ENV VITE_GDRIVE_API_KEY=$VITE_GDRIVE_API_KEY
ENV VITE_GDRIVE_ROOT_ID=$VITE_GDRIVE_ROOT_ID
RUN npm run build

FROM nginx:alpine
COPY --from=builder /app/dist /usr/share/nginx/html
EXPOSE 80
CMD ["nginx", "-g", "daemon off;"]
```

Build and run the container:

```bash
docker build \
  --build-arg VITE_GDRIVE_API_KEY=AIzaSyYourApiKeyHere \
  --build-arg VITE_GDRIVE_ROOT_ID=1AbC2dEfG3hIjKlMnOpQrStUvWxYz \
  -t google-drive-index .

docker run -d -p 8080:80 --name gdrive-index google-drive-index
```

The gateway will be live at `http://localhost:8080`.

### Static VPS (Nginx / Caddy)

1. Build locally with your `.env` configured:
   ```bash
   npm run build
   ```
2. Copy the `dist/` folder to your server (for example, `/var/www/gdrive-index`):
   ```bash
   rsync -avz dist/ user@your-server:/var/www/gdrive-index/
   ```
3. Point your Nginx or Caddy virtual host root to `/var/www/gdrive-index` with `try_files $uri $uri/ /index.html;` (Nginx) or `file_server` (Caddy).

## Keyboard Shortcuts

| Key     | Action                            |
| ------- | --------------------------------- |
| `/`     | Focus the file filter input       |
| `Esc`   | Clear active filter / Close modal |
| `Enter` | Open selected folder or file      |

## Codebase Structure

```text
├── .env.example             # Environment variable template
├── eslint.config.ts         # ESLint flat configuration
├── index.html               # HTML shell with preconnects and metadata
├── package.json             # Dependencies and build scripts
├── tsconfig.json            # Strict TypeScript 6 compiler configuration
├── vite.config.ts           # Vite 6 build configuration with chunk splitting
└── src/
    ├── App.tsx              # Main explorer layout, state, sorting, and filtering
    ├── FileDetailsModal.tsx # Lazy-loaded file metadata and download dialog
    ├── FileIcon.tsx         # Memoized file category icon mapper
    ├── SettingsModal.tsx    # Lazy-loaded API key and folder configuration modal
    ├── api.ts               # Google Drive v3 REST client with LRU cache and abort support
    ├── index.css            # Responsive dark/light design system
    ├── main.tsx             # React 19 entry point
    ├── types.ts             # Shared TypeScript interfaces
    ├── useModal.ts          # Shared modal scroll-lock and Escape-key hook
    ├── utils.ts             # Formatting, clipboard, and file-category helpers
    └── vite-env.d.ts        # Typed Vite environment variables
```
