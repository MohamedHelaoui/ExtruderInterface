// ============================================================
// INDUSTRIAL EXTRUDER HMI - Frontend Application
// ============================================================

// ============================================================
// CONFIGURATION & STATE MANAGEMENT
// ============================================================

// Marquardt changes 

const defaultConfig = {
  guidPosition: 0,
  motor1Speed: 2500,
  motor2Speed: 1250,
  motor3Speed: 2500,
  sensorAngleMin: 0,
  sensorAngleMax: 360,
  filamentDiameterMin: 1.65,
  filamentDiameterMax: 1.85,
  spoolerWidth: 45
};

let extruderConfig = { ...defaultConfig };
let simulationRunning = false;
let simulationStartTime = 0;
let systemStartTime = 0;
let lastUpdateTime = 0;

// Simulation state (read-only telemetry)
const simulationState = {
  motor1Current: 0,
  motor2Current: 0,
  motor3Current: 0,
  sensorAngleCurrent: 90,
  guidPositionCurrent: 0,
  filamentDiameterCurrent: 1.75
};

// Chart.js instance
let diameterChart = null;
const chartData = {
  labels: [],
  values: [],
  maxPoints: 100
};

// ============================================================
// INITIALIZATION
// ============================================================

document.addEventListener('DOMContentLoaded', () => {
  initializeApp();
});

function initializeApp() {
  systemStartTime = Date.now();
  loadConfigFromStorage();
  syncCloudProfiles();
  initializeEventListeners();
  initializeLucideIcons();
  initializeChart();
  updateUIFromState();
  startUptimeCounter();
  startSimulationLoop();
}

// ============================================================
// UI EVENT LISTENERS
// ============================================================

function initializeEventListeners() {
  // Navigation
  document.getElementById('navInitialParams').addEventListener('click', () => switchView('initial'));
  document.getElementById('navStartExtrusion').addEventListener('click', () => switchView('extrusion'));

  // Guide Position - Initial Parameters
  const guideInput = document.getElementById('guidePositionInput');
  const guideSlider = document.getElementById('guidePositionSlider');
  const guideDecrementBtn = document.getElementById('guidePositionDecrement');
  const guideIncrementBtn = document.getElementById('guidePositionIncrement');

  guideDecrementBtn.addEventListener('click', () => {
    const value = Math.max(-100, parseFloat(guideInput.value) - 0.1);
    guideInput.value = value.toFixed(1);
    guideInput.dispatchEvent(new Event('input'));
  });

  guideIncrementBtn.addEventListener('click', () => {
    const value = Math.min(100, parseFloat(guideInput.value) + 0.1);
    guideInput.value = value.toFixed(1);
    guideInput.dispatchEvent(new Event('input'));
  });

  
  guideInput.addEventListener('input', (e) => {
    const value = parseFloat(e.target.value) || 0;
    guideSlider.value = value;
    extruderConfig.guidPosition = value;
  });
  guideSlider.addEventListener('input', (e) => {
    const value = parseFloat(e.target.value);
    guideInput.value = value;
    extruderConfig.guidPosition = value;
  });

  const motor1Input = document.getElementById('motor1Input');
  const motor1Slider = document.getElementById('motor1Slider');
  motor1Input.addEventListener('input', (e) => {
    const value = Math.max(0, Math.min(5000, parseFloat(e.target.value) || 0));
    motor1Slider.value = value;
    extruderConfig.motor1Speed = value;
  });
  motor1Slider.addEventListener('input', (e) => {
    const value = parseFloat(e.target.value);
    motor1Input.value = value;
    extruderConfig.motor1Speed = value;
  });
  const motor3Input = document.getElementById('motor3Input');
  const motor3Slider = document.getElementById('motor3Slider');
  motor3Input.addEventListener('input', (e) => {
    const value = Math.max(0, Math.min(5000, parseFloat(e.target.value) || 0));
    motor3Slider.value = value;
    extruderConfig.motor3Speed = value;
  });
  motor3Slider.addEventListener('input', (e) => {
    const value = parseFloat(e.target.value);
    motor3Input.value = value;
    extruderConfig.motor3Speed = value;
  });

  // Motor Increment/Decrement Buttons
  document.querySelectorAll('.motor-decrement').forEach(btn => {
    btn.addEventListener('click', () => {
      const motor = btn.dataset.motor;
      const input = document.getElementById(`motor${motor}Input`);
      const value = Math.max(0, parseFloat(input.value) - 10);
      input.value = value;
      input.dispatchEvent(new Event('input'));
    });
  });

  document.querySelectorAll('.motor-increment').forEach(btn => {
    btn.addEventListener('click', () => {
      const motor = btn.dataset.motor;
      const input = document.getElementById(`motor${motor}Input`);
      const value = Math.min(5000, parseFloat(input.value) + 10);
      input.value = value;
      input.dispatchEvent(new Event('input'));
    });
  });

  // Sensor Angles
  const sensorMinInput = document.getElementById('sensorAngleMinInput');
  const sensorMinSlider = document.getElementById('sensorAngleMinSlider');
  const sensorAngleMinDecrementBtn = document.getElementById('sensorAngleMinDecrement');
  const sensorAngleMinIncrementBtn = document.getElementById('sensorAngleMinIncrement');


  sensorMinInput.addEventListener('input', (e) => {
    const value = parseFloat(e.target.value) || 0;
    sensorMinSlider.value = value;
    extruderConfig.sensorAngleMin = value;
  });
  sensorMinSlider.addEventListener('input', (e) => {
    const value = parseFloat(e.target.value);
    sensorMinInput.value = value;
    extruderConfig.sensorAngleMin = value;
  });

  sensorAngleMinDecrementBtn.addEventListener('click', () => {
    const value = Math.max(0, parseFloat(sensorMinInput.value) - 1);
    sensorMinInput.value = value;
    sensorMinInput.dispatchEvent(new Event('input'));
  });

  sensorAngleMinIncrementBtn.addEventListener('click', () => {
    const value = Math.min(360, parseFloat(sensorMinInput.value) + 1);
    sensorMinInput.value = value;
    sensorMinInput.dispatchEvent(new Event('input'));
  });

  const sensorMaxInput = document.getElementById('sensorAngleMaxInput');
  const sensorMaxSlider = document.getElementById('sensorAngleMaxSlider');
  const sensorAngleMaxDecrementBtn = document.getElementById('sensorAngleMaxDecrement');
  const sensorAngleMaxIncrementBtn = document.getElementById('sensorAngleMaxIncrement');

  sensorMaxInput.addEventListener('input', (e) => {
    const value = parseFloat(e.target.value) || 0;
    sensorMaxSlider.value = value;
    extruderConfig.sensorAngleMax = value;
  });
  sensorMaxSlider.addEventListener('input', (e) => {
    const value = parseFloat(e.target.value);
    sensorMaxInput.value = value;
    extruderConfig.sensorAngleMax = value;
  });

  sensorAngleMaxDecrementBtn.addEventListener('click', () => {
    const value = Math.max(0, parseFloat(sensorMaxInput.value) - 1);
    sensorMaxInput.value = value;
    sensorMaxInput.dispatchEvent(new Event('input'));
  });

  sensorAngleMaxIncrementBtn.addEventListener('click', () => {
    const value = Math.min(360, parseFloat(sensorMaxInput.value) + 1);
    sensorMaxInput.value = value;
    sensorMaxInput.dispatchEvent(new Event('input'));
  });

  // Filament Tolerances
  const filamentDiameterMinInput = document.getElementById('filamentDiameterMinInput');
  const filamentDiameterMaxInput = document.getElementById('filamentDiameterMaxInput');
  const filamentDiameterMinSlider = document.getElementById('filamentDiameterMinSlider');
  const filamentDiameterMaxSlider = document.getElementById('filamentDiameterMaxSlider');
  const filamentDiameterMinDecrementBtn = document.getElementById('filamentDiameterMinDecrement');
  const filamentDiameterMinIncrementBtn = document.getElementById('filamentDiameterMinIncrement');
  const filamentDiameterMaxDecrementBtn = document.getElementById('filamentDiameterMaxDecrement');
  const filamentDiameterMaxIncrementBtn = document.getElementById('filamentDiameterMaxIncrement');

  filamentDiameterMinInput.addEventListener('input', (e) => {
    const value = parseFloat(e.target.value) || 1.65;
    filamentDiameterMinSlider.value = value;
    extruderConfig.filamentDiameterMin = value;
    updateChartWarningBands();
  });

  filamentDiameterMaxInput.addEventListener('input', (e) => {
    const value = parseFloat(e.target.value) || 1.85;
    filamentDiameterMaxSlider.value = value;
    extruderConfig.filamentDiameterMax = value;
    updateChartWarningBands();
  });

  filamentDiameterMinSlider.addEventListener('input', (e) => {
    const value = parseFloat(e.target.value);
    filamentDiameterMinInput.value = value;
    extruderConfig.filamentDiameterMin = value;
    updateChartWarningBands();
  });

  filamentDiameterMaxSlider.addEventListener('input', (e) => {
    const value = parseFloat(e.target.value);
    filamentDiameterMaxInput.value = value;
    extruderConfig.filamentDiameterMax = value;
    updateChartWarningBands();
  });

  filamentDiameterMinDecrementBtn.addEventListener('click', () => {
    const value = Math.max(1.60, parseFloat(filamentDiameterMinInput.value) - 0.01);
    filamentDiameterMinInput.value = value;
    filamentDiameterMinInput.dispatchEvent(new Event('input'));
  });

  filamentDiameterMinIncrementBtn.addEventListener('click', () => {
    const value = Math.min(1.75, parseFloat(filamentDiameterMinInput.value) + 0.01);
    filamentDiameterMinInput.value = value;
    filamentDiameterMinInput.dispatchEvent(new Event('input'));
  });

  filamentDiameterMaxDecrementBtn.addEventListener('click', () => {
    const value = Math.max(1.75, parseFloat(filamentDiameterMaxInput.value) - 0.01);
    filamentDiameterMaxInput.value = value;
    filamentDiameterMaxInput.dispatchEvent(new Event('input'));
  });

  filamentDiameterMaxIncrementBtn.addEventListener('click', () => {
    const value = Math.min(1.90, parseFloat(filamentDiameterMaxInput.value) + 0.01);
    filamentDiameterMaxInput.value = value;
    filamentDiameterMaxInput.dispatchEvent(new Event('input'));
  });

  // Spooler Width
  const spoolerWidthInput = document.getElementById('spoolerWidthInput');
  const spoolerWidthSlider = document.getElementById('spoolerWidthSlider');
  const spoolerWidthDecrementBtn = document.getElementById('spoolerWidthDecrement');
  const spoolerWidthIncrementBtn = document.getElementById('spoolerWidthIncrement');
  spoolerWidthInput.addEventListener('input', (e) => {
    extruderConfig.spoolerWidth = parseFloat(e.target.value) || 80;
  });

  spoolerWidthSlider.addEventListener('input', (e) => {
    const value = parseFloat(e.target.value);
    spoolerWidthInput.value = value;
    extruderConfig.spoolerWidth = value;
  });

  spoolerWidthDecrementBtn.addEventListener('click', () => {
    const value = Math.max(30, parseFloat(spoolerWidthInput.value) - 1);
    spoolerWidthInput.value = value;
    spoolerWidthSlider.value = value;
    spoolerWidthInput.dispatchEvent(new Event('input'));
  });

  spoolerWidthIncrementBtn.addEventListener('click', () => {
    const value = Math.min(100, parseFloat(spoolerWidthInput.value) + 1);
    spoolerWidthInput.value = value;
    spoolerWidthSlider.value = value;
    spoolerWidthInput.dispatchEvent(new Event('input'));
  });

  const extrusionMotor1Input = document.getElementById('extrusionMotor1Input');
  const extrusionMotor1Slider = document.getElementById('extrusionMotor1Slider');
  const extrusionMotor3Input = document.getElementById('extrusionMotor3Input');
  const extrusionMotor3Slider = document.getElementById('extrusionMotor3Slider');

  // Extrusion Motor Speed Inputs
  extrusionMotor1Input.addEventListener('input', (e) => {
    const value = Math.max(0, Math.min(5000, parseFloat(e.target.value) || 0));
    extrusionMotor1Slider.value = value;
    extruderConfig.motor1Speed = value;
  });

  extrusionMotor3Input.addEventListener('input', (e) => {
    const value = Math.max(0, Math.min(5000, parseFloat(e.target.value) || 0));
    extrusionMotor3Slider.value = value;
    extruderConfig.motor3Speed = value;
  });

  extrusionMotor1Slider.addEventListener('input', (e) => {
    const value = Math.max(0, Math.min(5000, parseFloat(e.target.value) || 0));
    extrusionMotor1Input.value = value;
    extruderConfig.motor1Speed = value;
  });

  extrusionMotor3Slider.addEventListener('input', (e) => {
    const value = Math.max(0, Math.min(5000, parseFloat(e.target.value) || 0));
    extrusionMotor3Input.value = value;
    extruderConfig.motor3Speed = value;
  });

  const extrusionMotor1DecrementBtn = document.getElementById('extrusionMotor1Decrement');
  const extrusionMotor1IncrementBtn = document.getElementById('extrusionMotor1Increment');
  const extrusionMotor3DecrementBtn = document.getElementById('extrusionMotor3Decrement');
  const extrusionMotor3IncrementBtn = document.getElementById('extrusionMotor3Increment');

  extrusionMotor1DecrementBtn.addEventListener('click', () => {
    const value = Math.max(0, parseFloat(extrusionMotor1Input.value) - 10);
    extrusionMotor1Input.value = value;
    extrusionMotor1Input.dispatchEvent(new Event('input'));
    extrusionMotor1Slider.value = value;
    extruderConfig.motor1Speed = value;
  });

  extrusionMotor1IncrementBtn.addEventListener('click', () => {
    const value = Math.min(5000, parseFloat(extrusionMotor1Input.value) + 10);
    extrusionMotor1Input.value = value;
    extrusionMotor1Input.dispatchEvent(new Event('input'));
    extrusionMotor1Slider.value = value;
    extruderConfig.motor1Speed = value;
  });

  extrusionMotor3DecrementBtn.addEventListener('click', () => {
    const value = Math.max(0, parseFloat(extrusionMotor3Input.value) - 10);
    extrusionMotor3Input.value = value;
    extrusionMotor3Input.dispatchEvent(new Event('input'));
    extrusionMotor3Slider.value = value;
    extruderConfig.motor3Speed = value;
  });

  extrusionMotor3IncrementBtn.addEventListener('click', () => {
    const value = Math.min(5000, parseFloat(extrusionMotor3Input.value) + 10);
    extrusionMotor3Input.value = value;
    extrusionMotor3Input.dispatchEvent(new Event('input'));
    extrusionMotor3Slider.value = value;
    extruderConfig.motor3Speed = value;
  });


  // Configuration Management
  document.getElementById('saveProfileBtn').addEventListener('click', saveConfigProfile);
  document.getElementById('saveCloudProfileBtn').addEventListener('click', saveCloudProfile);
  document.getElementById('syncCloudProfilesBtn').addEventListener('click', syncCloudProfiles);
  document.getElementById('resetConfigBtn').addEventListener('click', resetToDefaults);

  // Extrusion Control
  document.getElementById('startStopBtn').addEventListener('click', toggleExtrusion);
  document.getElementById('emergencyStopBtn').addEventListener('click', emergencyStop);
}

// ============================================================
// VIEW SWITCHING
// ============================================================

function switchView(view) {
  const initialView = document.getElementById('viewInitialParams');
  const extrusionView = document.getElementById('viewStartExtrusion');
  const navInitial = document.getElementById('navInitialParams');
  const navExtrusion = document.getElementById('navStartExtrusion');

  if (view === 'initial') {
    initialView.classList.remove('hidden');
    extrusionView.classList.add('hidden');
    navInitial.classList.add('active');
    navExtrusion.classList.remove('active');
  } else if (view === 'extrusion') {
    initialView.classList.add('hidden');
    extrusionView.classList.remove('hidden');
    navInitial.classList.remove('active');
    navExtrusion.classList.add('active');
    updateExtrusionViewFromConfig();
  }
}

function updateExtrusionViewFromConfig() {
  
  document.getElementById('extrusionMotor1Input').value = extruderConfig.motor1Speed;
  document.getElementById('extrusionMotor3Input').value = extruderConfig.motor3Speed;
}

// ============================================================
// CONFIGURATION PERSISTENCE
// ============================================================

function saveConfigProfile() {
  const profileName = document.getElementById('profileNameInput').value.trim();
  if (!profileName) {
    alert('Please enter a profile name');
    return;
  }

  const profiles = JSON.parse(localStorage.getItem('extruderProfiles') || '{}');
  profiles[profileName] = { ...extruderConfig };
  localStorage.setItem('extruderProfiles', JSON.stringify(profiles));
  document.getElementById('profileNameInput').value = '';
  updateProfilesList();
}

function loadConfigProfile(profileName) {
  const profiles = JSON.parse(localStorage.getItem('extruderProfiles') || '{}');
  if (profiles[profileName]) {
    extruderConfig = { ...profiles[profileName] };
    updateUIFromState();
    updateProfilesList();
  }
}

function deleteConfigProfile(profileName) {
  if (!confirm(`Delete profile "${profileName}"?`)) return;
  const profiles = JSON.parse(localStorage.getItem('extruderProfiles') || '{}');
  delete profiles[profileName];
  localStorage.setItem('extruderProfiles', JSON.stringify(profiles));
  updateProfilesList();
}

function updateProfilesList() {
  const profilesList = document.getElementById('profilesList');
  const profiles = JSON.parse(localStorage.getItem('extruderProfiles') || '{}');
  const profileNames = Object.keys(profiles);

  if (profileNames.length === 0) {
    profilesList.innerHTML = '<p class="text-xs text-slate-400">No saved profiles yet</p>';
    return;
  }

  profilesList.innerHTML = profileNames
    .map(
      (name) => `
    <div class="profile-item">
      <span class="text-sm font-medium">${name}</span>
      <div class="flex gap-1">
        <button class="btn-load" onclick="loadConfigProfile(${JSON.stringify(name)})">Load</button>
        <button class="btn-delete" onclick="deleteConfigProfile(${JSON.stringify(name)})">Delete</button>
      </div>
    </div>
  `
    )
    .join('');
}

function updateCloudProfilesList(cloudProfiles) {
  const remoteProfilesList = document.getElementById('remoteProfilesList');

  if (!Array.isArray(cloudProfiles) || cloudProfiles.length === 0) {
    remoteProfilesList.innerHTML = '<p class="text-xs text-slate-400">No cloud profiles found. Click "Refresh Cloud Profiles".</p>';
    return;
  }

  remoteProfilesList.innerHTML = cloudProfiles
    .map(
      (profile) => `
    <div class="profile-item">
      <div class="flex items-center justify-between gap-3">
        <div>
          <div class="text-sm font-medium text-slate-100">${profile.name}</div>
          <div class="text-xs text-slate-400">Updated: ${new Date(profile.updated_at).toLocaleString()}</div>
        </div>
        <div class="flex gap-1">
          <button class="btn-load" onclick="loadCloudProfile(${JSON.stringify(profile.name)})">Load</button>
          <button class="btn-delete" onclick="deleteCloudProfile(${JSON.stringify(profile.name)})">Delete</button>
        </div>
      </div>
    </div>
  `
    )
    .join('');
}

function loadConfigFromStorage() {
  const profiles = JSON.parse(localStorage.getItem('extruderProfiles') || '{}');
  updateProfilesList();
}

async function saveCloudProfile() {
  const profileName = document.getElementById('profileNameInput').value.trim();
  if (!profileName) {
    alert('Please enter a profile name');
    return;
  }

  try {
    const response = await fetch('/api/profiles', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name: profileName, config: extruderConfig })
    });

    const result = await response.json();
    if (!response.ok) {
      throw new Error(result.error || 'Failed to save cloud profile');
    }

    document.getElementById('profileNameInput').value = '';
    await syncCloudProfiles();
    alert(`Cloud profile "${profileName}" saved successfully.`);
  } catch (error) {
    console.error(error);
    alert(`Unable to save cloud profile: ${error.message}`);
  }
}

async function syncCloudProfiles() {
  try {
    const response = await fetch('/api/profiles');
    const result = await response.json();
    if (!response.ok) {
      throw new Error(result.error || 'Failed to load cloud profiles');
    }

    updateCloudProfilesList(result.profiles || []);
  } catch (error) {
    console.error(error);
    const remoteProfilesList = document.getElementById('remoteProfilesList');
    remoteProfilesList.innerHTML = `<p class="text-xs text-rose-400">Cloud profiles unavailable: ${error.message}</p>`;
  }
}

async function loadCloudProfile(profileName) {
  try {
    const response = await fetch(`/api/profiles/${encodeURIComponent(profileName)}`);
    const result = await response.json();
    if (!response.ok) {
      throw new Error(result.error || 'Failed to load cloud profile');
    }

    if (result.profile && result.profile.config) {
      extruderConfig = { ...result.profile.config };
      updateUIFromState();
      alert(`Loaded cloud profile "${profileName}".`);
    } else {
      throw new Error('Profile data not found');
    }
  } catch (error) {
    console.error(error);
    alert(`Unable to load cloud profile: ${error.message}`);
  }
}

async function deleteCloudProfile(profileName) {
  if (!confirm('Delete this cloud profile?')) return;

  try {
    const response = await fetch(`/api/profiles/${encodeURIComponent(profileName)}`, {
      method: 'DELETE'
    });
    const result = await response.json();
    if (!response.ok) {
      throw new Error(result.error || 'Failed to delete cloud profile');
    }

    await syncCloudProfiles();
  } catch (error) {
    console.error(error);
    alert(`Unable to delete cloud profile: ${error.message}`);
  }
}

function resetToDefaults() {
  if (!confirm('Reset all parameters to factory defaults?')) return;
  extruderConfig = { ...defaultConfig };
  updateUIFromState();
  if (diameterChart) {
    chartData.labels = [];
    chartData.values = [];
    diameterChart.data.labels = [];
    diameterChart.data.datasets[0].data = [];
    diameterChart.data.datasets[1].data = [];
    diameterChart.update();
  }
}

function updateUIFromState() {
  document.getElementById('guidePositionInput').value = extruderConfig.guidPosition;
  document.getElementById('guidePositionSlider').value = extruderConfig.guidPosition;

  const motor1input = document.getElementById('motor1Input');
  const motor1slider = document.getElementById('motor1Slider');
  motor1input.value = extruderConfig.motor1Speed;
  motor1slider.value = extruderConfig.motor1Speed;
  const motor3input = document.getElementById('motor3Input');
  const motor3slider = document.getElementById('motor3Slider');
  motor3input.value = extruderConfig.motor3Speed;
  motor3slider.value = extruderConfig.motor3Speed;
 
  document.getElementById('sensorAngleMinInput').value = extruderConfig.sensorAngleMin;
  document.getElementById('sensorAngleMinSlider').value = extruderConfig.sensorAngleMin;
  document.getElementById('sensorAngleMaxInput').value = extruderConfig.sensorAngleMax;
  document.getElementById('sensorAngleMaxSlider').value = extruderConfig.sensorAngleMax;

  document.getElementById('filamentDiameterMinInput').value = extruderConfig.filamentDiameterMin;
  document.getElementById('filamentDiameterMinSlider').value = extruderConfig.filamentDiameterMin;
  document.getElementById('filamentDiameterMaxInput').value = extruderConfig.filamentDiameterMax;
  document.getElementById('filamentDiameterMaxSlider').value = extruderConfig.filamentDiameterMax;
  document.getElementById('spoolerWidthInput').value = extruderConfig.spoolerWidth;
  document.getElementById('spoolerWidthSlider').value = extruderConfig.spoolerWidth;
}

// ============================================================
// EXTRUSION CONTROL
// ============================================================

function toggleExtrusion() {
  simulationRunning = true;
  const StartStopBtn = document.getElementById('startStopBtn');
  const EmergencyStopBtn = document.getElementById('emergencyStopBtn');
  StartStopBtn.classList.add('hidden');
  EmergencyStopBtn.classList.remove('hidden');
  const indicator = document.getElementById('emergencyStopIndicator');
  simulationStartTime = Date.now();
  chartData.labels = [];
  chartData.values = [];
  indicator.innerHTML =
    '<i data-lucide="alert-circle" class="w-4 h-4 text-emerald-400"></i><span class="text-xs font-semibold text-emerald-300">Running</span>';
  lucide.createIcons();
  } 
function emergencyStop() {
  simulationRunning = false;
  simulationState.motor1Current = 0;
  simulationState.motor2Current = 0;
  simulationState.motor3Current = 0;
  const StartStopBtn = document.getElementById('startStopBtn');
  const EmergencyStopBtn = document.getElementById('emergencyStopBtn');

  StartStopBtn.classList.remove('hidden');
  EmergencyStopBtn.classList.add('hidden');
  
  const indicator = document.getElementById('emergencyStopIndicator');
  indicator.innerHTML =
    '<i data-lucide="alert-circle" class="w-4 h-4 text-red-400"></i><span class="text-xs font-semibold text-red-300">Stop Activated</span>';
  setTimeout(() => {
    indicator.innerHTML =
      '<i data-lucide="alert-circle" class="w-4 h-4 text-slate-400"></i><span class="text-xs font-semibold text-slate-300">Ready</span>';
    lucide.createIcons();
  }, 5000);
  document.getElementById('quickStatStatus').textContent = 'Stopped';
  document.getElementById('quickStatStatus').classList.remove('text-emerald-400');
  document.getElementById('quickStatStatus').classList.add('text-red-400');
  lucide.createIcons();
}

// ============================================================
// SIMULATION ENGINE
// ============================================================

function startSimulationLoop() {
  let lastUpdateTime = Date.now();
  const updateInterval = 100; // Update every 100ms

  function update() {
    const now = Date.now();
    if (simulationRunning && now - lastUpdateTime >= updateInterval) {
      lastUpdateTime = now;
      updateSimulation();
      updateTelemetry();
      updateChart();
    }
    requestAnimationFrame(update);
  }

  requestAnimationFrame(update);
}

function updateSimulation() {
  // Simulate motor currents based on speeds
  simulationState.motor1Current = extruderConfig.motor1Speed;
  simulationState.motor2Current = extruderConfig.motor3Speed/2;
  simulationState.motor3Current = extruderConfig.motor3Speed;
  simulationState.sensorAngleCurrent = (extruderConfig.sensorAngleMin + extruderConfig.sensorAngleMax) / 2;
  simulationState.filamentDiameterCurrent = Math.random() * (extruderConfig.filamentDiameterMax - extruderConfig.filamentDiameterMin) + extruderConfig.filamentDiameterMin;

}



function updateTelemetry() {
  document.getElementById('telemetryMotor1').textContent = Math.round(simulationState.motor1Current);
  document.getElementById('telemetryMotor2').textContent = Math.round(simulationState.motor2Current);
  document.getElementById('telemetryMotor3').textContent = Math.round(simulationState.motor3Current);
  document.getElementById('telemetrySensorAngle').textContent =
    simulationState.sensorAngleCurrent + '°';
  document.getElementById('telemetryGuidePosition').textContent =
    simulationState.guidPositionCurrent ;
  document.getElementById('telemetryFilamentDiameter').textContent =
    simulationState.filamentDiameterCurrent.toFixed(2);
}


// ============================================================
// CHARTING
// ============================================================

function initializeChart() {
  const ctx = document.getElementById('diameterChart').getContext('2d');

  diameterChart = new Chart(ctx, {
    type: 'line',
    data: {
      labels: [],
      datasets: [
        {
          label: 'Filament Diameter',
          data: [],
          borderColor: '#ef4444',
          backgroundColor: 'rgba(239, 68, 68, 0.1)',
          borderWidth: 2,
          fill: true,
          pointRadius: 0,
          pointHoverRadius: 6,
          tension: 0.3,
          spanGaps: true
        },
        {
          label: 'Min Threshold',
          data: [],
          borderColor: '#f59e0b',
          borderWidth: 1,
          borderDash: [5, 5],
          pointRadius: 0,
          fill: false
        },
        {
          label: 'Max Threshold',
          data: [],
          borderColor: '#f59e0b',
          borderWidth: 1,
          borderDash: [5, 5],
          pointRadius: 0,
          fill: false
        }
      ]
    },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      interaction: {
        mode: 'index',
        intersect: false
      },
      plugins: {
        legend: {
          labels: {
            color: '#cbd5e1',
            font: {
              size: 12
            }
          }
        }
      },
      scales: {
        y: {
          min: 1.6,
          max: 1.9,
          grid: {
            color: 'rgba(71, 85, 105, 0.2)',
            drawBorder: false
          },
          ticks: {
            color: '#cbd5e1',
            stepSize: 0.05
          },
          title: {
            display: true,
            text: 'Diameter (mm)',
            color: '#cbd5e1'
          }
        },
        x: {
          grid: {
            display: false,
            drawBorder: false
          },
          ticks: {
            color: '#cbd5e1'
          },
          title: {
            display: true,
            text: 'Time (s)',
            color: '#cbd5e1'
          }
        }
      }
    }
  });

  updateChartWarningBands();
}

function updateChart() {
  if (!diameterChart) return;

  const elapsed = Math.round((Date.now() - simulationStartTime) / 1000);
  const currentLabel = elapsed.toString();

  chartData.labels.push(currentLabel);
  chartData.values.push(simulationState.filamentDiameterCurrent);

  if (chartData.labels.length > chartData.maxPoints) {
    chartData.labels.shift();
    chartData.values.shift();
  }

  const minThreshold = Array(chartData.values.length).fill(extruderConfig.filamentDiameterMin);
  const maxThreshold = Array(chartData.values.length).fill(extruderConfig.filamentDiameterMax);

  diameterChart.data.labels = chartData.labels;
  diameterChart.data.datasets[0].data = chartData.values;
  diameterChart.data.datasets[1].data = minThreshold;
  diameterChart.data.datasets[2].data = maxThreshold;
  diameterChart.options.scales.x.ticks.display = false;
  diameterChart.update('none');
}

function updateChartWarningBands() {
  if (!diameterChart) return;
  diameterChart.options.scales.y.min = Math.max(1.5, extruderConfig.filamentDiameterMin - 0.1);
  diameterChart.options.scales.y.max = Math.min(2.0, extruderConfig.filamentDiameterMax + 0.1);
  diameterChart.update();
}

// ============================================================
// SYSTEM UPTIME
// ============================================================

function startUptimeCounter() {
  setInterval(() => {
    const uptime = Math.floor((Date.now() - systemStartTime) / 1000);
    const hours = Math.floor(uptime / 3600);
    const minutes = Math.floor((uptime % 3600) / 60);
    const seconds = uptime % 60;

    let uptimeStr = '';
    if (hours > 0) uptimeStr += `${hours}h `;
    if (minutes > 0 || hours > 0) uptimeStr += `${minutes}m `;
    uptimeStr += `${seconds}s`;

    document.getElementById('uptimeDisplay').textContent = `Uptime: ${uptimeStr}`;
  }, 1000);
}

// ============================================================
// LUCIDE ICONS
// ============================================================

function initializeLucideIcons() {
  lucide.createIcons();
}

// Make functions globally accessible for onclick handlers
window.loadConfigProfile = loadConfigProfile;
window.deleteConfigProfile = deleteConfigProfile;
