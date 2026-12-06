import type { DriveItem } from './types';
import { getFileCategory } from './utils';

export interface DriveConfig {
  apiKey: string;
  rootFolderId: string;
}

interface GoogleDriveApiFile {
  id: string;
  name: string;
  mimeType: string;
  size?: string;
  modifiedTime?: string;
  webContentLink?: string;
  webViewLink?: string;
}

interface GoogleDriveApiResponse {
  files?: GoogleDriveApiFile[];
  nextPageToken?: string;
  error?: {
    code: number;
    message: string;
  };
}

const STORAGE_KEY = 'gdrive_index_config';
const CACHE_TTL_MS = 60 * 1000; // 1 minute in-memory cache
const MAX_CACHE_ENTRIES = 50;
const FOLDER_MIME = 'application/vnd.google-apps.folder';

const GOOGLE_EXPORT_URLS: Record<string, (id: string) => string> = {
  'application/vnd.google-apps.document': id =>
    `https://docs.google.com/document/d/${id}/export?format=docx`,
  'application/vnd.google-apps.spreadsheet': id =>
    `https://docs.google.com/spreadsheets/d/${id}/export?format=xlsx`,
  'application/vnd.google-apps.presentation': id =>
    `https://docs.google.com/presentation/d/${id}/export?format=pptx`,
  'application/vnd.google-apps.drawing': id =>
    `https://docs.google.com/drawings/d/${id}/export/png`,
};

interface CacheEntry {
  items: DriveItem[];
  timestamp: number;
}

const folderCache = new Map<string, CacheEntry>();

function setCacheEntry(key: string, items: DriveItem[]): void {
  if (folderCache.has(key)) {
    folderCache.delete(key);
  } else if (folderCache.size >= MAX_CACHE_ENTRIES) {
    const oldestKey = folderCache.keys().next().value;
    if (oldestKey !== undefined) {
      folderCache.delete(oldestKey);
    }
  }
  folderCache.set(key, { items, timestamp: Date.now() });
}

export function clearFolderCache(folderId?: string): void {
  if (!folderId) {
    folderCache.clear();
    return;
  }

  const suffix = `:${folderId}`;
  for (const key of folderCache.keys()) {
    if (key.endsWith(suffix)) {
      folderCache.delete(key);
    }
  }
}

export function normalizeFolderId(input: string): string {
  const trimmed = input.trim();
  if (!trimmed) return 'root';

  const folderUrlMatch = trimmed.match(/\/folders\/([a-zA-Z0-9_-]+)/);
  if (folderUrlMatch?.[1]) {
    return folderUrlMatch[1];
  }

  return trimmed;
}

export function getStoredConfig(): DriveConfig {
  const envKey = import.meta.env.VITE_GDRIVE_API_KEY?.trim() || '';
  const envRoot = normalizeFolderId(
    import.meta.env.VITE_GDRIVE_ROOT_ID || 'root'
  );

  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      return {
        apiKey:
          typeof parsed.apiKey === 'string' ? parsed.apiKey.trim() : envKey,
        rootFolderId:
          typeof parsed.rootFolderId === 'string' && parsed.rootFolderId.trim()
            ? normalizeFolderId(parsed.rootFolderId)
            : envRoot,
      };
    }
  } catch {
    // Fall back to environment configuration on storage error
  }

  return {
    apiKey: envKey,
    rootFolderId: envRoot,
  };
}

export function saveStoredConfig(config: DriveConfig): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(config));
  } catch {
    // Ignore storage quota or private-mode write errors
  }
  clearFolderCache();
}

function resolveDownloadUrl(file: GoogleDriveApiFile): string | undefined {
  if (file.mimeType === FOLDER_MIME) return undefined;

  const exportUrlBuilder = GOOGLE_EXPORT_URLS[file.mimeType];
  if (exportUrlBuilder) {
    return exportUrlBuilder(file.id);
  }

  if (file.mimeType.startsWith('application/vnd.google-apps.')) {
    return undefined;
  }

  return (
    file.webContentLink ||
    `https://drive.google.com/uc?id=${encodeURIComponent(file.id)}&export=download`
  );
}

export async function fetchFolderContents(
  folderId: string,
  config: DriveConfig,
  signal?: AbortSignal,
  bypassCache = false
): Promise<DriveItem[]> {
  const cacheKey = `${config.apiKey}:${folderId}`;

  if (!bypassCache) {
    const cached = folderCache.get(cacheKey);
    if (cached && Date.now() - cached.timestamp < CACHE_TTL_MS) {
      // Refresh LRU order on cache hit
      folderCache.delete(cacheKey);
      folderCache.set(cacheKey, cached);
      return cached.items;
    }
  }

  if (!config.apiKey) {
    const demoItems = getFallbackDemoItems(folderId);
    setCacheEntry(cacheKey, demoItems);
    return demoItems;
  }

  const safeFolderId = folderId.replace(/\\/g, '\\\\').replace(/'/g, "\\'");
  const query = `'${safeFolderId}' in parents and trashed = false`;
  const fields =
    'nextPageToken, files(id, name, mimeType, size, modifiedTime, webContentLink, webViewLink)';
  const baseUrl = `https://www.googleapis.com/drive/v3/files?q=${encodeURIComponent(
    query
  )}&fields=${encodeURIComponent(fields)}&orderBy=folder,name&key=${encodeURIComponent(
    config.apiKey
  )}&pageSize=1000`;

  const rawFiles: GoogleDriveApiFile[] = [];
  let pageToken: string | undefined;

  do {
    const url = pageToken
      ? `${baseUrl}&pageToken=${encodeURIComponent(pageToken)}`
      : baseUrl;

    const res = await fetch(url, { signal });

    if (!res.ok) {
      const errorData = (await res
        .json()
        .catch(() => ({}))) as GoogleDriveApiResponse;
      const message =
        errorData.error?.message ||
        `Google Drive API error (${res.status}: ${res.statusText})`;
      throw new Error(message);
    }

    const data = (await res.json()) as GoogleDriveApiResponse;
    if (data.files?.length) {
      rawFiles.push(...data.files);
    }
    pageToken = data.nextPageToken;
  } while (pageToken && !signal?.aborted);

  const items: DriveItem[] = rawFiles.map(file => {
    const isFolder = file.mimeType === FOLDER_MIME;

    return {
      id: file.id,
      name: file.name,
      mimeType: file.mimeType,
      size: file.size ? parseInt(file.size, 10) : undefined,
      modifiedTime: file.modifiedTime || new Date().toISOString(),
      isFolder,
      downloadUrl: resolveDownloadUrl(file),
      webViewLink:
        file.webViewLink || `https://drive.google.com/file/d/${file.id}/view`,
      iconType: getFileCategory(file.mimeType, file.name),
    };
  });

  setCacheEntry(cacheKey, items);
  return items;
}

function createDemoDataUrl(title: string, contents: string): string {
  return `data:text/plain;charset=utf-8,${encodeURIComponent(`${title}\n\n${contents}`)}`;
}

function getFallbackDemoItems(folderId: string): DriveItem[] {
  if (folderId === 'demo-docs') {
    return [
      {
        id: 'doc-1',
        name: 'Technical Architecture Specification.pdf',
        mimeType: 'application/pdf',
        size: 2457600,
        modifiedTime: '2026-02-15T08:30:00Z',
        isFolder: false,
        downloadUrl: createDemoDataUrl(
          'Technical Architecture Specification',
          'Mock specification binary placeholder for Google Drive Index.'
        ),
        webViewLink: 'https://drive.google.com',
        iconType: 'pdf',
      },
      {
        id: 'doc-2',
        name: 'Production Deployment Runbook.docx',
        mimeType:
          'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
        size: 524288,
        modifiedTime: '2026-02-18T14:12:00Z',
        isFolder: false,
        downloadUrl: createDemoDataUrl(
          'Production Deployment Runbook',
          'Deployment procedures and disaster recovery guide.'
        ),
        webViewLink: 'https://drive.google.com',
        iconType: 'document',
      },
      {
        id: 'doc-3',
        name: 'Infrastructure Budget 2026.xlsx',
        mimeType:
          'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
        size: 1048576,
        modifiedTime: '2026-02-21T09:45:00Z',
        isFolder: false,
        downloadUrl: createDemoDataUrl(
          'Infrastructure Budget 2026',
          'Quarterly server and bandwidth budget allocation spreadsheet.'
        ),
        webViewLink: 'https://drive.google.com',
        iconType: 'spreadsheet',
      },
    ];
  }

  if (folderId === 'demo-media') {
    return [
      {
        id: 'img-1',
        name: 'infrastructure-topology.png',
        mimeType: 'image/png',
        size: 1843200,
        modifiedTime: '2026-02-10T11:20:00Z',
        isFolder: false,
        downloadUrl: createDemoDataUrl(
          'infrastructure-topology.png',
          'Architecture topology PNG asset.'
        ),
        webViewLink: 'https://drive.google.com',
        iconType: 'image',
      },
      {
        id: 'vid-1',
        name: 'system-demo-walkthrough.mp4',
        mimeType: 'video/mp4',
        size: 54525952,
        modifiedTime: '2026-01-28T19:40:00Z',
        isFolder: false,
        downloadUrl: createDemoDataUrl(
          'system-demo-walkthrough.mp4',
          'Video walkthrough demonstration recording.'
        ),
        webViewLink: 'https://drive.google.com',
        iconType: 'video',
      },
    ];
  }

  return [
    {
      id: 'demo-docs',
      name: 'Engineering Documents',
      mimeType: FOLDER_MIME,
      modifiedTime: '2026-02-20T10:00:00Z',
      isFolder: true,
      iconType: 'folder',
    },
    {
      id: 'demo-media',
      name: 'Media & Assets',
      mimeType: FOLDER_MIME,
      modifiedTime: '2026-02-18T12:00:00Z',
      isFolder: true,
      iconType: 'folder',
    },
    {
      id: 'demo-archive',
      name: 'dataset-snapshots-2026.tar.gz',
      mimeType: 'application/gzip',
      size: 142606336,
      modifiedTime: '2026-02-24T16:45:00Z',
      isFolder: false,
      downloadUrl: createDemoDataUrl(
        'dataset-snapshots-2026.tar.gz',
        'Gzip compressed dataset archive placeholder.'
      ),
      webViewLink: 'https://drive.google.com',
      iconType: 'archive',
    },
    {
      id: 'demo-config',
      name: 'gateway-configuration.json',
      mimeType: 'application/json',
      size: 12480,
      modifiedTime: '2026-02-26T09:15:00Z',
      isFolder: false,
      downloadUrl: createDemoDataUrl(
        'gateway-configuration.json',
        '{\n  "gateway": "gdrive-index",\n  "version": "2.1.0",\n  "cache": true\n}'
      ),
      webViewLink: 'https://drive.google.com',
      iconType: 'code',
    },
    {
      id: 'demo-report',
      name: 'Quarterly Infrastructure Audit.pdf',
      mimeType: 'application/pdf',
      size: 4194304,
      modifiedTime: '2026-02-27T18:00:00Z',
      isFolder: false,
      downloadUrl: createDemoDataUrl(
        'Quarterly Infrastructure Audit.pdf',
        'Infrastructure audit report PDF mock file.'
      ),
      webViewLink: 'https://drive.google.com',
      iconType: 'pdf',
    },
  ];
}
