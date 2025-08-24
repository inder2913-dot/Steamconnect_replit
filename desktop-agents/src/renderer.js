// Desktop Agent UI Controller
class AgentUI {
    constructor() {
        this.isConnected = false;
        this.remoteControlEnabled = false;
        this.deviceInfo = {};
        
        this.init();
    }

    init() {
        // Get DOM elements
        this.connectionStatus = document.getElementById('connectionStatus');
        this.remoteControlStatus = document.getElementById('remoteControlStatus');
        this.deviceName = document.getElementById('deviceName');
        this.platform = document.getElementById('platform');
        this.deviceInfoEl = document.getElementById('deviceInfo');
        this.toggleRemoteControlBtn = document.getElementById('toggleRemoteControl');
        this.startScreenShareBtn = document.getElementById('startScreenShare');
        this.notification = document.getElementById('notification');

        // Set up event listeners
        this.setupEventListeners();
        
        // Load initial platform info
        this.loadPlatformInfo();
    }

    setupEventListeners() {
        // Remote control toggle
        this.toggleRemoteControlBtn.addEventListener('click', () => {
            this.toggleRemoteControl();
        });

        // Screen sharing
        this.startScreenShareBtn.addEventListener('click', () => {
            this.startScreenShare();
        });

        // Listen for status updates from main process
        window.electronAPI.onStatusUpdate((event, status) => {
            this.updateStatus(status);
        });

        // Listen for file received notifications
        window.electronAPI.onFileReceived((event, fileInfo) => {
            this.showNotification(`File received: ${fileInfo.fileName}`);
        });
    }

    loadPlatformInfo() {
        const platform = window.electronAPI.getPlatform();
        const version = window.electronAPI.getVersion();
        
        let platformName = 'Unknown';
        switch (platform) {
            case 'win32':
                platformName = 'Windows';
                break;
            case 'darwin':
                platformName = 'macOS';
                break;
            case 'linux':
                platformName = 'Linux';
                break;
        }
        
        this.platform.textContent = `${platformName} ${version}`;
    }

    updateStatus(status) {
        console.log('Status update:', status);
        
        this.isConnected = status.connected;
        this.remoteControlEnabled = status.remoteControlEnabled;
        this.deviceInfo = status.deviceInfo;

        // Update connection status
        if (this.isConnected) {
            this.connectionStatus.textContent = 'Connected';
            this.connectionStatus.className = 'status-badge badge-connected';
            this.connectionStatus.classList.remove('pulse');
        } else {
            this.connectionStatus.textContent = 'Connecting...';
            this.connectionStatus.className = 'status-badge badge-disconnected pulse';
        }

        // Update remote control status
        if (this.remoteControlEnabled) {
            this.remoteControlStatus.textContent = 'Enabled';
            this.remoteControlStatus.className = 'status-badge badge-enabled';
        } else {
            this.remoteControlStatus.textContent = 'Disabled';
            this.remoteControlStatus.className = 'status-badge badge-disabled';
        }

        // Update device info
        if (this.deviceInfo.name) {
            this.deviceName.textContent = this.deviceInfo.name;
        }

        // Update detailed device info
        if (this.deviceInfo.ip) {
            this.deviceInfoEl.innerHTML = `
                <strong>Device ID:</strong> ${this.deviceInfo.id || 'Generating...'}<br>
                <strong>IP Address:</strong> ${this.deviceInfo.ip}<br>
                <strong>Hostname:</strong> ${this.deviceInfo.name}<br>
                <strong>Platform:</strong> ${this.deviceInfo.platform}<br>
                <strong>Version:</strong> ${this.deviceInfo.version}
            `;
        }

        // Enable/disable buttons based on connection
        this.toggleRemoteControlBtn.disabled = !this.isConnected;
        this.startScreenShareBtn.disabled = !this.isConnected;

        // Update button text
        this.toggleRemoteControlBtn.textContent = this.remoteControlEnabled ? 
            'Disable Remote Control' : 'Enable Remote Control';
        
        this.toggleRemoteControlBtn.className = this.remoteControlEnabled ? 
            'btn btn-danger' : 'btn btn-primary';
    }

    toggleRemoteControl() {
        const newState = !this.remoteControlEnabled;
        window.electronAPI.toggleRemoteControl(newState);
        
        this.showNotification(
            newState ? 'Remote control enabled' : 'Remote control disabled'
        );
    }

    startScreenShare() {
        window.electronAPI.startScreenShare();
        this.showNotification('Screen sharing started');
    }

    showNotification(message) {
        this.notification.textContent = message;
        this.notification.classList.add('show');
        
        setTimeout(() => {
            this.notification.classList.remove('show');
        }, 3000);
    }
}

// Initialize the UI when DOM is loaded
document.addEventListener('DOMContentLoaded', () => {
    new AgentUI();
});

// Handle app lifecycle
window.addEventListener('beforeunload', () => {
    // Clean up event listeners
    window.electronAPI.removeAllListeners('status-update');
    window.electronAPI.removeAllListeners('file-received');
});