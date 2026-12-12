const fs = require('fs');
const path = require('path');

/**
 * Validates backend/schema.sql against all Phase 1-4 & v2 tables and columns.
 */
function verifySchemaSql() {
  const schemaPath = path.join(__dirname, '..', 'schema.sql');
  const sql = fs.readFileSync(schemaPath, 'utf8');

  const requiredTables = [
    'accountants',
    'businesses',
    'invoices',
    'invoice_audit_logs',
    'audit_logs',
    'gstr2b_uploads',
    'gstr2b_invoices',
    'ca_practice_billable_events',
    'staff_time_logs'
  ];

  const requiredColumns = [
    'excel_column_mapping',
    'tally_ledger_mapping',
    'gsp_vault_encrypted',
    'gstr1_last_filed',
    'gstr3b_last_filed',
    'maker_checker_status',
    'ims_action'
  ];

  const missingTables = requiredTables.filter(
    t => !new RegExp(`CREATE TABLE IF NOT EXISTS\\s+${t}\\b`, 'i').test(sql)
  );
  const missingColumns = requiredColumns.filter(
    c => !new RegExp(`\\b${c}\\b`, 'i').test(sql)
  );

  return {
    ok: missingTables.length === 0 && missingColumns.length === 0,
    missingTables,
    missingColumns,
    checkedTables: requiredTables.length,
    checkedColumns: requiredColumns.length
  };
}

if (require.main === module) {
  const result = verifySchemaSql();
  if (!result.ok) {
    console.error('❌ Schema verification failed:', result);
    process.exit(1);
  }
  console.log(`✅ Schema verified (${result.checkedTables} tables, ${result.checkedColumns} Phase 2-4 columns present).`);
}

module.exports = { verifySchemaSql };
