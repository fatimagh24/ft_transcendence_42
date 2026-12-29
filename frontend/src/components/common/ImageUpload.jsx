import { useRef, useState } from 'react';
import { Upload } from 'lucide-react';
import { LIMITS, IMAGE_ACCEPT, isAllowedImage } from '../../data/limits';
import readFileBytes from '../../utils/readFile';

/**
 * ImageUpload
 *
 * Every "pick an image" in the app: group cover, profile photo, profile cover,
 * chat attachments, support screenshots. One control means one rule, one size
 * limit and one error message.
 *
 * The rule is not a list of file extensions. A list is a guess about the
 * device and it is wrong in both directions — it turns away an AVIF the phone
 * renders perfectly, and it waves through a `.png` that is really a renamed
 * HEIC the phone cannot draw. So the only question asked is the honest one:
 * **can this browser decode this file?** `prepareImage` answers it by actually
 * decoding, which means anything that passes is guaranteed to render.
 *
 * Callers that already own a button (the photo modal's "Update", the chat
 * image button) import `prepareImage` and skip the component.
 */
export { IMAGE_ACCEPT } from '../../data/limits';
const typesText = (gif) => (gif ? 'PNG, JPG, WEBP or GIF' : 'PNG, JPG or WEBP');
export const IMAGE_HINT = `${typesText(true)} · max ${LIMITS.IMAGE_MAX_MB} MB`;

/**
 * Pixel budget for anything that will be drawn to a canvas.
 *
 * Bytes are not the constraint — a 2 MB JPEG straight off a phone camera is
 * 4000x3000, which decodes to ~48 MB of bitmap. iOS blanks a canvas over
 * ~16.7 MP and Android drops the backing store under memory pressure, and
 * neither reports an error: `toDataURL` just returns the string "data:,".
 * That was the broken image on the LAN phone.
 *
 * Nothing here needs more than this budget: the cover exports at 1200x400 and
 * the avatar at 512x512.
 */
const MAX_EDGE = 3000;
const MAX_PIXELS = 6000000;

function fitWithinBudget(width, height) {
  const scale = Math.min(
    1,
    MAX_EDGE / Math.max(width, height),
    Math.sqrt(MAX_PIXELS / (width * height))
  );
  return scale >= 1
    ? null
    : {
        width: Math.max(1, Math.round(width * scale)),
        height: Math.max(1, Math.round(height * scale))
      };
}

/** Object URL, or null when the browser refuses to make one. */
function toObjectUrl(blobOrFile) {
  try {
    return URL.createObjectURL(blobOrFile);
  } catch {
    return null;
  }
}

/** Decodes through an <img>, for browsers without createImageBitmap. */
function decodeWithImgTag(url) {
  return new Promise((resolve) => {
    const img = new Image();
    img.onload = () => resolve({ width: img.naturalWidth, height: img.naturalHeight });
    img.onerror = () => resolve(null);
    img.src = url;
  });
}

/**
 * Validates a picked file by decoding it, and hands back something that is
 * safe both to render and to draw on a canvas.
 *
 * The bytes are copied into memory first, and everything after works on that
 * copy. On Android the picked File is a content:// handle whose bytes are read
 * lazily, and the picker's grant does not last: the decode, the object URL and
 * the cropper's <img> each re-read it, and whichever one found it gone failed
 * silently — "cannot be displayed", a broken crop preview, or a crop that
 * would not save, for the same photo on different tries (run 31). One read,
 * now, while the grant is live; a failure here is reported at once.
 *
 * @param {File} file
 * @param {{maxMb?: number, gif?: boolean}} rules - a stricter place passes its own,
 *   so one file meets one rule and one message
 * @returns {Promise<{url: string, blob: Blob, width: number, height: number}|{error: string}>}
 *   `blob` is the untouched copy of the file;
 *   `url` is an object URL of the copy, or of a downscaled re-encode when the
 *   source was too large for a mobile canvas.
 */
export async function prepareImage(file, { maxMb = LIMITS.IMAGE_MAX_MB, gif = true } = {}) {
  if (!file) return { error: 'No file selected' };
  const isGif = /\.gif$/i.test(file.name) || file.type === 'image/gif';
  if (!isAllowedImage(file) || (isGif && !gif)) {
    return { error: `That file type is not allowed. Use ${typesText(gif)}.` };
  }
  if (file.size > maxMb * 1024 * 1024) {
    return { error: `Image must be under ${maxMb} MB` };
  }

  let blob;
  try {
    blob = await readFileBytes(file);
  } catch (err) {
    return { error: err.message };
  }

  const cannotDisplay = 'That image cannot be displayed here. Try a JPG, PNG or WEBP.';

  if (typeof createImageBitmap === 'function') {
    let bitmap;
    try {
      bitmap = await createImageBitmap(blob);
    } catch {
      return { error: cannotDisplay };
    }

    const target = fitWithinBudget(bitmap.width, bitmap.height);
    if (!target) {
      // Small enough as it is; an object URL beats a pointless re-encode.
      const size = { width: bitmap.width, height: bitmap.height };
      bitmap.close?.();
      const url = toObjectUrl(blob);
      return url ? { url, blob, ...size } : { error: cannotDisplay };
    }

    // Resizing during decode is the memory-safe path: the full-size bitmap is
    // never held, so the device cannot run out of room drawing it.
    let resized = bitmap;
    try {
      resized = await createImageBitmap(blob, {
        resizeWidth: target.width,
        resizeHeight: target.height,
        resizeQuality: 'high'
      });
      bitmap.close?.();
    } catch {
      // Older browsers ignore the resize options; draw the decoded one instead.
    }

    const canvas = document.createElement('canvas');
    canvas.width = target.width;
    canvas.height = target.height;
    const ctx = canvas.getContext('2d');
    if (!ctx) {
      resized.close?.();
      return { error: cannotDisplay };
    }
    ctx.drawImage(resized, 0, 0, target.width, target.height);
    resized.close?.();

    const encoded = await new Promise((resolve) => canvas.toBlob(resolve, 'image/jpeg', 0.92));
    if (!encoded) return { error: cannotDisplay };
    const url = toObjectUrl(encoded);
    return url ? { url, blob, width: target.width, height: target.height } : { error: cannotDisplay };
  }

  // No createImageBitmap: decode through an <img> and accept whatever loads.
  const url = toObjectUrl(blob);
  if (!url) return { error: cannotDisplay };
  const size = await decodeWithImgTag(url);
  if (!size) {
    URL.revokeObjectURL(url);
    return { error: cannotDisplay };
  }
  return { url, blob, width: size.width, height: size.height };
}

/**
 * Props:
 * - onSelect(file, previewUrl, blob) - per accepted file; called once per file
 *                 when `multiple` is set; `blob` is the file read into memory
 * - maxMb, gif  - stricter rules than the app's 25 MB with GIF
 * - multiple    - allow picking more than one at once
 * - label       - button text
 * - icon        - lucide icon component for the button
 * - hint        - show the "Any image … · max N MB" line (default true)
 * - disabled
 * - className   - wrapper classes
 * - buttonClassName
 */
export default function ImageUpload({
  onSelect,
  multiple = false,
  maxMb = LIMITS.IMAGE_MAX_MB,
  gif = true,
  label = 'Upload image',
  icon: Icon = Upload,
  hint = true,
  disabled = false,
  className = '',
  buttonClassName = ''
}) {
  const inputRef = useRef(null);
  const [error, setError] = useState('');
  const [isChecking, setIsChecking] = useState(false);

  const handleChange = async (e) => {
    const input = e.target;
    const files = Array.from(input.files || []);
    if (files.length === 0) return;

    setIsChecking(true);
    // One rejection does not throw away the rest of the batch; the first
    // problem is the one reported. Decoded one at a time on purpose — several
    // large images at once is what runs a phone out of memory.
    let firstProblem = '';
    let accepted = 0;
    for (const file of files) {
      const result = await prepareImage(file, { maxMb, gif });
      if (result.error) {
        firstProblem =
          firstProblem || (files.length > 1 ? `${file.name}: ${result.error}` : result.error);
        continue;
      }
      accepted += 1;
      onSelect?.(file, result.url, result.blob);
    }
    setError(accepted > 0 && !firstProblem ? '' : firstProblem);
    setIsChecking(false);

    // Cleared last, and never before the files have been read: on Android the
    // File is backed by a content:// URI, and clearing the input can revoke
    // access to it before the object URL resolves — which produced a URL
    // pointing at nothing, and a broken image.
    input.value = '';
  };

  return (
    <div className={className}>
      <button
        type="button"
        disabled={disabled || isChecking}
        onClick={() => {
          // A stale rejection from the last pick should not sit under the
          // button while the picker is open.
          setError('');
          inputRef.current?.click();
        }}
        className={
          buttonClassName ||
          'inline-flex items-center gap-2 px-4 py-2.5 rounded-xl border border-[var(--border)] bg-[var(--bg-card)] hover:bg-[var(--bg-hover)] text-sm font-bold text-[var(--text-primary)] transition-colors cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed shadow-xs'
        }
      >
        <Icon size={15} />
        <span>{isChecking ? 'Checking…' : label}</span>
      </button>

      {hint && <p className="mt-1.5 text-[11px] text-[var(--text-muted)]">{typesText(gif)} · max {maxMb} MB</p>}
      {error && <p className="mt-1.5 text-[11px] text-[var(--danger)] font-semibold">{error}</p>}

      <input
        ref={inputRef}
        name="image"
        type="file"
        accept={gif ? IMAGE_ACCEPT : IMAGE_ACCEPT.replace(',.gif', '')}
        multiple={multiple}
        className="hidden"
        onChange={handleChange}
      />
    </div>
  );
}
