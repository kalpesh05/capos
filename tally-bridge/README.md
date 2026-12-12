# CAP OS — TallyPrime Desktop Bridge

This utility runs on the Chartered Accountant or client workstation to enable **zero-click, live sync** between CAP OS and TallyPrime (Port 9000) without manually downloading and importing XML files.

---

## 30-Second Setup in TallyPrime

1. Open **TallyPrime** on your Windows PC.
2. Press **F1 (Help)** -> **Settings** -> **Connectivity**.
3. Under **Client/Server configuration**:
   * Set **TallyPrime acts as**: `Both` (or `Server`)
   * Set **Port**: `9000`
4. Press **Ctrl + A** to save, and restart TallyPrime when prompted.

---

## 1-Click Windows Installation (Auto-Start on Login)

Right-click `install-windows.ps1` -> **Run with PowerShell** (or run from PowerShell):
```powershell
powershell -ExecutionPolicy Bypass -File .\install-windows.ps1
```
This configures `BILLGURU_API_URL` and `BILLGURU_TOKEN`, probes Port 9000, and registers a Windows logon Scheduled Task (`CAPOS_TallyPrime_Bridge`).

### Build Standalone Windows `.exe` (Optional)
```bash
npm run build:win
# Outputs dist/CAPOS-TallyBridge-Setup.exe
```

### Manual Run (Windows / macOS / Linux)
- **Windows:** Double-click `start-bridge.bat`.
- **macOS / Linux:** `node tally-bridge.js`
