// Vite config — tells Vite to build every HTML page of the site
import { resolve } from "node:path";
import { defineConfig } from "vite";

export default defineConfig({
  build: {
    rolldownOptions: {
      input: {
        main: resolve(import.meta.dirname, "index.html"),
        login: resolve(import.meta.dirname, "login.html"),
        signup: resolve(import.meta.dirname, "signup.html"),
        myBookings: resolve(import.meta.dirname, "my-bookings.html"),
        adminBookings: resolve(import.meta.dirname, "admin-bookings.html"),
        adminDashboard: resolve(import.meta.dirname, "admin-dashboard.html"),
      },
    },
  },
});
