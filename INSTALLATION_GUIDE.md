# CREST Installation & Deployment Guide

Follow these steps to package, install, and run **CREST Project Solutions** on any Windows computer as an installation package that runs in the browser.

---

## 📦 Option 1: 1-Click Package Installer (`install_crest.bat`)

1. Copy/extract the project folder onto the target computer.
2. Ensure **Node.js (v20 or higher)** is installed on the host computer ([https://nodejs.org](https://nodejs.org)).
3. Double-click **`install_crest.bat`**.
4. The installer script will automatically:
   - Prompt for an optional custom server port (defaults to `9002`).
   - Install dependencies.
   - Initialize the local SQLite database (`dev.db`).
   - Seed the default admin credentials.
   - Create **CREST Project Solutions** and **Configure Server Port** Desktop Shortcuts.
   - Start the server in the background and **automatically open `http://localhost:<PORT>` in your default browser**.

---

## 🛠️ Option 2: Windows Setup Executable (`CREST_Setup.exe`)

To compile the application into a standalone Windows `.exe` Setup Wizard installer:
1. Install [Inno Setup Compiler](https://jrsoftware.org/isinfo.php).
2. Double-click **`build_installer.bat`**.
3. The build script will compile Next.js in production standalone mode and produce **`dist/CREST_Setup_v1.0.exe`**.
4. Distribute `CREST_Setup_v1.0.exe` to any Windows computer for standard wizard-based installation.

---

## 💻 Running the Server & Utilities

- **Start Server (Visible Console)**: Double-click `start-crest.bat`.
- **Start Server (Silent / Background)**: Double-click `scripts\start_server.vbs` or the Desktop Shortcut.
- **Stop Server**: Double-click `scripts\stop_server.bat`.
- **Configure Server Port (CLI / 1-Click)**: Double-click `configure-port.bat` in the root folder or `scripts\configure_server.bat`.
- **Configure Server Port (Web UI)**: Navigate to **Settings -> Server Port & Network** inside the app (`http://localhost:<PORT>/settings/server-port`).

---

## 🌐 Accessing from Other Office Computers & Mobile Devices

To access the server from other computers/phones on the same Wi-Fi network:
1. Open PowerShell on the host PC and type `ipconfig` to find its IP address (e.g. `192.168.1.100`).
2. On any other phone or PC on the network, open the browser and navigate to:
   ```text
   http://192.168.1.100:<PORT>
   ```

---

## 🔑 Default Admin Login Credentials
- **Email**: `admin@crest.com`
- **Password**: `admin123`
