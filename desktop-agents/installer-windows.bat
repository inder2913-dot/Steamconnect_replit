@echo off
title AugVue Remote Agent - Windows Installer
color 0B

echo.
echo ===============================================
echo    AugVue Remote Agent - Windows Installer    
echo    A Hexaware Product                        
echo ===============================================
echo.

:: Check if Node.js is installed
echo [1/5] Checking system requirements...
node --version >nul 2>&1
if %ERRORLEVEL% NEQ 0 (
    echo ERROR: Node.js is not installed!
    echo Please install Node.js from https://nodejs.org/
    echo Then run this installer again.
    pause
    exit /b 1
)

:: Check for admin rights
echo [2/5] Checking administrator privileges...
net session >nul 2>&1
if %ERRORLEVEL% NEQ 0 (
    echo WARNING: Running without administrator privileges.
    echo Some features may not work properly.
    timeout /t 3 >nul
)

:: Create application directory
echo [3/5] Setting up application directory...
set INSTALL_DIR=%PROGRAMFILES%\Hexaware\AugVue Remote Agent
if not exist "%INSTALL_DIR%" (
    mkdir "%INSTALL_DIR%"
)

:: Copy files (in real scenario, this would extract from embedded resources)
echo [4/5] Installing AugVue Remote Agent...
xcopy /E /I /Q "%~dp0*" "%INSTALL_DIR%" >nul

:: Install dependencies
echo [5/5] Installing dependencies...
cd /d "%INSTALL_DIR%"
call npm install --production --silent

:: Create desktop shortcut
echo Creating desktop shortcut...
set DESKTOP=%USERPROFILE%\Desktop
echo Set WshShell = WScript.CreateObject("WScript.Shell") > "%TEMP%\shortcut.vbs"
echo Set Shortcut = WshShell.CreateShortcut("%DESKTOP%\AugVue Remote Agent.lnk") >> "%TEMP%\shortcut.vbs"
echo Shortcut.TargetPath = "node.exe" >> "%TEMP%\shortcut.vbs"
echo Shortcut.Arguments = ""%INSTALL_DIR%\src\main.js"" >> "%TEMP%\shortcut.vbs"
echo Shortcut.WorkingDirectory = "%INSTALL_DIR%" >> "%TEMP%\shortcut.vbs"
echo Shortcut.IconLocation = "%INSTALL_DIR%\assets\icon.ico" >> "%TEMP%\shortcut.vbs"
echo Shortcut.Description = "AugVue Remote Agent - Enterprise Remote Support" >> "%TEMP%\shortcut.vbs"
echo Shortcut.Save >> "%TEMP%\shortcut.vbs"
cscript //nologo "%TEMP%\shortcut.vbs"
del "%TEMP%\shortcut.vbs"

:: Create start menu entry
echo Creating Start Menu entry...
set STARTMENU=%APPDATA%\Microsoft\Windows\Start Menu\Programs
if not exist "%STARTMENU%\Hexaware" mkdir "%STARTMENU%\Hexaware"
echo Set WshShell = WScript.CreateObject("WScript.Shell") > "%TEMP%\startmenu.vbs"
echo Set Shortcut = WshShell.CreateShortcut("%STARTMENU%\Hexaware\AugVue Remote Agent.lnk") >> "%TEMP%\startmenu.vbs"
echo Shortcut.TargetPath = "node.exe" >> "%TEMP%\startmenu.vbs"
echo Shortcut.Arguments = ""%INSTALL_DIR%\src\main.js"" >> "%TEMP%\startmenu.vbs"
echo Shortcut.WorkingDirectory = "%INSTALL_DIR%" >> "%TEMP%\startmenu.vbs"
echo Shortcut.IconLocation = "%INSTALL_DIR%\assets\icon.ico" >> "%TEMP%\startmenu.vbs"
echo Shortcut.Description = "AugVue Remote Agent - Enterprise Remote Support" >> "%TEMP%\startmenu.vbs"
echo Shortcut.Save >> "%TEMP%\startmenu.vbs"
cscript //nologo "%TEMP%\startmenu.vbs"
del "%TEMP%\startmenu.vbs"

:: Create uninstaller
echo Creating uninstaller...
echo @echo off > "%INSTALL_DIR%\uninstall.bat"
echo echo Uninstalling AugVue Remote Agent... >> "%INSTALL_DIR%\uninstall.bat"
echo taskkill /f /im node.exe /fi "WINDOWTITLE eq AugVue Remote Agent" 2^>nul >> "%INSTALL_DIR%\uninstall.bat"
echo timeout /t 2 /nobreak ^>nul >> "%INSTALL_DIR%\uninstall.bat"
echo rd /s /q "%INSTALL_DIR%" >> "%INSTALL_DIR%\uninstall.bat"
echo del "%DESKTOP%\AugVue Remote Agent.lnk" 2^>nul >> "%INSTALL_DIR%\uninstall.bat"
echo del "%STARTMENU%\Hexaware\AugVue Remote Agent.lnk" 2^>nul >> "%INSTALL_DIR%\uninstall.bat"
echo echo AugVue Remote Agent has been uninstalled. >> "%INSTALL_DIR%\uninstall.bat"
echo pause >> "%INSTALL_DIR%\uninstall.bat"

:: Add to Windows Programs list
echo Adding to Programs list...
reg add "HKLM\SOFTWARE\Microsoft\Windows\CurrentVersion\Uninstall\AugVueRemoteAgent" /v "DisplayName" /t REG_SZ /d "AugVue Remote Agent" /f >nul 2>&1
reg add "HKLM\SOFTWARE\Microsoft\Windows\CurrentVersion\Uninstall\AugVueRemoteAgent" /v "UninstallString" /t REG_SZ /d "\"%INSTALL_DIR%\uninstall.bat\"" /f >nul 2>&1
reg add "HKLM\SOFTWARE\Microsoft\Windows\CurrentVersion\Uninstall\AugVueRemoteAgent" /v "Publisher" /t REG_SZ /d "Hexaware Technologies" /f >nul 2>&1
reg add "HKLM\SOFTWARE\Microsoft\Windows\CurrentVersion\Uninstall\AugVueRemoteAgent" /v "DisplayVersion" /t REG_SZ /d "1.0.0" /f >nul 2>&1

:: Auto-start option
echo.
set /p AUTOSTART="Start AugVue Remote Agent automatically with Windows? (Y/N): "
if /i "%AUTOSTART%"=="Y" (
    reg add "HKLM\SOFTWARE\Microsoft\Windows\CurrentVersion\Run" /v "AugVueRemoteAgent" /t REG_SZ /d "node.exe \"%INSTALL_DIR%\src\main.js\"" /f >nul 2>&1
    echo Auto-start enabled.
)

echo.
echo ===============================================
echo   Installation Complete!                     
echo ===============================================
echo.
echo AugVue Remote Agent has been installed to:
echo %INSTALL_DIR%
echo.
echo You can start it from:
echo - Desktop shortcut
echo - Start Menu ^> Hexaware ^> AugVue Remote Agent
echo.
set /p START="Start AugVue Remote Agent now? (Y/N): "
if /i "%START%"=="Y" (
    cd /d "%INSTALL_DIR%"
    start /min node src\main.js
    echo AugVue Remote Agent started in system tray.
)

echo.
echo Thank you for choosing Hexaware's AugVue Remote Agent!
timeout /t 3 >nul