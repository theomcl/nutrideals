/** @type {import('tailwindcss').Config} */
module.exports = {
  content: [
    './src/pages/**/*.{js,ts,jsx,tsx,mdx}',
    './src/components/**/*.{js,ts,jsx,tsx,mdx}',
    './src/app/**/*.{js,ts,jsx,tsx,mdx}',
  ],
  theme: {
    extend: {
      colors: {
        canvas: '#0B0F17',
        panel: '#111827',
        raised: '#1F2937',
        line: '#374151',
        // Edge of what can be pressed, 3:1 at least on every background
        control: '#7B8494',
      },
    },
  },
  plugins: [],
}
