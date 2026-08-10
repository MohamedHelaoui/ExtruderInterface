# Industrial Extruder HMI - Setup Guide

A professional industrial Human-Machine Interface (HMI) web application for controlling and monitoring a filament extruder machine.

## Prerequisites

- **Node.js** (v14 or higher) - [Download](https://nodejs.org/)
- **npm** (comes with Node.js)

## Installation & Setup

### Step 1: Navigate to Project Directory

```bash
cd extruder-hmi
```

### Step 2: Install Dependencies

```bash
npm install
```

This installs the Express.js server and all required dependencies.

### Step 3: Start the Application

```bash
npm start
```

You should see:

```
╔════════════════════════════════════════════╗
║   INDUSTRIAL EXTRUDER HMI                  ║
║   Server running on http://localhost:3000  ║
╚════════════════════════════════════════════╝
```

### Step 4: Open in Browser

Navigate to **http://localhost:3000** in your web browser (Chrome, Firefox, Safari, or Edge recommended).

## Features Overview

### 📋 Initial Parameters View

Configure all machine parameters:

- **Guide Position** - Interactive slider with numerical input (0-100 mm)
- **Motor Speeds** - Three independent motors (0-5000 RPM each)
  - Precision buttons for ±10 RPM increments
  - Real-time display of current values
- **Sensor Angles** - Min/Max angle configuration (0-180°)
- **Filament Tolerances** - Min/Max diameter thresholds (mm)
- **Spooler Width** - Configurable spool width (mm)
- **Configuration Profiles** - Save/Load/Delete profiles to localStorage

### 🚀 Start Extrusion View

Real-time monitoring and control during extrusion:

- **Extrusion Control** - Start/Stop toggle with visual feedback
- **Emergency Stop** - Instantly halt all operations
- **Live Telemetry Dashboard** - Real-time display of:
  - Motor speeds (RPM)
  - Sensor angle (degrees)
  - Guide position (mm)
  - Filament diameter (mm)
- **Real-Time Chart** - Filament diameter vs. time graph with warning bands
- **Dynamic Parameter Adjustment** - Modify settings while running

## User Interface Design

### Color Scheme

- **Primary**: Slate/Zinc (#0f172a, #1e293b) - Dark industrial theme
- **Active**: Emerald Green (#10b981) - Running/Active status
- **Warning**: Amber/Orange (#f59e0b) - Warnings
- **Error**: Red (#dc2626) - Emergency/Stop
- **Info**: Cyan/Blue (#06b6d4) - Metrics and data

### Components

- **Sliders** - Smooth gradient design with hover effects
- **Input Fields** - Dark themed with cyan focus ring
- **Cards** - Glassmorphic effect with backdrop blur
- **Icons** - Lucide Icons for visual clarity
- **Chart** - Chart.js with dark theme styling

## Technical Stack

- **Backend**: Node.js + Express.js (port 3000)
- **Frontend**: HTML5, Vanilla JavaScript (no frameworks)
- **Styling**: Tailwind CSS (CDN)
- **Icons**: Lucide Icons (CDN)
- **Charting**: Chart.js (CDN)
- **State Management**: Client-side JavaScript object
- **Persistence**: Browser localStorage

## Supabase Integration

To use the cloud profile database with Supabase:

1. Create a Supabase project.
2. Add a `profiles` table with this schema:
   - `id` = `bigint` (identity, primary key)
   - `name` = `text` (unique, not null)
   - `config` = `jsonb` (not null)
   - `created_at` = `timestamp with time zone` (default `now()`)
   - `updated_at` = `timestamp with time zone` (default `now()`)
3. Add environment variables in Vercel:
   - `SUPABASE_URL`
   - `SUPABASE_SERVICE_ROLE_KEY`
   - or `SUPABASE_ANON_KEY` for simple access (not recommended for production)
4. Deploy to Vercel.

## File Structure

```
extruder-hmi/
├── package.json              # Node.js dependencies & scripts
├── README.md                 # Project documentation
├── server.js                 # Local server startup
├── vercel.json               # Vercel routing configuration
├── api/                      # Serverless API handlers
│   └── index.js              # Express API entrypoint
├── lib/                      # Shared server-side utilities
│   └── supabase.js           # Supabase client wrapper
├── Interface/                # Frontend static app files
│   ├── index.html            # Main HTML layout
│   ├── app.js                # Frontend logic & simulation
│   └── styles.css            # Custom styling
└── .env.example             # Local environment variable example
```

## Simulation Engine

The application includes a built-in simulation engine for testing:

- **Motor Speeds**: Smooth ramp-up over 3 seconds with realistic variations
- **Filament Diameter**: Simulated with combined sine waves and noise patterns
- **Sensor Angle**: Oscillating within configured range
- **Guide Position**: Realistic micro-vibrations

All values update at 100ms intervals for smooth real-time display.

## Configuration Profiles

Save and load complete machine configurations:

1. Enter a profile name (e.g., "Standard 1.75mm")
2. Click **Save Profile**
3. Profiles are stored in browser's localStorage
4. Load profiles instantly or delete when no longer needed
5. Reset to factory defaults at any time

## Keyboard Shortcuts

- Motor speed increment/decrement buttons use ±10 RPM steps
- All inputs sync automatically with their corresponding sliders
- Direct numeric input supported for all parameters

## Browser Compatibility

- ✅ Chrome/Chromium (recommended)
- ✅ Firefox
- ✅ Safari
- ✅ Edge
- ⚠️ Internet Explorer (not supported)

## Performance Notes

- Optimized for screens 1920x1080 or larger
- Responsive design supports tablets (tested on iPad)
- Real-time updates at 100ms intervals
- Chart displays up to 120 data points (2 minutes at 1Hz)
- Smooth animations using CSS transitions

## Troubleshooting

### Port 3000 Already in Use

If port 3000 is already occupied, you can change it in `server.js`:

```javascript
const PORT = 3001; // Change to any available port
```

### Icons Not Displaying

Ensure you have an active internet connection for CDN resources:
- Tailwind CSS CDN
- Lucide Icons CDN
- Chart.js CDN

### Console Errors

Clear your browser cache (Ctrl+Shift+Delete) and refresh the page.

### Profiles Not Saving

Ensure localStorage is enabled in your browser settings. Private/Incognito mode may not persist data.

## Development

To modify the application:

1. Edit `public/index.html` for layout changes
2. Edit `public/app.js` for logic and simulation parameters
3. Edit `public/styles.css` for styling customizations
4. Edit `server.js` for backend modifications
5. Restart the server after changes (`npm start`)

## Future Enhancements

Potential features for future versions:
- Real hardware sensor integration via WebSocket
- Data logging and export (CSV/JSON)
- Advanced analytics and trend analysis
- Multi-user collaboration
- Mobile app version
- Dark/Light theme toggle
- Internationalization (i18n)

## License

MIT License - Free for commercial and personal use

## Support

For issues or questions, refer to the inline code comments throughout the project files.

---

**Enjoy your Industrial Extruder HMI! 🚀**
