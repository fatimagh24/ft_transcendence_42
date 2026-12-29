import defaultTheme from 'tailwindcss/defaultTheme';

/** @type {import('tailwindcss').Config} */
export default {
  // `hover:` only on devices that can hover. On a phone a tap otherwise lands
  // as a sticky hover first (the pin star scaled under the finger and the
  // click never fired), and every hover tint stayed lit after the tap.
  future: { hoverOnlyWhenSupported: true },
  content: [
    "./index.html",
    "./src/**/*.{js,ts,jsx,tsx}",
  ],
  darkMode: ['class', '[data-theme="dark"]'],
  theme: {
    extend: {
      colors: {
        'bg-page': 'rgb(var(--bg-page-rgb) / <alpha-value>)',
        'bg-card': 'rgb(var(--bg-card-rgb) / <alpha-value>)',
        'bg-input': 'rgb(var(--bg-input-rgb) / <alpha-value>)',
        'bg-hover': 'rgb(var(--bg-hover-rgb) / <alpha-value>)',

        'text-primary': 'rgb(var(--text-primary-rgb) / <alpha-value>)',
        'text-secondary': 'rgb(var(--text-secondary-rgb) / <alpha-value>)',
        'text-muted': 'rgb(var(--text-muted-rgb) / <alpha-value>)',

        'border-default': 'rgb(var(--border-rgb) / <alpha-value>)',
        'border-strong': 'rgb(var(--border-strong-rgb) / <alpha-value>)',

        'btn-primary-bg': 'rgb(var(--btn-primary-bg-rgb) / <alpha-value>)',
        'btn-primary-text': 'rgb(var(--btn-primary-text-rgb) / <alpha-value>)',
        'btn-disabled-bg': 'rgb(var(--btn-disabled-bg-rgb) / <alpha-value>)',
        'btn-disabled-text': 'rgb(var(--btn-disabled-text-rgb) / <alpha-value>)',

        'accent': 'rgb(var(--accent-rgb) / <alpha-value>)',
        'accent-hover': 'rgb(var(--accent-hover-rgb) / <alpha-value>)',
        'accent-tint': 'rgb(var(--accent-tint-rgb) / <alpha-value>)',
        'accent-text': 'rgb(var(--accent-text-rgb) / <alpha-value>)',

        'warning': 'rgb(var(--warning-rgb) / <alpha-value>)',
        'warning-tint': 'rgb(var(--warning-tint-rgb) / <alpha-value>)',

        'danger': 'rgb(var(--danger-rgb) / <alpha-value>)',
        'danger-tint': 'rgb(var(--danger-tint-rgb) / <alpha-value>)',

        'success': 'rgb(var(--success-rgb) / <alpha-value>)',

        'media-bg': 'rgb(var(--media-bg-rgb) / <alpha-value>)',
        'media-text': 'rgb(var(--media-text-rgb) / <alpha-value>)',

        'category-1-solid': 'rgb(var(--category-1-solid-rgb) / <alpha-value>)',
        'category-1-tint': 'rgb(var(--category-1-tint-rgb) / <alpha-value>)',
        'category-2-solid': 'rgb(var(--category-2-solid-rgb) / <alpha-value>)',
        'category-2-tint': 'rgb(var(--category-2-tint-rgb) / <alpha-value>)',
        'category-3-solid': 'rgb(var(--category-3-solid-rgb) / <alpha-value>)',
        'category-3-tint': 'rgb(var(--category-3-tint-rgb) / <alpha-value>)',
        'category-4-solid': 'rgb(var(--category-4-solid-rgb) / <alpha-value>)',
        'category-4-tint': 'rgb(var(--category-4-tint-rgb) / <alpha-value>)',
      },
      boxShadow: {
        'popover': 'var(--shadow-popover)'
      },
      // Headings keep the class name `font-bricolage`, but it is the system font
      // (Segoe UI on Windows), the same stack as `font-sans`: the look Fawaz chose
      // on 28 Nov (AM-11). `font-mono` is JetBrains Mono from public/fonts.
      fontFamily: {
        bricolage: defaultTheme.fontFamily.sans,
        mono: ['"JetBrains Mono"', 'ui-monospace', 'SFMono-Regular', 'Menlo', 'Consolas', 'monospace'],
      },
    },
  },
  plugins: [],
}
