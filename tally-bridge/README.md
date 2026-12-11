# BillGuru AI — TallyPrime Desktop Bridge

This utility runs on the Chartered Accountant or business workstation to enable **zero-click, live sync** between BillGuru AI and TallyPrime without manually downloading and importing XML files.

---

## 30-Second Setup in TallyPrime

1. Open **TallyPrime** on your computer.
2. Press **F1 (Help)** $\rightarrow$ **Settings** $\rightarrow$ **Connectivity**.
3. Under **Client/Server configuration**:
   * Set **TallyPrime acts as**: `Both` (or `Server`)
   * Set **Port**: `9000`
4. Press **Ctrl + A** to save, and restart TallyPrime when prompted.

---

## Running the Bridge

### On Windows:
Double-click `start-bridge.bat`.

### On macOS / Linux:
```bash
node tally-bridge.js
```

---

## How It Works

1. The bridge verifies that TallyPrime's local HTTP listener is active on `http://127.0.0.1:9000`.
2. When the CA reviews and approves purchase bills in BillGuru AI (or clicks **"Push to Live Tally"**), verified vouchers with Party Ledgers, GST accounts, and roundoffs are posted directly into the open Tally company.
3. Native **F9 Purchase Vouchers** appear inside Tally in under 2 seconds.
