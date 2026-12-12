# UNSEEN – Women's Mobility & Safety Intelligence

An interactive web application for collecting, exploring, and analyzing everyday women's mobility and safety experiences across Lucknow using live Supabase community submissions merged with historical survey records.

## Features

- **Authentication (`AuthGate` / `AuthContext`)**: Email & password sign-in, registration with email confirmation, password reset, and session persistence backed by Supabase Auth.
- **Home**: Overview and navigation across all sections of the platform.
- **Explore Safety**: Area pattern and barrier analyzer covering reported Lucknow localities.
- **Journey Planner**: Start/destination route planning with an interactive OpenStreetMap (Leaflet) corridor map, street routing, community survey pins, and step-by-step preparedness guidance.
- **Analytics Dashboard**: Power BI-style live dashboard combining Supabase `journey_feedback` entries with the historical survey CSV (`public/assets/aistudio/Aicw_form_excel__-_Form_responses_1__2__c934d1e1.csv`), featuring:
  - **4 KPI Cards**: Total Survey Responses (Live & Historical), Average Comfort Score, Total Areas Covered, and Total Environmental Concern Responses.
  - **7 Analytical Charts**: Lighting Conditions (`Lighting_Condition`), Public Presence (`public_presence`), Behaviour Changes (`Behaviour_change`), Environmental Concerns (`Environment_concern`), Area-wise Responses (`Area`), Time of Travel (`Time_of_travel`), and Survey Response Trend (`created_at` / `Timestamp`).
- **Share Feedback**: Structured survey form inserting into the Supabase `journey_feedback` table and updating the Dashboard and Journey Planner automatically via Supabase Realtime.
- **About Us**: Project background and purpose.

## Tech Stack

- React 19 + TypeScript + Vite
- Supabase (`@supabase/supabase-js`) for Authentication, PostgreSQL (`journey_feedback`), and Realtime updates
- Leaflet (`leaflet`) + OpenStreetMap tiles + OSRM routing
- Custom SVG charts & `lucide-react` icons

## Configuration

1. Copy `public/config.example.js` to `public/config.js` (already configured for local preview).
2. Set your Supabase Project URL and Publishable (anon) Key inside `public/config.js`:

```js
window.UNSEEN_CONFIG = {
  SUPABASE_URL: "https://your-project-id.supabase.co",
  SUPABASE_PUBLISHABLE_KEY: "your-publishable-key"
};
```

> Never put a `service_role` or private secret key in browser code.

## Expected Supabase Table (`journey_feedback`)

- `Area` (text)
- `Time_of_travel` (text)
- `Mode_of_transport` (text)
- `Lighting_Condition` (text)
- `public_presence` (text)
- `comfort_score` (numeric / smallint)
- `Environment_concern` (text)
- `Behaviour_change` (text)
- `Additional_comments` (text — write-only from Share Feedback; never queried on public analytics views)
- `created_at` (timestamp)

## Running Locally

```bash
npm install
npm run dev
```

Open `http://localhost:3000` in your browser.

To create a production build:

```bash
npm run build
```
