/** @type {import('tailwindcss').Config} */
export default {
  content: [
    "./index.html",
    "./src/**/*.{js,ts,jsx,tsx}",
  ],
  theme: {
    extend: {
      colors: {
        'primary': '#10a37f',
        'primary-dark': '#0d8c6c',
        'sidebar': '#202123',
        'sidebar-hover': '#2d2e31',
        'chat-bg': '#343541',
        'chat-user': '#343541',
        'chat-assistant': '#444654',
        'input-bg': '#40414f',
        'border': '#4d4d4f',
      },
    },
  },
  plugins: [],
}
