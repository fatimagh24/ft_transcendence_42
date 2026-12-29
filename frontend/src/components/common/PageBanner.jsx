import GroupHeaderBar from '../groups/GroupHeaderBar';

/**
 * PageBanner
 *
 * The full-bleed cover banner at the top of Home, Groups, Explore and
 * Connections: photo, dark scrim, bell top-right on desktop, a title and
 * subtitle on the left and an optional action block on the right. It was
 * copy-pasted per page and had started to drift (subtitle sizes, scrim);
 * this is the one place it is written now.
 *
 * Props:
 * - title, subtitle  - text on the left
 * - image            - the page's own banner under /assets (GEN-03)
 * - actions          - node rendered on the right (e.g. GroupCtaButtons)
 * - onOpenSettings   - handed to the bell
 */
export default function PageBanner({ title, subtitle, image, actions = null, onOpenSettings }) {
  return (
    <>
    {/* The bell rides the same sticky pill bar as the public profile and the
        group pages (run 30), so it sits in one place on every screen. */}
    <GroupHeaderBar overlapCover onOpenSettings={onOpenSettings} />
    <div
      className="relative w-full bg-cover bg-center min-h-[220px] sm:min-h-[280px] lg:min-h-[290px] flex flex-col justify-between gap-4 px-5 py-6 sm:p-10 lg:px-12 lg:py-10 border-0 outline-none"
      style={{ backgroundImage: `url('${image}')` }}
    >
      {/* Scrim: without it the photo reads far brighter than the page and
          white controls lose their contrast. */}
      <div className="absolute inset-0 bg-black/25 bg-gradient-to-l from-black/55 via-black/30 to-black/15 pointer-events-none" />

      <div className="relative z-10 flex flex-col sm:flex-row sm:items-center justify-between gap-4 sm:gap-6 my-auto pt-2">
        <div>
          <h1 className="font-bricolage text-[30px] sm:text-5xl lg:text-[54px] font-extrabold text-white tracking-tight leading-[1.15] drop-shadow-md">
            {title}
          </h1>
          {subtitle && (
            <p className="text-white/90 text-sm sm:text-lg font-medium drop-shadow-sm mt-1.5 max-w-2xl">
              {subtitle}
            </p>
          )}
        </div>
        {actions}
      </div>
    </div>
    </>
  );
}
