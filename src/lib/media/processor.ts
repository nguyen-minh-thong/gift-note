import { db } from "@/lib/db/dexie";
import { MediaAttachment } from "@/types";

export const MAX_VIDEO_SIZE_BYTES = 25 * 1024 * 1024; // 25MB limit for short videos
export const MAX_IMAGE_DIMENSION = 1920; // Crisp HD resolution while shrinking 6MB photos to ~250KB WebP

const objectUrlCache = new Map<string, string>();

export class MediaValidationError extends Error {
  code: "VIDEO_TOO_LARGE" | "UNSUPPORTED_TYPE";
  constructor(code: "VIDEO_TOO_LARGE" | "UNSUPPORTED_TYPE", message: string) {
    super(message);
    this.code = code;
  }
}

function randomShortId(): string {
  return Math.random().toString(36).slice(2, 8);
}

/**
 * Compresses & converts any browser-supported image into crisp WebP via HTML5 Canvas.
 */
async function optimizeImageToWebP(
  file: File
): Promise<{ blob: Blob; width: number; height: number }> {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      URL.revokeObjectURL(url);
      let { naturalWidth: width, naturalHeight: height } = img;
      if (width > MAX_IMAGE_DIMENSION || height > MAX_IMAGE_DIMENSION) {
        const ratio = Math.min(MAX_IMAGE_DIMENSION / width, MAX_IMAGE_DIMENSION / height);
        width = Math.round(width * ratio);
        height = Math.round(height * ratio);
      }

      const canvas = document.createElement("canvas");
      canvas.width = width;
      canvas.height = height;
      const ctx = canvas.getContext("2d");
      if (!ctx) {
        resolve({ blob: file, width, height });
        return;
      }

      ctx.drawImage(img, 0, 0, width, height);
      canvas.toBlob(
        (webpBlob) => {
          if (webpBlob) {
            resolve({ blob: webpBlob, width, height });
          } else {
            resolve({ blob: file, width, height });
          }
        },
        "image/webp",
        0.84
      );
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new Error("Failed to decode image"));
    };
    img.src = url;
  });
}

/**
 * Reads video metadata (dimensions & duration) before storing.
 */
async function inspectVideoMetadata(
  file: Blob
): Promise<{ width?: number; height?: number; durationSec?: number }> {
  return new Promise((resolve) => {
    const url = URL.createObjectURL(file);
    const video = document.createElement("video");
    video.preload = "metadata";
    const cleanup = () => {
      URL.revokeObjectURL(url);
    };
    const timer = setTimeout(() => {
      cleanup();
      resolve({});
    }, 3500);

    video.onloadedmetadata = () => {
      clearTimeout(timer);
      const durationSec = Number.isFinite(video.duration)
        ? Math.round(video.duration * 10) / 10
        : undefined;
      const width = video.videoWidth || undefined;
      const height = video.videoHeight || undefined;
      cleanup();
      resolve({ width, height, durationSec });
    };
    video.onerror = () => {
      clearTimeout(timer);
      cleanup();
      resolve({});
    };
    video.src = url;
  });
}

/**
 * Processes an uploaded/pasted/captured image or short video, saves the binary Blob
 * immediately into IndexedDB (`pendingPush: true`), and returns a MediaAttachment record
 * plus an instant `blob:` ObjectURL for zero-latency preview.
 */
export async function ingestMediaFile(
  file: File
): Promise<{ attachment: MediaAttachment; objectUrl: string }> {
  const now = new Date();
  const timestamp = now.getTime();
  const shortId = randomShortId();

  if (file.type.startsWith("image/")) {
    const isGif = file.type === "image/gif";
    let finalBlob: Blob = file;
    let width: number | undefined;
    let height: number | undefined;
    let ext = "webp";
    let mimeType = "image/webp";

    if (isGif) {
      ext = "gif";
      mimeType = "image/gif";
    } else {
      const optimized = await optimizeImageToWebP(file);
      finalBlob = optimized.blob;
      width = optimized.width;
      height = optimized.height;
    }

    const fileName = `img_${timestamp}_${shortId}.${ext}`;
    const repoPath = `media/images/${fileName}`;

    await db.mediaBlobs.put({
      repoPath,
      mimeType,
      sizeBytes: finalBlob.size,
      blob: finalBlob,
      pendingPush: true,
      updatedAt: now.toISOString(),
    });

    const objectUrl = URL.createObjectURL(finalBlob);
    objectUrlCache.set(repoPath, objectUrl);

    const attachment: MediaAttachment = {
      id: `att_${timestamp}_${shortId}`,
      type: "image",
      repoPath,
      fileName,
      mimeType,
      sizeBytes: finalBlob.size,
      width,
      height,
      createdAt: now.toISOString(),
      pendingPush: true,
    };

    return { attachment, objectUrl };
  }

  if (file.type.startsWith("video/")) {
    if (file.size > MAX_VIDEO_SIZE_BYTES) {
      throw new MediaValidationError(
        "VIDEO_TOO_LARGE",
        "Video exceeds 25MB limit"
      );
    }

    const isWebm = file.type.includes("webm");
    const ext = isWebm ? "webm" : "mp4";
    const mimeType = isWebm ? "video/webm" : "video/mp4";
    const meta = await inspectVideoMetadata(file);
    const fileName = `vid_${timestamp}_${shortId}.${ext}`;
    const repoPath = `media/videos/${fileName}`;

    await db.mediaBlobs.put({
      repoPath,
      mimeType,
      sizeBytes: file.size,
      blob: file,
      pendingPush: true,
      updatedAt: now.toISOString(),
    });

    const objectUrl = URL.createObjectURL(file);
    objectUrlCache.set(repoPath, objectUrl);

    const attachment: MediaAttachment = {
      id: `att_${timestamp}_${shortId}`,
      type: "video",
      repoPath,
      fileName,
      mimeType,
      sizeBytes: file.size,
      width: meta.width,
      height: meta.height,
      durationSec: meta.durationSec,
      createdAt: now.toISOString(),
      pendingPush: true,
    };

    return { attachment, objectUrl };
  }

  throw new MediaValidationError("UNSUPPORTED_TYPE", "Unsupported media format");
}

/**
 * Resolves a vault `repoPath` (e.g. `media/images/img_123.webp`) to a playable browser `blob:` URL.
 * Checks memory cache -> IndexedDB cache -> authenticated GitHub Blob API fetch (for private repo media!).
 */
export async function resolveMediaObjectUrl(
  repoPath: string,
  githubContext?: {
    accessToken: string;
    owner: string;
    repo: string;
    branch: string;
  }
): Promise<string | null> {
  if (!repoPath) return null;

  const cachedUrl = objectUrlCache.get(repoPath);
  if (cachedUrl) return cachedUrl;

  const localRecord = await db.mediaBlobs.get(repoPath);
  if (localRecord?.blob) {
    const url = URL.createObjectURL(localRecord.blob);
    objectUrlCache.set(repoPath, url);
    return url;
  }

  if (!githubContext?.accessToken) return null;

  try {
    // Fetch file metadata or raw bytes directly via GitHub Contents API with raw media accept header
    const encodedPath = repoPath
      .split("/")
      .map((seg) => encodeURIComponent(seg))
      .join("/");
    const res = await fetch(
      `https://api.github.com/repos/${githubContext.owner}/${githubContext.repo}/contents/${encodedPath}?ref=${encodeURIComponent(
        githubContext.branch
      )}`,
      {
        headers: {
          Authorization: `Bearer ${githubContext.accessToken}`,
          Accept: "application/vnd.github.raw+json",
          "X-GitHub-Api-Version": "2022-11-28",
        },
      }
    );

    if (!res.ok) return null;

    const rawBlob = await res.blob();
    const mimeType = repoPath.endsWith(".webp")
      ? "image/webp"
      : repoPath.endsWith(".gif")
      ? "image/gif"
      : repoPath.endsWith(".webm")
      ? "video/webm"
      : repoPath.includes("/videos/")
      ? "video/mp4"
      : "image/png";

    const typedBlob = new Blob([rawBlob], { type: mimeType });

    await db.mediaBlobs.put({
      repoPath,
      mimeType,
      sizeBytes: typedBlob.size,
      blob: typedBlob,
      pendingPush: false,
      updatedAt: new Date().toISOString(),
    });

    const url = URL.createObjectURL(typedBlob);
    objectUrlCache.set(repoPath, url);
    return url;
  } catch {
    return null;
  }
}

export async function blobToBase64(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onloadend = () => {
      const dataUrl = reader.result as string;
      const commaIdx = dataUrl.indexOf(",");
      resolve(commaIdx !== -1 ? dataUrl.slice(commaIdx + 1) : dataUrl);
    };
    reader.onerror = () => reject(new Error("Failed to encode blob to base64"));
    reader.readAsDataURL(blob);
  });
}

export function formatBytes(bytes: number): string {
  if (!bytes || bytes <= 0) return "0 KB";
  if (bytes < 1024 * 1024) {
    return `${Math.max(1, Math.round(bytes / 1024))} KB`;
  }
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}
