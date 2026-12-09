import type { Config } from 'tailwindcss';
const config: Config = { content: ['./src/**/*.{js,ts,jsx,tsx,mdx}'], theme: { extend: { colors: { ink:'#14213D', brand:'#315AE8', canvas:'#F4F6FA' } } }, plugins: [] };
export default config;
