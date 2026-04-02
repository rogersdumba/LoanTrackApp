/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,ts,jsx,tsx}'],
  theme: {
    extend: {
      colors: {
        brand: {
          primary: '#10b981', // emerald-500
          secondary: '#06b6d4', // cyan-500
        },
        slate: {
          850: '#1e293b',
          950: '#020617',
        }
      },
      boxShadow: {
        'soft': '0 4px 20px -2px rgba(0, 0, 0, 0.05)',
        'premium': '0 10px 40px -4px rgba(0, 0, 0, 0.08)',
      }
    },
  },

  plugins: [],
};
