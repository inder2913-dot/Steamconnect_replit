# AugVue Remote Desktop Agent

Enterprise remote desktop control agent for Windows, macOS, and Linux platforms.

## Features

- **Full Desktop Control**: Complete mouse and keyboard control
- **Screen Streaming**: Real-time desktop sharing
- **File Transfer**: Secure file exchange between devices
- **Cross-Platform**: Native applications for all major operating systems
- **Enterprise Security**: End-to-end encryption and session logging
- **System Tray Integration**: Runs quietly in background
- **Permission-Based Access**: User controls when remote access is allowed

## Installation

### Windows (10/11)
1. Download `AugVue-Remote-Agent-Setup.exe`
2. Run as administrator
3. Follow installation wizard
4. Agent starts automatically and appears in system tray

### macOS (12+)
1. Download `AugVue-Remote-Agent.dmg`
2. Open DMG and drag app to Applications folder
3. Grant necessary permissions:
   - Screen Recording
   - Accessibility
   - Network connections
4. Launch from Applications or Launchpad

### Linux (Ubuntu/Debian/RHEL)
1. Download `AugVue-Remote-Agent.AppImage`
2. Make executable: `chmod +x AugVue-Remote-Agent.AppImage`
3. Run: `./AugVue-Remote-Agent.AppImage`
4. For system-wide installation, move to `/opt/augvue/`

## Development

### Prerequisites
- Node.js 18+
- Python (for native modules)
- Platform-specific build tools:
  - **Windows**: Visual Studio Build Tools
  - **macOS**: Xcode Command Line Tools
  - **Linux**: build-essential

### Setup
```bash
cd desktop-agents
npm install
```

### Development Mode
```bash
npm run dev
```

### Build for Distribution
```bash
# All platforms
npm run build

# Specific platforms
npm run build:windows
npm run build:mac  
npm run build:linux
```

## Configuration

### Environment Variables
- `AUGVUE_SERVER_URL`: Server endpoint (default: production URL)
- `AUGVUE_DEBUG`: Enable debug logging
- `AUGVUE_AUTO_START`: Auto-start with system

### Server Connection
Agent connects to the main AugVue application server automatically. No manual configuration required for end users.

## Security

### Permissions
- **Screen Recording**: Required for desktop sharing
- **Accessibility**: Required for remote mouse/keyboard control
- **Network**: Required for server communication
- **File System**: Required for file transfer (user-prompted only)

### Data Protection
- All communications encrypted with AES-256
- No persistent storage of session data
- User must explicitly allow each remote control session
- Agent can be disabled/uninstalled at any time

## Troubleshooting

### Connection Issues
1. Check firewall settings
2. Verify server URL is accessible
3. Ensure agent has network permissions

### Permission Issues
#### macOS
- Go to System Preferences > Security & Privacy > Privacy
- Add AugVue Remote Agent to Screen Recording and Accessibility

#### Windows
- Run as administrator if control features don't work
- Check Windows Defender exceptions

#### Linux
- Ensure X11/Wayland compatibility
- Check display manager permissions

### Performance
- Close unnecessary applications during sessions
- Use wired connection for best performance
- Adjust screen resolution if bandwidth is limited

## Support

For technical support, contact your IT administrator or visit the AugVue documentation portal.

---
© 2025 Hexaware Technologies - Enterprise Remote Support Solution