// ============================================================
// INDUSTRIAL EXTRUDER HMI - Frontend Application
// ============================================================

// ============================================================
// CONFIGURATION & STATE MANAGEMENT
// ============================================================

const defaultConfig = {
  guidPosition: 50,
  motor1Speed: 3000,
  motor2Speed: 3000,
  motor3Speed: 3000,
  sensorAngleMin: 0,
  sensorAngleMax: 180,
  filamentDiameterMin: 1.65,
  filamentDiameterMax: 1.85,
  spoolerWidth: 80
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
  sensorAngleCurrent: 0,
  guidPositionCurrent: 50,
  filamentDiameterCurrent: 1.75
};

// Chart.js instance
let diameterChart = null;
const chartData = {
  labels: [],
  values: [],
  maxPoints: 120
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

  // Guide Position - Start Extrusion
  const extrusionGuideInput = document.getElementById('extrusionGuidePositionInput');
  const extrusionGuideSlider = document.getElementById('extrusionGuidePositionSlider');
  extrusionGuideInput.addEventListener('input', (e) => {
    const value = parseFloat(e.target.value) || 0;
    extrusionGuideSlider.value = value;
    extruderConfig.guidPosition = value;
  });
  extrusionGuideSlider.addEventListener('input', (e) => {
    const value = parseFloat(e.target.value);
    extrusionGuideInput.value = value;
    extruderConfig.guidPosition = value;
  });

  // Motor Speed Inputs and Sliders
  for (let motor = 1; motor <= 3; motor++) {
    const input = document.getElementById(`motor${motor}Input`);
    const slider = document.getElementById(`motor${motor}Slider`);
    const display = document.getElementById(`motor${motor}Display`);
    const motorKey = `motor${motor}Speed`;

    input.addEventListener('input', (e) => {
      const value = Math.max(0, Math.min(5000, parseFloat(e.target.value) || 0));
      slider.value = value;
      display.textContent = `${value} RPM`;
      extruderConfig[motorKey] = value;
    });

    slider.addEventListener('input', (e) => {
      const value = parseFloat(e.target.value);
      input.value = value;
      display.textContent = `${value} RPM`;
      extruderConfig[motorKey] = value;
    });
  }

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

  const sensorMaxInput = document.getElementById('sensorAngleMaxInput');
  const sensorMaxSlider = document.getElementById('sensorAngleMaxSlider');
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

  // Filament Tolerances
  document.getElementById('filamentDiameterMinInput').addEventListener('input', (e) => {
    extruderConfig.filamentDiameterMin = parseFloat(e.target.value) || 1.65;
    updateChartWarningBands();
  });

  document.getElementById('filamentDiameterMaxInput').addEventListener('input', (e) => {
    extruderConfig.filamentDiameterMax = parseFloat(e.target.value) || 1.85;
    updateChartWarningBands();
  });

  // Spooler Width
  document.getElementById('spoolerWidthInput').addEventListener('input', (e) => {
    extruderConfig.spoolerWidth = parseFloat(e.target.value) || 80;
  });

  // Extrusion Motor Speed Inputs
  document.getElementById('extrusionMotor1Input').addEventListener('input', (e) => {
    const value = Math.max(0, Math.min(5000, parseFloat(e.target.value) || 0));
    extruderConfig.motor1Speed = value;
  });

  document.getElementById('extrusionMotor2Input').addEventListener('input', (e) => {
    const value = Math.max(0, Math.min(5000, parseFloat(e.target.value) || 0));
    extruderConfig.motor2Speed = value;
  });

  // Configuration Management
  document.getElementById('saveProfileBtn').addEventListener('click', saveConfigProfile);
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
  document.getElementById('extrusionGuidePositionInput').value = extruderConfig.guidPosition;
  document.getElementById('extrusionGuidePositionSlider').value = extruderConfig.guidPosition;
  document.getElementById('extrusionMotor1Input').value = extruderConfig.motor1Speed;
  document.getElementById('extrusionMotor2Input').value = extruderConfig.motor2Speed;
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
        <button class="btn-load" onclick="loadConfigProfile('${name}')">Load</button>
        <button class="btn-delete" onclick="deleteConfigProfile('${name}')">Delete</button>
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

  for (let motor = 1; motor <= 3; motor++) {
    const input = document.getElementById(`motor${motor}Input`);
    const slider = document.getElementById(`motor${motor}Slider`);
    const display = document.getElementById(`motor${motor}Display`);
    const value = extruderConfig[`motor${motor}Speed`];
    input.value = value;
    slider.value = value;
    display.textContent = `${value} RPM`;
  }

  document.getElementById('sensorAngleMinInput').value = extruderConfig.sensorAngleMin;
  document.getElementById('sensorAngleMinSlider').value = extruderConfig.sensorAngleMin;
  document.getElementById('sensorAngleMaxInput').value = extruderConfig.sensorAngleMax;
  document.getElementById('sensorAngleMaxSlider').value = extruderConfig.sensorAngleMax;

  document.getElementById('filamentDiameterMinInput').value = extruderConfig.filamentDiameterMin;
  document.getElementById('filamentDiameterMaxInput').value = extruderConfig.filamentDiameterMax;
  document.getElementById('spoolerWidthInput').value = extruderConfig.spoolerWidth;
}

// ============================================================
// EXTRUSION CONTROL
// ============================================================

function toggleExtrusion() {
  simulationRunning = !simulationRunning;
  const btn = document.getElementById('startStopBtn');
  const indicator = document.getElementById('emergencyStopIndicator');

  if (simulationRunning) {
    simulationStartTime = Date.now();
    chartData.labels = [];
    chartData.values = [];
    btn.classList.remove('bg-emerald-600', 'hover:bg-emerald-700');
    btn.classList.add('bg-red-600', 'hover:bg-red-700');
    btn.querySelector('i').setAttribute('data-lucide', 'pause');
    btn.querySelector('span').textContent = 'Stop Extrusion';
    indicator.innerHTML =
      '<i data-lucide="alert-circle" class="w-4 h-4 text-emerald-400"></i><span class="text-xs font-semibold text-emerald-300">Running</span>';
    document.getElementById('quickStatStatus').textContent = 'Running';
    document.getElementById('quickStatStatus').classList.remove('text-emerald-400');
    document.getElementById('quickStatStatus').classList.add('text-emerald-400');
    lucide.createIcons();
  } else {
    btn.classList.add('bg-emerald-600', 'hover:bg-emerald-700');
    btn.classList.remove('bg-red-600', 'hover:bg-red-700');
    btn.querySelector('i').setAttribute('data-lucide', 'play');
    btn.querySelector('span').textContent = 'Start Extrusion';
    indicator.innerHTML =
      '<i data-lucide="alert-circle" class="w-4 h-4 text-slate-400"></i><span class="text-xs font-semibold text-slate-300">Ready</span>';
    document.getElementById('quickStatStatus').textContent = 'Idle';
    document.getElementById('quickStatStatus').classList.add('text-slate-400');
    document.getElementById('quickStatStatus').classList.remove('text-emerald-400');
    lucide.createIcons();
  }
}

function emergencyStop() {
  simulationRunning = false;
  simulationState.motor1Current = 0;
  simulationState.motor2Current = 0;
  simulationState.motor3Current = 0;
  const btn = document.getElementById('startStopBtn');
  btn.classList.add('bg-emerald-600', 'hover:bg-emerald-700');
  btn.classList.remove('bg-red-600', 'hover:bg-red-700');
  btn.querySelector('i').setAttribute('data-lucide', 'play');
  btn.querySelector('span').textContent = 'Start Extrusion';
  const indicator = document.getElementById('emergencyStopIndicator');
  indicator.innerHTML =
    '<i data-lucide="alert-circle" class="w-4 h-4 text-red-400"></i><span class="text-xs font-semibold text-red-300">Emergency Stop Activated</span>';
  setTimeout(() => {
    indicator.innerHTML =
      '<i data-lucide="alert-circle" class="w-4 h-4 text-slate-400"></i><span class="text-xs font-semibold text-slate-300">Ready</span>';
    lucide.createIcons();
  }, 2000);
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
      updateQuickStats();
    }
    requestAnimationFrame(update);
  }

  requestAnimationFrame(update);
}

function updateSimulation() {
  const elapsed = (Date.now() - simulationStartTime) / 1000;

  // Smooth motor speed ramp-up using easing function
  const easing = Math.min(elapsed / 3, 1); // 3 second ramp-up

  // Simulate smooth motor speed variations
  const motor1Target = extruderConfig.motor1Speed * easing;
  const motor2Target = extruderConfig.motor2Speed * easing;
  const motor3Target = extruderConfig.motor3Speed * easing;

  // Smooth interpolation (exponential smoothing)
  simulationState.motor1Current = lerp(simulationState.motor1Current, motor1Target, 0.1);
  simulationState.motor2Current = lerp(simulationState.motor2Current, motor2Target, 0.1);
  simulationState.motor3Current = lerp(simulationState.motor3Current, motor3Target, 0.1);

  // Simulate sensor angle variation
  const angleRange = extruderConfig.sensorAngleMax - extruderConfig.sensorAngleMin;
  simulationState.sensorAngleCurrent =
    extruderConfig.sensorAngleMin + angleRange * (0.5 + 0.3 * Math.sin(elapsed * 0.5));

  // Guide position with slight noise
  simulationState.guidPositionCurrent = extruderConfig.guidPosition + (Math.random() - 0.5) * 2;

  // Filament diameter with realistic noise fluctuation
  const baseDiameter =
    (extruderConfig.filamentDiameterMin + extruderConfig.filamentDiameterMax) / 2;
  const variation =
    (extruderConfig.filamentDiameterMax - extruderConfig.filamentDiameterMin) / 3;
  const noise =
    Math.sin(elapsed * 1.5) * 0.02 +
    Math.sin(elapsed * 0.7) * 0.015 +
    (Math.random() - 0.5) * 0.01 * easing;
  simulationState.filamentDiameterCurrent = baseDiameter + variation * Math.sin(elapsed * 0.3) + noise;

  // Clamp to realistic range
  simulationState.filamentDiameterCurrent = Math.max(
    1.6,
    Math.min(1.9, simulationState.filamentDiameterCurrent)
  );
}

function lerp(current, target, factor) {
  return current + (target - current) * factor;
}

function updateTelemetry() {
  document.getElementById('telemetryMotor1').textContent = Math.round(simulationState.motor1Current);
  document.getElementById('telemetryMotor2').textContent = Math.round(simulationState.motor2Current);
  document.getElementById('telemetryMotor3').textContent = Math.round(simulationState.motor3Current);
  document.getElementById('telemetrySensorAngle').textContent =
    Math.round(simulationState.sensorAngleCurrent * 10) / 10 + '°';
  document.getElementById('telemetryGuidePosition').textContent =
    Math.round(simulationState.guidPositionCurrent * 10) / 10;
  document.getElementById('telemetryFilamentDiameter').textContent =
    simulationState.filamentDiameterCurrent.toFixed(2);
}

function updateQuickStats() {
  const avgMotorSpeed = Math.round(
    (simulationState.motor1Current + simulationState.motor2Current + simulationState.motor3Current) /
      3
  );
  document.getElementById('quickStatMotorSpeed').textContent = avgMotorSpeed + ' RPM';
  document.getElementById('quickStatFilament').textContent =
    simulationState.filamentDiameterCurrent.toFixed(2) + ' mm';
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
