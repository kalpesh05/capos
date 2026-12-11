#!/usr/bin/env node
/**
 * BillGuru AI — TallyPrime Desktop Bridge Agent
 * 
 * Runs locally on the Chartered Accountant or Business PC.
 * Connects directly to TallyPrime's local XML Server (Default: http://127.0.0.1:9000).
 * Eliminates manual CSV/XML exports: auto-injects verified purchase vouchers into Tally in real-time.
 */

const http = require('http');

const TALLY_HOST = process.env.TALLY_HOST || '127.0.0.1';
const TALLY_PORT = parseInt(process.env.TALLY_PORT || '9000', 10);
const BILLGURU_API = (process.env.BILLGURU_API || 'http://localhost:5001').replace(/\/$/, '');
const BILLGURU_TOKEN = process.env.BILLGURU_TOKEN || '';
const BRIDGE_POLL_MS = parseInt(process.env.BRIDGE_POLL_MS || '15000', 10);

console.log('====================================================');
console.log('⚡  BILLGURU AI — TALLYPRIME LOCAL DESKTOP BRIDGE');
console.log('====================================================');
console.log(`📡 Probing local TallyPrime XML Server at: http://${TALLY_HOST}:${TALLY_PORT}`);
console.log(`🌐 Connected BillGuru AI Cloud Endpoint: ${BILLGURU_API}`);
console.log(`🔑 Auth Token Configured: ${BILLGURU_TOKEN ? 'Yes' : 'No (set BILLGURU_TOKEN to enable auto-sync)'}\n`);

// 1. Check TallyPrime Connectivity
function checkTallyConnection() {
  return new Promise((resolve) => {
    const testXml = `<ENVELOPE><HEADER><VERSION>1</VERSION><TALLYREQUEST>Export</TALLYREQUEST><TYPE>Data</TYPE><ID>List of Companies</ID></HEADER><BODY><DESC><STATICVARIABLES><SVEXPORTFORMAT>$$SysName:XML</SVEXPORTFORMAT></STATICVARIABLES></DESC></BODY></ENVELOPE>`;

    const req = http.request({
      hostname: TALLY_HOST,
      port: TALLY_PORT,
      path: '/',
      method: 'POST',
      headers: {
        'Content-Type': 'text/xml',
        'Content-Length': Buffer.byteLength(testXml)
      },
      timeout: 3000
    }, (res) => {
      let data = '';
      res.on('data', chunk => data += chunk);
      res.on('end', () => {
        resolve({ connected: true, response: data });
      });
    });

    req.on('error', (err) => {
      resolve({ connected: false, error: err.message });
    });

    req.on('timeout', () => {
      req.destroy();
      resolve({ connected: false, error: 'Connection timed out' });
    });

    req.write(testXml);
    req.end();
  });
}

// 2. Post XML directly into TallyPrime
function postToTally(xmlPayload) {
  return new Promise((resolve, reject) => {
    const req = http.request({
      hostname: TALLY_HOST,
      port: TALLY_PORT,
      path: '/',
      method: 'POST',
      headers: {
        'Content-Type': 'text/xml',
        'Content-Length': Buffer.byteLength(xmlPayload)
      },
      timeout: 10000
    }, (res) => {
      let data = '';
      res.on('data', chunk => data += chunk);
      res.on('end', () => resolve(data));
    });

    req.on('error', (err) => reject(err));
    req.on('timeout', () => {
      req.destroy();
      reject(new Error('TallyPrime request timed out'));
    });

    req.write(xmlPayload);
    req.end();
  });
}

// 3. Pull pending vouchers from BillGuru AI Cloud and push to local TallyPrime
async function syncPendingBatches() {
  if (!BILLGURU_TOKEN) return { synced: 0, skipped: true };

  const res = await fetch(`${BILLGURU_API}/api/tally/bridge/pending`, {
    headers: { Authorization: `Bearer ${BILLGURU_TOKEN}` }
  });
  if (!res.ok) {
    throw new Error(`BillGuru pending fetch failed (${res.status})`);
  }
  const data = await res.json();
  const batches = data.batches || [];
  let totalSynced = 0;

  for (const batch of batches) {
    if (!batch.xml_payload || !batch.invoice_ids?.length) continue;
    const tallyReply = await postToTally(batch.xml_payload);
    const hasLineError = /<LINEERROR>/i.test(tallyReply) || /<ERRORS>\s*[1-9]\d*\s*<\/ERRORS>/i.test(tallyReply);

    await fetch(`${BILLGURU_API}/api/tally/bridge/ack`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${BILLGURU_TOKEN}`
      },
      body: JSON.stringify({
        invoice_ids: batch.invoice_ids,
        status: hasLineError ? 'error' : 'synced',
        tally_response: String(tallyReply).slice(0, 500)
      })
    });

    if (!hasLineError) {
      totalSynced += batch.invoice_ids.length;
      console.log(`\n✅ Synced ${batch.invoice_ids.length} voucher(s) for "${batch.business_name}" into TallyPrime.`);
    } else {
      console.warn(`\n⚠️ TallyPrime reported an error for "${batch.business_name}": ${String(tallyReply).slice(0, 200)}`);
    }
  }

  return { synced: totalSynced, batches: batches.length };
}

// 4. Main execution loop
async function runBridge() {
  const probe = await checkTallyConnection();

  if (probe.connected) {
    console.log('✅ [STATUS: ONLINE] TallyPrime XML Server is actively listening on Port 9000!');
    console.log('🎯 Ready to receive verified purchase vouchers and auto-inject F9 entries.');
    try {
      await syncPendingBatches();
    } catch (err) {
      console.warn('⚠️ Initial bridge sync note:', err.message);
    }
  } else {
    console.log('⚠️ [STATUS: OFFLINE] TallyPrime not detected on Port 9000.');
    console.log('👉 Quick 30-Second Setup in TallyPrime:');
    console.log('   1. Open TallyPrime on this computer.');
    console.log('   2. Press F1 (Help) > Settings > Connectivity.');
    console.log('   3. Set "Client/Server configuration" to "Both" or "Server".');
    console.log('   4. Set Port to 9000 and restart TallyPrime.\n');
  }

  // Periodic heartbeat & sync poll
  setInterval(async () => {
    const status = await checkTallyConnection();
    const timestamp = new Date().toLocaleTimeString();
    if (status.connected) {
      process.stdout.write(`\r🟢 [${timestamp}] TallyPrime Port 9000 Connected & Syncing...   `);
      try {
        await syncPendingBatches();
      } catch (err) {
        console.warn(`\n⚠️ [${timestamp}] Bridge sync error:`, err.message);
      }
    } else {
      process.stdout.write(`\r🔴 [${timestamp}] TallyPrime Port 9000 Waiting for connection...   `);
    }
  }, BRIDGE_POLL_MS);
}

if (require.main === module) {
  runBridge();
}

module.exports = { checkTallyConnection, postToTally, syncPendingBatches };
