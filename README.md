# 🏎️ SS Detailing Studio Dashboard

[![License: MIT](https://img.shields.io/badge/License-MIT-blue.svg)](https://opensource.org/licenses/MIT)
[![React](https://img.shields.io/badge/React-19.0-61dafb.svg?style=flat&logo=react)](https://react.dev)
[![Vite](https://img.shields.io/badge/Vite-6.0-646cff.svg?style=flat&logo=vite)](https://vite.dev)
[![Tailwind CSS](https://img.shields.io/badge/Tailwind_CSS-4.0-06b6d4.svg?style=flat&logo=tailwindcss)](https://tailwindcss.com)
[![Firebase](https://img.shields.io/badge/Firebase-Auth_&_Firestore-ffca28.svg?style=flat&logo=firebase)](https://firebase.google.com)
[![Stripe](https://img.shields.io/badge/Stripe-Payments-008cdd.svg?style=flat&logo=stripe)](https://stripe.com)

SS Detailing Studio is an enterprise-grade, high-performance, full-stack business dashboard and Customer Relationship Management (CRM) ecosystem custom-engineered for upscale automotive detailing ateliers, Paint Protection Film (PPF) application centers, luxury ceramic coating installers, and premium fleet care operations.

Designed with a sleek, high-contrast Slate and Amber aesthetic, this system streamlines the end-to-end booking funnel, inventory reconciliation, client history searches, instant checkout payment requests, automated dynamic invoicing, and smart business analysis.

---

## 🎨 Visual Identity & Architecture

*   **Elevated Slate & Dark Theme**: Crafted with high-contrast slate surfaces, clean grid-lines, and interactive amber highlights, providing a high-visibility interface tailored for dynamic workshop environments.
*   **Desktop-First Fluid Grid**: A highly responsive layout using rigid grid lines, elegant negative space, and smooth touch-point target layouts for tablets in detailing bays or desktops in customer reception areas.
*   **True Core Separation**: Front-end state concerns (React 19) are divorced from external secure credentials. Sensitive API integrations (Google Gemini AI, Stripe Payment Processing) reside entirely behind secure server-side Express proxies to stop client-side secrets exposure.

---

## ⚙️ Core Application Modules

### 🗓️ 1. Appointment Management & Booking Scheduler
*   **Intuative Reservation Pipeline**: Manage customer bookings across multiple vehicle statuses (`pending`, `confirmed`, `completed`, `cancelled`).
*   **Intelligent Date Filtering**: Sort, search, and monitor incoming booking slots with integrated pricing, vehicle data (make, model, license plate), and operational notes.
*   **Instant Queue Updates**: Transition booked slots straight to service records upon detailing completion.

### 📋 2. CRM & Historical Service Records
*   **Automotive Lifecycle Tracking**: Look up vehicles by plate number, make, or owner. Retrieve past premium treatments (PPF, ceramic coatings, tinting) instantly.
*   **Technician Assignment**: Keep track of which lead detailer performed what service, with timestamps and notes.
*   **Financial Audit Trail**: Review payment states connected back to unique work orders.

### 📦 3. Real-Time Dynamic Inventory Tracker
*   **Supply Threshold Alarms**: Tracks active levels of chemicals, microfibers, polishing wheels, and PPF rolls.
*   **Automated Restock Indicators**: Visual low-stock badges trigger immediately when products fall below their designated warning thresholds (`minQuantity`).
*   **In-App Quick Audits**: Replenish or adjust product counts with one click.

### 🧾 4. Professional Invoice Generation Sheet
*   **Automated Cost Estimator**: Merges work items, license numbers, and client data into formatted billing templates on-the-fly.
*   **Local Print Optimization**: Custom CSS styling formats invoices perfectly for both thermal printers and standard digital PDFs (Ctrl + P support, print-view stylesheet included).
*   **Dynamic Total Calculator**: Handles taxes, detailing sub-totals, and deposits instantaneously.

### 💳 5. Secured Stripe Client Checkout
*   **Dual-Flow Checkouts**: Initiate real, live payment sessions or trigger offline test sandbox simulation flows when live API environments aren't connected.
*   **Secure Payment Intents**: Connects with clean backend route scripts to create checkout states, remaining compliant with PCI security compliance bounds.

### 📊 6. Executive Insights & Analytics Panel
*   **Key Growth Indicators**: Highlights total revenue figures, completed detailed counts, active clients, and low-inventory risk items.
*   **Service Mix Breakdown**: Visual distribution of revenue across PPF, coatings, window tints, and standard washes.

### 🤖 7. Gemini AI Detailing Assistant
*   **Operational Recommendations**: Analyzes your current appointment patterns, booking rate surges, and item stock lines to suggest optimization plans.
*   **Automobile Advice Prompt**: Solicit ideal care instructions, chemical solutions, or step-by-step procedures for custom paint treatment requests.

---

## 💻 Running the App on Your Laptop (Local Setup)

Modern applications built with **React, Vite, Node.js, and Express** use dynamic ES modules, meaning **browsers (Edge, Chrome, etc.) will display a blank screen if you try to open the `index.html` file directly as a local file (e.g. `file:///C:/index.html`)** due to built-in security rules. 

You must run a local development server on your machine as outlined below:

### ⚙️ Prerequisites
First, install **Node.js** on your computer if you haven't already:
1. Head over to [nodejs.org](https://nodejs.org/) and download the **LTS (Long Term Support)** version.
2. Run the downloaded file and click next to install it.

---

### 🚀 Step-by-Step Launch Guide

#### 1. Unzip Your Code
Unzip the downloaded project code and put it inside a clean folder on your laptop (for example: `C:\SS-Studio` or `~/documents/ss-studio`).

#### 2. Open Command Prompt or Terminal
*   **Windows**: Press the Windows Key, type `cmd`, and press Enter.
*   **macOS / Linux**: Open the `Terminal` application.

Navigate to your folder using the `cd` command:
```bash
# Example (Change to match your folder's exact location):
cd C:\SS-Studio
```

#### 3. Install Technical Libraries
Run the standard package manager installer command:
```bash
npm install
```
*(This will securely download React, Vite, and other necessary helper modules as declared in our configurations).*

#### 4. Configure Your Environment Variables (Optional)
Look for the `.env.example` file in the main folder.
1. Duplicate or rename `.env.example` as `.env`.
2. Open this `.env` file in any text editor of your choice to hook up production API configurations:
   ```env
   GEMINI_API_KEY="AI_STUDIO_KEY_HERE"
   STRIPE_SECRET_KEY="STRIPE_SECRET_KEY_HERE"
   ```
   *Note: If no Stripe key is configured, the system gracefully falls back to payment sandbox test codes, letting you simulate customer checkouts freely.*

#### 5. Start the App
Start the lightning-fast Vite development environment on your terminal:
```bash
npm run dev
```

#### 6. Open in Edge or Chrome
Once the terminal outputs that the server is ready, point your browser to:
👉 **[http://localhost:3000](http://localhost:3000)**

---

## 🛠️ Handy Commands Cheat Sheet
*   `npm run dev` — Starts the client/server runtime locally on port `3000`.
*   `npm run build` — Compiles React frontend assets and compiles the backend `server.ts` into a lightweight, standalone production bundle ready inside the `dist/` workspace.
*   `npm run start` — Boots up your compiled production build.
*   `npm run lint` — Standard TypeScript checker to guarantee no syntax bugs.

---

## 🛡️ Business Production & Firebase Deploy

SS Detailing Studio is designed with native support for Firestore persistence and secure subscriber logins out of the box.

### Web Deployment Walkthrough:

1.  **Register a Firebase Project**:
    *   Sign in on [Firebase Console](https://console.firebase.google.com/) and create a new project.
    *   Initialize **Cloud Firestore** database.
2.  **Toggle Login Authentication Providers**:
    *   Enter **Authentication** under the build section.
    *   Enable **Email/Password** registration and **Google Sign-In** modes.
3.  **Deploy Pre-configured Security Rules**:
    *   The project comes bundled with an audited, zero-breach security spec (`firestore.rules`).
    *   Use the Firebase CLI to push these rules to secure customer data records:
        ```bash
        firebase deploy --only firestore
        ```
4.  **Launch Production Build**:
    *   Configure your deployment service (Render, Fly.io, or Heroku) to run `npm run build && npm run start`.

---

## 🧬 Project Structure Map
```text
├── assets/                  # Branding graphics and visual assets
├── src/
│   ├── components/
│   │   ├── Analytics.tsx    # Operational reports & revenue mix breakdown
│   │   ├── Appointment.tsx  # Interactive scheduler and garage bookings
│   │   ├── Dashboard.tsx    # Executive hub and alert panel
│   │   ├── Inventory.tsx    # Stock management and chemical/PPF warnings
│   │   ├── InvoiceModal.tsx # Dynamic HTML-to-PDF invoice generating engine
│   │   ├── Login.tsx        # Secure authentication entry panel
│   │   ├── Notification.tsx # Status alerts and low-stock reminders
│   │   ├── ServiceRecords.tsx# CRM client past service logs
│   │   └── StripePay.tsx    # Secured checkout panel
│   ├── App.tsx              # Application hub state manager & routing
│   ├── main.tsx             # DOM entry renderer
│   ├── types.ts             # Strict TypeScript models and interfaces
│   └── index.css            # Custom Slate Dark theme using Tailwind v4
├── server.ts                # Express backend proxy routing with Vite middleware
├── firestore.rules          # Strict Cloud security configurations
├── package.json             # Core dependency settings
└── README.md                # This professional project manual
```
