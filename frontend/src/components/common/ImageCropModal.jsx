import { useCallback, useEffect, useRef, useState } from 'react';
import { ArrowLeft, Loader2, X } from 'lucide-react';
import useBodyScrollLock from '../../utils/useBodyScrollLock';
import useEscape from '../../utils/useEscape';

/**
 * ImageCropModal
 *
 * The drag-and-zoom editor for the profile photo: a 260px circle, exported
 * as a 512x512 JPEG. The wide cover shape went with the banner and group cover
 * uploads (contract v3.1).
 *
 * Props:
 * - isOpen, imageSrc
 * - title       - header text
 * - onBack      - optional; renders the back arrow (the photo viewer)
 * - onClose
 * - onSave(blob) - may be async; what it throws is shown under the button
 * - isLoading  - the file is still decoding: the modal opens at once with a
 *                skeleton stage and Save disabled, then the image swaps in (N-20)
 * - isSaving, progress - percent of the upload, shown on the button
 */
const CIRCLE_APERTURE = 260;
const MIN_ZOOM = 1;
const MAX_ZOOM = 3;

/**
 * Draws the visible part of the aperture onto a canvas at output resolution.
 *
 * The transform mirrors what the stage shows: translate to the centre, apply
 * the user's pan (scaled to the canvas), then their zoom, then draw the image
 * at the scale that makes it cover the aperture.
 */
function cropToBlob({ imageSrc, pan, zoom, apertureWidth, apertureHeight, outputWidth }) {
  return new Promise((resolve, reject) => {
    const img = new Image();
    // No `crossOrigin`: every source here is same-origin (an object URL, a
    // data URL or a file under /assets), so the canvas is never tainted, and
    // setting it makes some mobile browsers refuse to load a blob: URL —
    // which showed up as a crop that silently failed to save on the phone.
    img.onload = () => {
      const outputHeight = Math.round(outputWidth * (apertureHeight / apertureWidth));
      const canvas = document.createElement('canvas');
      canvas.width = outputWidth;
      canvas.height = outputHeight;
      const ctx = canvas.getContext('2d');
      if (!ctx) {
        reject(new Error('Canvas context unavailable'));
        return;
      }

      ctx.imageSmoothingEnabled = true;
      ctx.imageSmoothingQuality = 'high';

      const nw = img.naturalWidth || apertureWidth;
      const nh = img.naturalHeight || apertureHeight;
      const baseScale = Math.max(apertureWidth / nw, apertureHeight / nh);
      const scaleToCanvas = outputWidth / apertureWidth;

      ctx.translate(outputWidth / 2, outputHeight / 2);
      ctx.translate(pan.x * scaleToCanvas, pan.y * scaleToCanvas);
      ctx.scale(zoom, zoom);

      const drawW = nw * baseScale * scaleToCanvas;
      const drawH = nh * baseScale * scaleToCanvas;
      ctx.drawImage(img, -drawW / 2, -drawH / 2, drawW, drawH);

      // A canvas the device could not back gives null with no error raised;
      // a picture from another site (Google's) may not be read back at all.
      const failed = new Error('This device could not process that image');
      try {
        canvas.toBlob((blob) => (blob ? resolve(blob) : reject(failed)), 'image/jpeg', 0.92);
      } catch {
        reject(failed);
      }
    };
    img.onerror = () => reject(new Error('That image could not be loaded'));
    img.src = imageSrc;
  });
}

export default function ImageCropModal({
  isOpen,
  imageSrc,
  title = 'Edit image',
  onBack,
  onClose,
  onSave,
  isSaving = false,
  progress = 0,
  isLoading = false
}) {
  const dragStartRef = useRef({ x: 0, y: 0, panX: 0, panY: 0 });
  const [natural, setNatural] = useState({ width: CIRCLE_APERTURE, height: CIRCLE_APERTURE });
  const [zoom, setZoom] = useState(1);
  const [pan, setPan] = useState({ x: 0, y: 0 });
  const [isDragging, setIsDragging] = useState(false);
  const [saveError, setSaveError] = useState('');

  useBodyScrollLock(isOpen);
  useEscape(isOpen, onClose);

  const apertureWidth = CIRCLE_APERTURE;
  const apertureHeight = CIRCLE_APERTURE;

  // A new picture starts centred at 1x.
  useEffect(() => {
    if (!isOpen) return;
    setSaveError('');
    setZoom(1);
    setPan({ x: 0, y: 0 });
  }, [isOpen, imageSrc]);

  /** Keeps the image covering the aperture: no empty corners, ever. */
  const clampPan = useCallback(
    (x, y, nextZoom = zoom, nw = natural.width, nh = natural.height) => {
      const baseScale = Math.max(apertureWidth / (nw || apertureWidth), apertureHeight / (nh || apertureHeight));
      const w = (nw || apertureWidth) * baseScale * nextZoom;
      const h = (nh || apertureHeight) * baseScale * nextZoom;
      const maxX = Math.max(0, (w - apertureWidth) / 2);
      const maxY = Math.max(0, (h - apertureHeight) / 2);
      return {
        x: Math.max(-maxX, Math.min(maxX, x)),
        y: Math.max(-maxY, Math.min(maxY, y))
      };
    },
    [apertureWidth, apertureHeight, natural.width, natural.height, zoom]
  );

  const changeZoom = (next) => {
    const clamped = Math.min(MAX_ZOOM, Math.max(MIN_ZOOM, next));
    setZoom(clamped);
    setPan((prev) => clampPan(prev.x, prev.y, clamped));
  };

  const startDrag = (x, y) => {
    setIsDragging(true);
    dragStartRef.current = { x, y, panX: pan.x, panY: pan.y };
  };

  const moveDrag = (x, y) => {
    if (!isDragging) return;
    setPan(
      clampPan(
        dragStartRef.current.panX + (x - dragStartRef.current.x),
        dragStartRef.current.panY + (y - dragStartRef.current.y)
      )
    );
  };

  const handleImageLoad = (e) => {
    setNatural({
      width: e.target.naturalWidth || apertureWidth,
      height: e.target.naturalHeight || apertureHeight
    });
    setPan({ x: 0, y: 0 });
  };

  const handleSave = async () => {
    setSaveError('');
    try {
      const blob = await cropToBlob({
        imageSrc,
        pan,
        zoom,
        apertureWidth,
        apertureHeight,
        outputWidth: 512
      });
      await onSave?.(blob);
    } catch (err) {
      setSaveError(err.message || 'Could not save that image. Try a different one.');
    }
  };

  if (!isOpen || (!imageSrc && !isLoading)) return null;
  const ready = Boolean(imageSrc);

  // The image is sized so that it covers the aperture at 1x, then pan and zoom
  // are applied on top as a transform.
  const baseScale = Math.max(
    apertureWidth / (natural.width || apertureWidth),
    apertureHeight / (natural.height || apertureHeight)
  );

  return (
    <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center p-0 sm:p-4 bg-[var(--modal-backdrop)] sm:backdrop-blur-xs animate-in fade-in duration-200">
      <div
        role="dialog"
        aria-modal="true"
        aria-label={title}
        className="bg-[var(--bg-card)] border border-[var(--border)] rounded-2xl max-w-3xl w-full shadow-2xl overflow-hidden animate-in zoom-in-95 duration-150 relative text-left flex flex-col"
      >
        <div className="flex items-center justify-between px-6 py-4 border-b border-[var(--border)] bg-[var(--bg-card)]">
          <div className="flex items-center gap-2.5">
            {onBack && (
              <button
                type="button"
                onClick={onBack}
                aria-label="Back"
                title="Back"
                className="p-1.5 -ml-1 rounded-xl text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-hover)] transition-colors cursor-pointer flex items-center justify-center"
              >
                <ArrowLeft size={19} />
              </button>
            )}
            <h3 className="text-lg sm:text-xl font-bold text-[var(--text-primary)] leading-tight">{title}</h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close"
            className="p-1.5 rounded-full text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-hover)] transition-colors cursor-pointer"
          >
            <X size={20} />
          </button>
        </div>

        <div className="flex flex-col md:flex-row flex-1">
          <div
            className="relative flex-1 bg-[var(--media-bg)] overflow-hidden flex items-center justify-center select-none cursor-grab active:cursor-grabbing min-h-[320px] sm:min-h-[380px]"
            onMouseDown={(e) => {
              e.preventDefault();
              startDrag(e.clientX, e.clientY);
            }}
            onMouseMove={(e) => moveDrag(e.clientX, e.clientY)}
            onMouseUp={() => setIsDragging(false)}
            onMouseLeave={() => setIsDragging(false)}
            onTouchStart={(e) => {
              if (e.touches.length !== 1) return;
              startDrag(e.touches[0].clientX, e.touches[0].clientY);
            }}
            onTouchMove={(e) => {
              if (e.touches.length !== 1) return;
              moveDrag(e.touches[0].clientX, e.touches[0].clientY);
            }}
            onTouchEnd={() => setIsDragging(false)}
            onWheel={(e) => {
              e.preventDefault();
              changeZoom(+(zoom + (e.deltaY < 0 ? 0.08 : -0.08)).toFixed(2));
            }}
          >
            {!ready && (
              <div className="absolute inset-0 flex flex-col items-center justify-center gap-3 text-[var(--text-muted)]" aria-busy="true">
                <div className="animate-pulse bg-white/10 w-40 h-40 rounded-full" />
                <p className="text-xs font-semibold">Loading image…</p>
              </div>
            )}
            <div className="absolute inset-0 flex items-center justify-center pointer-events-none">
              {ready && (
              <img
                src={imageSrc}
                alt="Crop preview"
                onLoad={handleImageLoad}
                draggable={false}
                className="max-w-none origin-center select-none pointer-events-none"
                style={{
                  width: `${(natural.width || apertureWidth) * baseScale}px`,
                  height: `${(natural.height || apertureHeight) * baseScale}px`,
                  // No transition: the picture must sit under the finger. 3d gives it its
                  // own layer, so a drag moves it without repainting the dimmed stage.
                  transform: `translate3d(${pan.x}px, ${pan.y}px, 0) scale(${zoom})`
                }}
              />
              )}
            </div>

            {/* Aperture: everything outside it is dimmed by one huge shadow. */}
            <div className="absolute inset-0 pointer-events-none flex items-center justify-center">
              <div
                className="border-2 border-white pointer-events-none rounded-full"
                style={{
                  width: `${apertureWidth}px`,
                  height: `${apertureHeight}px`,
                  boxShadow: '0 0 0 9999px rgba(0, 0, 0, 0.65)'
                }}
              />
            </div>

            <span className="absolute top-3 left-3 text-[11px] font-medium text-white/70 bg-black/40 px-2 py-1 rounded-md backdrop-blur-xs pointer-events-none">
              Drag to reposition
            </span>
          </div>

          <div className="w-full md:w-[280px] p-6 flex flex-col justify-between border-t md:border-t-0 md:border-l border-[var(--border)] bg-[var(--bg-card)]">
            <div className="space-y-6">
              <div className="border-b border-[var(--border)] pb-2">
                <span className="text-sm font-bold text-[var(--text-primary)] border-b-2 border-[var(--text-primary)] pb-2 inline-block">
                  Crop
                </span>
              </div>

              <div className="space-y-2">
                <div className="flex items-center justify-between text-xs font-semibold text-[var(--text-primary)]">
                  <label htmlFor="crop-zoom-slider">Zoom</label>
                  <span className="text-[var(--text-muted)] font-mono">{zoom.toFixed(1)}x</span>
                </div>
                <input
                  id="crop-zoom-slider"
                  type="range"
                  min={MIN_ZOOM}
                  max={MAX_ZOOM}
                  step="0.05"
                  value={zoom}
                  onChange={(e) => changeZoom(parseFloat(e.target.value))}
                  className="w-full h-1.5 rounded-lg appearance-none bg-[var(--border)] accent-[var(--accent)] cursor-pointer"
                />
              </div>
            </div>

            <div className="pt-6 border-t border-[var(--border)] flex flex-col items-end gap-2">
              {saveError && (
                <p className="text-[11px] text-[var(--danger)] font-semibold text-right">{saveError}</p>
              )}
              <button
                type="button"
                disabled={isSaving || !ready}
                onClick={handleSave}
                className="w-full sm:w-auto px-6 py-2.5 rounded-full bg-[var(--accent)] hover:opacity-90 text-white text-sm font-semibold shadow-sm transition-all cursor-pointer flex items-center justify-center gap-2 active:scale-95 disabled:opacity-50"
              >
                {isSaving ? (
                  <>
                    <Loader2 size={16} className="animate-spin" />
                    <span>Saving… {progress}%</span>
                  </>
                ) : (
                  <span>Save changes</span>
                )}
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
