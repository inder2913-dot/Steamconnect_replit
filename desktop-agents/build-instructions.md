# Build Instructions for AugVue Desktop Agent

## Development Setup

### 1. Install Dependencies
```bash
cd desktop-agents
npm install
```

### 2. Platform-Specific Requirements

#### Windows
- Install Visual Studio Build Tools 2019+
- Install Python 3.8+
- Install Windows SDK

#### macOS
- Install Xcode Command Line Tools: `xcode-select --install`
- Install Python 3.8+
- Sign up for Apple Developer Account (for code signing)

#### Linux
- Install build essentials: `sudo apt-get install build-essential`
- Install Python 3.8+
- Install required libraries:
  ```bash
  sudo apt-get install libxtst6 libxrandr2 libasound2-dev libpangocairo-1.0-0 libatk1.0-0 libcairo-gobject2 libgtk-3-0 libgdk-pixbuf2.0-0
  ```

### 3. Native Module Dependencies
Some features require native modules:
- `robotjs`: For mouse/keyboard control
- `node-screenshots`: For screen capture
- `node-machine-id`: For unique device identification

These are automatically built during `npm install`.

## Building for Distribution

### Development Build
```bash
npm run dev
```
This starts the application in development mode with debugging enabled.

### Production Builds

#### Build All Platforms
```bash
npm run build:all
```

#### Platform-Specific Builds
```bash
# Windows executable
npm run build:windows

# macOS application bundle
npm run build:mac

# Linux AppImage
npm run build:linux
```

### Output Files
Built applications are saved in the `dist/` directory:
- **Windows**: `AugVue Remote Agent Setup.exe`
- **macOS**: `AugVue Remote Agent.dmg`
- **Linux**: `AugVue Remote Agent.AppImage`

## Code Signing (Production)

### Windows
1. Obtain code signing certificate
2. Configure `build.win.certificateFile` in package.json
3. Set password in environment: `CSC_KEY_PASSWORD`

### macOS
1. Join Apple Developer Program
2. Create Developer ID Application certificate
3. Configure signing in build settings
4. Notarize the application for Gatekeeper

### Linux
Linux builds don't require code signing but can be signed with GPG for integrity verification.

## Electron Builder Configuration

The build configuration is in `package.json` under the `build` section:

```json
{
  "build": {
    "appId": "com.hexaware.augvue.remote-agent",
    "productName": "AugVue Remote Agent",
    "directories": {
      "output": "dist"
    },
    "files": [
      "src/**/*",
      "assets/**/*",
      "node_modules/**/*"
    ]
  }
}
```

## Testing Builds

### Local Testing
1. Build for your current platform
2. Install the generated package
3. Test all features:
   - Connection to server
   - Screen sharing
   - Remote control (with second device)
   - File transfer
   - System tray functionality

### Cross-Platform Testing
Use virtual machines or physical devices to test on different platforms:
- Windows 10/11
- macOS 12+ (Monterey, Ventura, Sonoma)
- Ubuntu 20.04/22.04
- CentOS/RHEL 8+

## Deployment

### Manual Distribution
1. Upload built packages to secure download location
2. Provide installation instructions to users
3. Configure server whitelist for agent connections

### Enterprise Deployment
1. Use Microsoft SCCM, Jamf, or similar for automated deployment
2. Pre-configure connection settings via registry/plist/config files
3. Set up group policies for permissions and security

### Auto-Updates
The agent includes `electron-updater` for automatic updates:
1. Host update manifests on secure server
2. Configure update check intervals
3. Implement staged rollouts for safety

## Security Considerations

### Development
- Keep dependencies updated
- Use secure coding practices
- Implement proper error handling
- Validate all user inputs

### Distribution
- Sign all executables
- Use HTTPS for downloads
- Provide checksums for verification
- Document security requirements

### Runtime
- Request minimal permissions
- Encrypt all communications
- Log security events
- Allow user control over access

## Performance Optimization

### Build Size
- Use `electron-builder` compression
- Exclude unnecessary files
- Optimize assets and icons

### Runtime Performance
- Minimize main process work
- Use worker processes for heavy tasks
- Implement efficient screen capture
- Optimize network protocols

## Troubleshooting Build Issues

### Native Module Failures
```bash
# Rebuild native modules
npm rebuild

# Clear cache
npm cache clean --force
rm -rf node_modules
npm install
```

### Python/Build Tool Issues
- Ensure correct Python version (3.8-3.11)
- Install platform build tools
- Set environment variables if needed

### Permission Issues
- Run build process with appropriate permissions
- Check antivirus software interference
- Verify file system permissions

For additional support, consult the Electron Builder documentation and platform-specific guides.