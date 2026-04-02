<template>
  <div class="bridge-page">
    <!-- Page Header -->
    <div class="page-header">
      <div class="header-content">
        <div class="header-text">
          <h1 class="page-title">
            <span class="gradient-text">Bridge</span>
          </h1>
          <p class="page-subtitle">Remote control and session management</p>
        </div>
        <div class="header-status">
          <div class="status-badge" :class="connectionStatus">
            <span class="status-dot"></span>
            <span>{{ connectionStatus === 'connected' ? 'Connected' : connectionStatus === 'connecting' ? 'Connecting...' : 'Disconnected' }}</span>
          </div>
        </div>
      </div>
    </div>

    <!-- Main Bridge Interface -->
    <div class="bridge-interface">
      <!-- QR Code Section -->
      <div class="qr-section glass">
        <div class="section-header">
          <div class="section-title">
            <Icon icon="qrCode" :size="18" />
            <span>Connect from Mobile</span>
          </div>
        </div>
        <div class="qr-container">
          <div class="qr-code">
            <!-- Simulated QR Code Pattern -->
            <div class="qr-pattern">
              <div v-for="row in 25" :key="row" class="qr-row">
                <div
                  v-for="col in 25"
                  :key="col"
                  class="qr-cell"
                  :class="{ filled: isQRFilled(row, col) }"
                ></div>
              </div>
            </div>
          </div>
          <div class="qr-instructions">
            <p>Scan with your mobile device to connect</p>
            <span class="qr-url">{{ bridgeUrl }}</span>
          </div>
        </div>
        <div class="qr-actions">
          <button class="action-btn" @click="copyUrl">
            <Icon icon="copy" :size="14" />
            <span>Copy URL</span>
          </button>
          <button class="action-btn" @click="regenerateQR">
            <Icon icon="refresh" :size="14" />
            <span>Regenerate</span>
          </button>
          <button class="action-btn primary" @click="downloadQR">
            <Icon icon="download" :size="14" />
            <span>Download</span>
          </button>
        </div>
      </div>

      <!-- Connection Details -->
      <div class="connection-details glass">
        <div class="section-header">
          <div class="section-title">
            <Icon icon="wifi" :size="18" />
            <span>Connection Status</span>
          </div>
          <button class="toggle-btn" :class="{ active: bridgeActive }" @click="toggleBridge">
            <span class="toggle-slider"></span>
          </button>
        </div>

        <div class="connection-info">
          <div class="info-row">
            <span class="info-label">Bridge ID</span>
            <span class="info-value mono">{{ bridgeId }}</span>
          </div>
          <div class="info-row">
            <span class="info-label">Environment</span>
            <span class="info-value">{{ environment }}</span>
          </div>
          <div class="info-row">
            <span class="info-label">Protocol</span>
            <span class="info-value">{{ protocol }}</span>
          </div>
          <div class="info-row">
            <span class="info-label">Latency</span>
            <span class="info-value" :class="latencyClass">{{ latency }}ms</span>
          </div>
          <div class="info-row">
            <span class="info-label">Uptime</span>
            <span class="info-value">{{ uptime }}</span>
          </div>
        </div>

        <div class="connection-stats">
          <div class="stat-item">
            <div class="stat-value">{{ activeSessions }}</div>
            <div class="stat-label">Active Sessions</div>
          </div>
          <div class="stat-item">
            <div class="stat-value">{{ totalConnections }}</div>
            <div class="stat-label">Total Connections</div>
          </div>
          <div class="stat-item">
            <div class="stat-value">{{ messagesExchanged }}</div>
            <div class="stat-label">Messages</div>
          </div>
        </div>
      </div>
    </div>

    <!-- Active Sessions -->
    <div class="sessions-section">
      <div class="section-header">
        <div class="section-title">
          <Icon icon="users" :size="18" />
          <span>Active Sessions</span>
          <span class="badge">{{ sessions.length }}</span>
        </div>
        <button class="section-action" @click="refreshSessions">
          <Icon icon="refresh" :size="14" />
          <span>Refresh</span>
        </button>
      </div>

      <div v-if="sessions.length === 0" class="empty-sessions glass">
        <Icon icon="wifiOff" :size="40" />
        <p>No active sessions</p>
        <span>Start the bridge to accept connections</span>
      </div>

      <div v-else class="sessions-grid">
        <div
          v-for="(session, index) in sessions"
          :key="session.id"
          class="session-card glass"
          :style="{ '--index': index }"
        >
          <div class="session-header">
            <div class="session-avatar" :style="{ background: session.color }">
              {{ session.client.charAt(0) }}
            </div>
            <div class="session-info">
              <span class="session-client">{{ session.client }}</span>
              <span class="session-device">{{ session.device }}</span>
            </div>
            <div class="session-status" :class="session.status">
              <span class="status-dot"></span>
            </div>
          </div>

          <div class="session-details">
            <div class="detail-row">
              <Icon icon="clock" :size="12" />
              <span>Connected {{ session.connectedAt }}</span>
            </div>
            <div class="detail-row">
              <Icon icon="activity" :size="12" />
              <span>{{ session.activity }}</span>
            </div>
          </div>

          <div class="session-actions">
            <button class="session-action" @click="viewSession(session)">
              <Icon icon="eye" :size="14" />
              <span>View</span>
            </button>
            <button class="session-action danger" @click="disconnectSession(session)">
              <Icon icon="close" :size="14" />
              <span>Disconnect</span>
            </button>
          </div>
        </div>
      </div>
    </div>

    <!-- Info Cards -->
    <div class="info-grid">
      <div class="info-card glass">
        <div class="info-icon shield">
          <Icon icon="shieldCheck" :size="24" />
        </div>
        <h3>Secure Connection</h3>
        <p>All communications are encrypted end-to-end with TLS 1.3</p>
      </div>
      <div class="info-card glass">
        <div class="info-icon zap">
          <Icon icon="zap" :size="24" />
        </div>
        <h3>Session Spawning</h3>
        <p>Spawn up to 4 concurrent sessions from remote clients</p>
      </div>
      <div class="info-card glass">
        <div class="info-icon eye">
          <Icon icon="eye" :size="24" />
        </div>
        <h3>Activity Tracking</h3>
        <p>Monitor session activity and connection health in real-time</p>
      </div>
      <div class="info-card glass">
        <div class="info-icon terminal">
          <Icon icon="terminal" :size="24" />
        </div>
        <h3>Tool Execution</h3>
        <p>Execute tools and commands remotely with approval workflow</p>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import { ref, computed } from 'vue'
import Icon from '../components/ui/Icon.vue'

interface Session {
  id: string
  client: string
  device: string
  status: 'active' | 'idle'
  color: string
  connectedAt: string
  activity: string
}

// State
const bridgeActive = ref(true)
const connectionStatus = ref<'connected' | 'connecting' | 'disconnected'>('connected')

// Data
const bridgeUrl = ref('https://mroute.io/bridge/x7k9m2p4')
const bridgeId = ref('bridge-x7k9m2p4')
const environment = ref('production')
const protocol = ref('wss://')
const latency = ref(23)
const uptime = ref('3d 7h 42m')
const activeSessions = ref(2)
const totalConnections = ref(47)
const messagesExchanged = ref(12834)

const sessions: Session[] = [
  {
    id: '1',
    client: 'Claude Desktop',
    device: 'macOS - Safari',
    status: 'active',
    color: '#06b6d4',
    connectedAt: '5 min ago',
    activity: 'Executing task',
  },
  {
    id: '2',
    client: 'Mobile App',
    device: 'iOS - Chrome',
    status: 'idle',
    color: '#ec4899',
    connectedAt: '12 min ago',
    activity: 'Idle',
  },
]

// Computed
const latencyClass = computed(() => {
  if (latency.value < 50) return 'good'
  if (latency.value < 100) return 'medium'
  return 'poor'
})

// QR Code pattern generation
function isQRFilled(row: number, col: number): boolean {
  // Generate a pseudo-random but deterministic pattern
  const seed = row * 25 + col
  const patterns = [
    // Position detection patterns (corners)
    (row < 7 && col < 7) ||
    (row < 7 && col >= 18) ||
    (row >= 18 && col < 7),
  ]

  // Random data
  const hash = Math.sin(seed * 9999) * 10000
  patterns.push(hash - Math.floor(hash) > 0.5)

  return patterns.some(p => p)
}

// Methods
function toggleBridge() {
  bridgeActive.value = !bridgeActive.value
  connectionStatus.value = bridgeActive.value ? 'connected' : 'disconnected'
}

function copyUrl() {
  navigator.clipboard.writeText(bridgeUrl.value)
}

function regenerateQR() {
  console.log('Regenerating QR code...')
}

function downloadQR() {
  console.log('Downloading QR code...')
}

function refreshSessions() {
  console.log('Refreshing sessions...')
}

function viewSession(session: Session) {
  console.log('Viewing session:', session.id)
}

function disconnectSession(session: Session) {
  console.log('Disconnecting session:', session.id)
}

definePageMeta({
  layout: 'default',
})
</script>

<style scoped>
.bridge-page {
  max-width: 1200px;
  margin: 0 auto;
  padding: 24px;
  min-height: 100vh;
  background: #0a0a0f;
  color: white;
}

@keyframes fadeIn {
  from { opacity: 0; }
  to { opacity: 1; }
}

@keyframes slideUp {
  from { opacity: 0; transform: translateY(20px); }
  to { opacity: 1; transform: translateY(0); }
}

@keyframes shimmer {
  0% { background-position: -200% 0; }
  100% { background-position: 200% 0; }
}

@keyframes pulse {
  0%, 100% { opacity: 1; }
  50% { opacity: 0.5; }
}

.glass {
  background: rgba(17, 17, 25, 0.6);
  backdrop-filter: blur(12px);
  -webkit-backdrop-filter: blur(12px);
  border: 1px solid rgba(255, 255, 255, 0.08);
}

.gradient-text {
  background: linear-gradient(135deg, #06b6d4 0%, #3b82f6 50%, #06b6d4 100%);
  background-size: 200% auto;
  -webkit-background-clip: text;
  -webkit-text-fill-color: transparent;
  background-clip: text;
  animation: shimmer 8s linear infinite;
}

/* Page Header */
.page-header {
  margin-bottom: 32px;
  animation: fadeIn 0.6s ease-out, slideUp 0.6s ease-out;
}

.header-content {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 24px;
}

.header-text {
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.page-title {
  font-size: 36px;
  font-weight: 700;
  letter-spacing: -0.03em;
  margin: 0;
  line-height: 1.1;
}

.page-subtitle {
  font-size: 14px;
  color: #a1a1aa;
  margin: 0;
}

.status-badge {
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 8px 16px;
  border-radius: 20px;
  font-size: 13px;
  font-weight: 500;
}

.status-badge.connected {
  color: #10b981;
  background: rgba(16, 185, 129, 0.1);
  border: 1px solid rgba(16, 185, 129, 0.2);
}

.status-badge.connecting {
  color: #f59e0b;
  background: rgba(245, 158, 11, 0.1);
  border: 1px solid rgba(245, 158, 11, 0.2);
}

.status-badge.disconnected {
  color: #ef4444;
  background: rgba(239, 68, 68, 0.1);
  border: 1px solid rgba(239, 68, 68, 0.2);
}

.status-badge .status-dot {
  width: 8px;
  height: 8px;
  border-radius: 50%;
  background: currentColor;
}

.status-badge.connecting .status-dot {
  animation: pulse 1.5s ease-in-out infinite;
}

/* Bridge Interface */
.bridge-interface {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 24px;
  margin-bottom: 32px;
}

/* QR Section */
.qr-section {
  padding: 24px;
  border-radius: 20px;
  animation: fadeIn 0.5s ease-out 0.1s both, slideUp 0.5s ease-out 0.1s both;
}

.section-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  margin-bottom: 20px;
}

.section-title {
  display: flex;
  align-items: center;
  gap: 10px;
  font-size: 16px;
  font-weight: 600;
  color: white;
}

.qr-container {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 20px;
  margin-bottom: 20px;
}

.qr-code {
  padding: 20px;
  border-radius: 16px;
  background: white;
}

.qr-pattern {
  display: flex;
  flex-direction: column;
  gap: 2px;
}

.qr-row {
  display: flex;
  gap: 2px;
}

.qr-cell {
  width: 8px;
  height: 8px;
  border-radius: 1px;
  background: white;
}

.qr-cell.filled {
  background: #0a0a0f;
}

.qr-instructions {
  text-align: center;
}

.qr-instructions p {
  font-size: 14px;
  color: #a1a1aa;
  margin: 0 0 8px 0;
}

.qr-url {
  font-size: 12px;
  color: #06b6d4;
  font-family: monospace;
  word-break: break-all;
}

.qr-actions {
  display: flex;
  gap: 8px;
}

.action-btn {
  display: flex;
  align-items: center;
  gap: 6px;
  padding: 8px 14px;
  border-radius: 8px;
  font-size: 13px;
  font-weight: 500;
  color: #a1a1aa;
  background: transparent;
  border: 1px solid rgba(255, 255, 255, 0.08);
  cursor: pointer;
  transition: all 0.2s ease;
  flex: 1;
  justify-content: center;
}

.action-btn:hover {
  color: white;
  border-color: rgba(6, 182, 212, 0.3);
  background: rgba(6, 182, 212, 0.05);
}

.action-btn.primary {
  color: white;
  background: linear-gradient(135deg, rgba(6, 182, 212, 0.2) 0%, rgba(59, 130, 246, 0.2) 100%);
  border-color: rgba(6, 182, 212, 0.4);
}

.action-btn.primary:hover {
  background: linear-gradient(135deg, rgba(6, 182, 212, 0.3) 0%, rgba(59, 130, 246, 0.3) 100%);
}

/* Connection Details */
.connection-details {
  padding: 24px;
  border-radius: 20px;
  animation: fadeIn 0.5s ease-out 0.2s both, slideUp 0.5s ease-out 0.2s both;
}

.toggle-btn {
  position: relative;
  width: 48px;
  height: 24px;
  border-radius: 12px;
  background: rgba(255, 255, 255, 0.1);
  border: none;
  cursor: pointer;
  padding: 0;
  transition: all 0.3s ease;
}

.toggle-btn.active {
  background: rgba(6, 182, 212, 0.5);
}

.toggle-slider {
  position: absolute;
  top: 3px;
  left: 3px;
  width: 18px;
  height: 18px;
  border-radius: 50%;
  background: white;
  transition: transform 0.3s ease;
}

.toggle-btn.active .toggle-slider {
  transform: translateX(24px);
}

.connection-info {
  display: flex;
  flex-direction: column;
  gap: 12px;
  margin-bottom: 24px;
}

.info-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 10px 0;
  border-bottom: 1px solid rgba(255, 255, 255, 0.04);
}

.info-label {
  font-size: 13px;
  color: #71717a;
}

.info-value {
  font-size: 13px;
  color: white;
  font-weight: 500;
}

.info-value.mono {
  font-family: 'JetBrains Mono', monospace;
}

.info-value.good {
  color: #10b981;
}

.info-value.medium {
  color: #f59e0b;
}

.info-value.poor {
  color: #ef4444;
}

.connection-stats {
  display: grid;
  grid-template-columns: repeat(3, 1fr);
  gap: 16px;
  padding-top: 16px;
  border-top: 1px solid rgba(255, 255, 255, 0.06);
}

.stat-item {
  text-align: center;
}

.stat-item .stat-value {
  font-size: 24px;
  font-weight: 700;
  color: white;
}

.stat-item .stat-label {
  font-size: 11px;
  color: #71717a;
  text-transform: uppercase;
  letter-spacing: 0.05em;
  margin-top: 4px;
}

/* Sessions Section */
.sessions-section {
  margin-bottom: 32px;
  animation: fadeIn 0.5s ease-out 0.3s both;
}

.badge {
  display: flex;
  align-items: center;
  justify-content: center;
  min-width: 24px;
  height: 24px;
  padding: 0 8px;
  border-radius: 12px;
  font-size: 12px;
  font-weight: 600;
  color: #0a0a0f;
  background: #06b6d4;
}

.section-action {
  display: flex;
  align-items: center;
  gap: 6px;
  padding: 8px 14px;
  border-radius: 8px;
  font-size: 13px;
  font-weight: 500;
  color: #a1a1aa;
  background: transparent;
  border: 1px solid rgba(255, 255, 255, 0.08);
  cursor: pointer;
  transition: all 0.2s ease;
}

.section-action:hover {
  color: white;
  border-color: rgba(6, 182, 212, 0.3);
  background: rgba(6, 182, 212, 0.05);
}

.empty-sessions {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 12px;
  padding: 48px;
  border-radius: 16px;
  color: #52525b;
}

.empty-sessions p {
  font-size: 16px;
  color: #71717a;
  margin: 0;
}

.empty-sessions span {
  font-size: 13px;
}

.sessions-grid {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(300px, 1fr));
  gap: 16px;
}

.session-card {
  padding: 20px;
  border-radius: 16px;
  animation: fadeIn 0.4s ease-out calc(var(--index) * 0.1s) both;
}

.session-header {
  display: flex;
  align-items: center;
  gap: 12px;
  margin-bottom: 16px;
}

.session-avatar {
  width: 44px;
  height: 44px;
  border-radius: 12px;
  display: flex;
  align-items: center;
  justify-content: center;
  font-size: 16px;
  font-weight: 600;
  color: white;
}

.session-info {
  flex: 1;
  display: flex;
  flex-direction: column;
}

.session-client {
  font-size: 14px;
  font-weight: 600;
  color: white;
}

.session-device {
  font-size: 12px;
  color: #71717a;
}

.session-status {
  display: flex;
  align-items: center;
  padding: 4px 10px;
  border-radius: 12px;
}

.session-status.active {
  color: #10b981;
  background: rgba(16, 185, 129, 0.1);
}

.session-status.idle {
  color: #f59e0b;
  background: rgba(245, 158, 11, 0.1);
}

.session-status .status-dot {
  width: 8px;
  height: 8px;
  border-radius: 50%;
  background: currentColor;
}

.session-details {
  display: flex;
  flex-direction: column;
  gap: 8px;
  margin-bottom: 16px;
  padding: 12px;
  background: rgba(0, 0, 0, 0.2);
  border-radius: 10px;
}

.detail-row {
  display: flex;
  align-items: center;
  gap: 8px;
  font-size: 12px;
  color: #71717a;
}

.session-actions {
  display: flex;
  gap: 8px;
}

.session-action {
  display: flex;
  align-items: center;
  gap: 6px;
  padding: 8px 14px;
  border-radius: 8px;
  font-size: 13px;
  font-weight: 500;
  color: #a1a1aa;
  background: transparent;
  border: 1px solid rgba(255, 255, 255, 0.08);
  cursor: pointer;
  transition: all 0.2s ease;
  flex: 1;
  justify-content: center;
}

.session-action:hover {
  color: white;
  border-color: rgba(6, 182, 212, 0.3);
  background: rgba(6, 182, 212, 0.05);
}

.session-action.danger:hover {
  color: #ef4444;
  border-color: rgba(239, 68, 68, 0.3);
  background: rgba(239, 68, 68, 0.05);
}

/* Info Grid */
.info-grid {
  display: grid;
  grid-template-columns: repeat(4, 1fr);
  gap: 16px;
  animation: fadeIn 0.5s ease-out 0.4s both;
}

.info-card {
  padding: 24px;
  border-radius: 16px;
  text-align: center;
  transition: all 0.3s ease;
}

.info-card:hover {
  transform: translateY(-4px);
  border-color: rgba(6, 182, 212, 0.2);
}

.info-icon {
  display: flex;
  align-items: center;
  justify-content: center;
  width: 48px;
  height: 48px;
  border-radius: 14px;
  margin: 0 auto 16px auto;
  color: white;
}

.info-icon.shield {
  background: linear-gradient(135deg, rgba(16, 185, 129, 0.2) 0%, rgba(16, 185, 129, 0.05) 100%);
}

.info-icon.zap {
  background: linear-gradient(135deg, rgba(245, 158, 11, 0.2) 0%, rgba(245, 158, 11, 0.05) 100%);
}

.info-icon.eye {
  background: linear-gradient(135deg, rgba(59, 130, 246, 0.2) 0%, rgba(59, 130, 246, 0.05) 100%);
}

.info-icon.terminal {
  background: linear-gradient(135deg, rgba(139, 92, 246, 0.2) 0%, rgba(139, 92, 246, 0.05) 100%);
}

.info-card h3 {
  font-size: 15px;
  font-weight: 600;
  color: white;
  margin: 0 0 8px 0;
}

.info-card p {
  font-size: 13px;
  color: #71717a;
  line-height: 1.5;
  margin: 0;
}

/* Responsive */
@media (max-width: 1024px) {
  .bridge-interface {
    grid-template-columns: 1fr;
  }

  .info-grid {
    grid-template-columns: repeat(2, 1fr);
  }
}

@media (max-width: 768px) {
  .info-grid {
    grid-template-columns: 1fr;
  }

  .sessions-grid {
    grid-template-columns: 1fr;
  }
}
</style>
