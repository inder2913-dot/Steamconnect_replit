const { app, BrowserWindow, ipcMain, screen, desktopCapturer, systemPreferences } = require('electron');
const path = require('path');
const { io } = require('socket.io-client');
const robot = require('robotjs');
const { machineId } = require('node-machine-id');

// Security: Enable context isolation and disable node integration
process.env.ELECTRON_DISABLE_SECURITY_WARNINGS = 'true';

class RemoteAgent {
  constructor() {
    this.mainWindow = null;
    this.socket = null;
    this.isConnected = false;
    this.allowRemoteControl = false;
    this.screenStream = null;
    this.deviceInfo = {
      id: null,
      name: require('os').hostname(),
      platform: process.platform,
      version: require('os').release(),
      ip: this.getLocalIP()
    };
  }

  getLocalIP() {
    const interfaces = require('os').networkInterfaces();
    for (const name of Object.keys(interfaces)) {
      for (const net of interfaces[name]) {
        if (net.family === 'IPv4' && !net.internal) {
          return net.address;
        }
      }
    }
    return '127.0.0.1';
  }

  async initialize() {
    await app.whenReady();
    
    // Get unique machine ID
    this.deviceInfo.id = await machineId();
    
    this.createWindow();
    this.setupSocketConnection();
    this.setupScreenCapture();
    this.setupRemoteControl();
    
    // Request necessary permissions on macOS
    if (process.platform === 'darwin') {
      await this.requestMacPermissions();
    }
  }

  createWindow() {
    this.mainWindow = new BrowserWindow({
      width: 400,
      height: 600,
      webPreferences: {
        contextIsolation: true,
        enableRemoteModule: false,
        nodeIntegration: false,
        preload: path.join(__dirname, 'preload.js')
      },
      resizable: false,
      maximizable: false,
      icon: path.join(__dirname, '../assets/icon.png'),
      title: 'AugVue Remote Agent'
    });

    this.mainWindow.loadFile(path.join(__dirname, 'renderer.html'));
    
    // Remove menu bar in production
    if (!process.argv.includes('--dev')) {
      this.mainWindow.setMenuBarVisibility(false);
    }

    // Handle window close
    this.mainWindow.on('close', (event) => {
      if (this.isConnected) {
        event.preventDefault();
        this.mainWindow.hide();
      }
    });

    // System tray functionality
    this.setupSystemTray();
  }

  setupSystemTray() {
    const { Tray, Menu } = require('electron');
    
    this.tray = new Tray(path.join(__dirname, '../assets/tray-icon.png'));
    
    const contextMenu = Menu.buildFromTemplate([
      {
        label: 'Show AugVue Agent',
        click: () => {
          this.mainWindow.show();
          this.mainWindow.focus();
        }
      },
      {
        label: 'Connection Status',
        enabled: false,
        sublabel: this.isConnected ? 'Connected' : 'Disconnected'
      },
      { type: 'separator' },
      {
        label: 'Exit',
        click: () => {
          app.quit();
        }
      }
    ]);
    
    this.tray.setContextMenu(contextMenu);
    this.tray.setToolTip('AugVue Remote Agent');
  }

  setupSocketConnection() {
    // Connect to the main application server
    const serverUrl = process.env.AUGVUE_SERVER_URL || 'https://stream-connect-inder2913.replit.app';
    
    this.socket = io(serverUrl, {
      transports: ['websocket', 'polling']
    });

    this.socket.on('connect', () => {
      console.log('Connected to AugVue server');
      this.isConnected = true;
      this.updateUI();
      
      // Register device
      this.socket.emit('register-device', this.deviceInfo);
    });

    this.socket.on('disconnect', () => {
      console.log('Disconnected from AugVue server');
      this.isConnected = false;
      this.updateUI();
    });

    this.socket.on('remote-control-request', (data) => {
      this.handleRemoteControlRequest(data);
    });

    this.socket.on('mouse-event', (data) => {
      if (this.allowRemoteControl) {
        this.handleMouseEvent(data);
      }
    });

    this.socket.on('keyboard-event', (data) => {
      if (this.allowRemoteControl) {
        this.handleKeyboardEvent(data);
      }
    });

    this.socket.on('screen-capture-request', () => {
      this.captureScreen();
    });

    this.socket.on('file-transfer-request', (data) => {
      this.handleFileTransfer(data);
    });
  }

  async requestMacPermissions() {
    // Request screen recording permission
    const screenAccess = systemPreferences.getMediaAccessStatus('screen');
    if (screenAccess !== 'granted') {
      await systemPreferences.askForMediaAccess('screen');
    }

    // Request accessibility permission for remote control
    const accessibilityAccess = systemPreferences.isTrustedAccessibilityClient(false);
    if (!accessibilityAccess) {
      systemPreferences.isTrustedAccessibilityClient(true);
    }
  }

  setupScreenCapture() {
    ipcMain.on('start-screen-share', async () => {
      try {
        const sources = await desktopCapturer.getSources({
          types: ['screen'],
          thumbnailSize: { width: 1920, height: 1080 }
        });

        if (sources.length > 0) {
          const primarySource = sources[0];
          this.mainWindow.webContents.send('screen-sources', sources);
        }
      } catch (error) {
        console.error('Screen capture error:', error);
      }
    });
  }

  setupRemoteControl() {
    ipcMain.on('toggle-remote-control', (event, allow) => {
      this.allowRemoteControl = allow;
      this.updateUI();
      
      if (this.socket) {
        this.socket.emit('remote-control-status', {
          deviceId: this.deviceInfo.id,
          enabled: allow
        });
      }
    });
  }

  handleMouseEvent(data) {
    try {
      const { type, x, y, button, deltaX, deltaY } = data;
      
      switch (type) {
        case 'move':
          robot.moveMouse(x, y);
          break;
        case 'click':
          robot.mouseClick(button || 'left');
          break;
        case 'drag':
          robot.dragMouse(x, y);
          break;
        case 'scroll':
          robot.scrollMouse(deltaX || 0, deltaY || 0);
          break;
      }
    } catch (error) {
      console.error('Mouse event error:', error);
    }
  }

  handleKeyboardEvent(data) {
    try {
      const { type, key, modifiers } = data;
      
      if (type === 'keypress') {
        if (modifiers && modifiers.length > 0) {
          robot.keyTap(key, modifiers);
        } else {
          robot.keyTap(key);
        }
      } else if (type === 'type') {
        robot.typeString(key);
      }
    } catch (error) {
      console.error('Keyboard event error:', error);
    }
  }

  captureScreen() {
    try {
      const screenSize = screen.getPrimaryDisplay().workAreaSize;
      const screenshot = robot.screen.capture(0, 0, screenSize.width, screenSize.height);
      
      if (this.socket) {
        this.socket.emit('screen-data', {
          deviceId: this.deviceInfo.id,
          image: screenshot.image,
          width: screenSize.width,
          height: screenSize.height
        });
      }
    } catch (error) {
      console.error('Screen capture error:', error);
    }
  }

  handleFileTransfer(data) {
    const { dialog } = require('electron');
    const fs = require('fs');
    
    if (data.type === 'send') {
      // Agent wants to send a file to remote
      dialog.showOpenDialog(this.mainWindow, {
        properties: ['openFile']
      }).then(result => {
        if (!result.canceled && result.filePaths.length > 0) {
          const filePath = result.filePaths[0];
          const fileName = path.basename(filePath);
          const fileData = fs.readFileSync(filePath);
          
          this.socket.emit('file-data', {
            deviceId: this.deviceInfo.id,
            fileName,
            data: fileData.toString('base64')
          });
        }
      });
    } else if (data.type === 'receive') {
      // Agent is receiving a file
      dialog.showSaveDialog(this.mainWindow, {
        defaultPath: data.fileName
      }).then(result => {
        if (!result.canceled) {
          const fileData = Buffer.from(data.data, 'base64');
          fs.writeFileSync(result.filePath, fileData);
          
          this.mainWindow.webContents.send('file-received', {
            fileName: data.fileName,
            path: result.filePath
          });
        }
      });
    }
  }

  handleRemoteControlRequest(data) {
    const { dialog } = require('electron');
    
    dialog.showMessageBox(this.mainWindow, {
      type: 'question',
      buttons: ['Allow', 'Deny'],
      defaultId: 1,
      title: 'Remote Control Request',
      message: `Agent ${data.agentName} is requesting remote control of this device.`,
      detail: 'Do you want to allow remote control?'
    }).then(result => {
      const allow = result.response === 0;
      this.allowRemoteControl = allow;
      
      this.socket.emit('remote-control-response', {
        deviceId: this.deviceInfo.id,
        sessionId: data.sessionId,
        allowed: allow
      });
      
      this.updateUI();
    });
  }

  updateUI() {
    if (this.mainWindow) {
      this.mainWindow.webContents.send('status-update', {
        connected: this.isConnected,
        remoteControlEnabled: this.allowRemoteControl,
        deviceInfo: this.deviceInfo
      });
    }

    // Update system tray
    if (this.tray) {
      const contextMenu = this.tray.getContextMenu();
      contextMenu.items[1].sublabel = this.isConnected ? 'Connected' : 'Disconnected';
      this.tray.setContextMenu(contextMenu);
    }
  }
}

// Initialize the application
const remoteAgent = new RemoteAgent();

app.whenReady().then(() => {
  remoteAgent.initialize();
});

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') {
    app.quit();
  }
});

app.on('activate', () => {
  if (BrowserWindow.getAllWindows().length === 0) {
    remoteAgent.createWindow();
  }
});

// Handle app quit
app.on('before-quit', () => {
  if (remoteAgent.socket) {
    remoteAgent.socket.disconnect();
  }
});