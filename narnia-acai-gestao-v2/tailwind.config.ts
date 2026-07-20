import type { Config } from "tailwindcss";
export default {
  content: ["./src/**/*.{ts,tsx}"],
  theme: {
    extend: {
      colors: {
        narnia: {
          50:"#fbf8fc",100:"#f4edf6",200:"#e8daec",300:"#d3b9dc",
          400:"#b58fc2",500:"#9565a4",600:"#774783",700:"#5d3567",
          800:"#45284e",900:"#2c1533",950:"#18091d",gold:"#c59a2f",cream:"#fbf7ed"
        }
      },
      boxShadow: { soft:"0 12px 35px rgba(44,21,51,.09)" }
    }
  },
  plugins: []
} satisfies Config;
