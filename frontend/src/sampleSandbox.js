export const SAMPLE_BUSINESS = {
  id: 'sample-sharma-trading',
  name: 'Sharma Trading Co. (Sample)',
  gstin: '27AABCS1429B1Z5',
  ingest_email_alias: 'sharma@ingest.capos.in',
  monthly_invoices_count: 118,
  retainer_plan_json: JSON.stringify({
    included_voucher_limit: 100,
    overage_rate: 15,
    monthly_retainer_fee: 3500,
  }),
  is_sample: true,
};

const SAMPLE_XML = `<ENVELOPE>
  <HEADER><TALLYREQUEST>Import Data</TALLYREQUEST></HEADER>
  <BODY>
    <IMPORTDATA>
      <REQUESTDESC><REPORTNAME>Vouchers</REPORTNAME></REQUESTDESC>
      <REQUESTDATA>
        <TALLYMESSAGE xmlns:UDF="TallyUDF">
          <VOUCHER VCHTYPE="Purchase" ACTION="Create">
            <DATE>20261112</DATE>
            <VOUCHERNUMBER>INV-2026-001</VOUCHERNUMBER>
            <PARTYLEDGERNAME>Apex Steel &amp; Hardware Pvt Ltd</PARTYLEDGERNAME>
            <LEDGERENTRIES.LIST>
              <LEDGERNAME>Purchase Account</LEDGERNAME>
              <ISDEEMEDPOSITIVE>Yes</ISDEEMEDPOSITIVE>
              <AMOUNT>-50000.00</AMOUNT>
            </LEDGERENTRIES.LIST>
          </VOUCHER>
        </TALLYMESSAGE>
      </REQUESTDATA>
    </IMPORTDATA>
  </BODY>
</ENVELOPE>`;

function jsonResponse(data, status = 200) {
  return new Response(JSON.stringify(data), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });
}

export function handleSampleSandboxFetch(pathOrUrl, options = {}) {
  const path = String(pathOrUrl || '').replace(/^https?:\/\/[^/]+/, '');

  if (path.includes('/businesses') && (!options.method || options.method === 'GET')) {
    return jsonResponse([SAMPLE_BUSINESS]);
  }

  if (path.includes('/excel-mapper/preview')) {
    return jsonResponse({
      success: true,
      header_row_index: 3,
      total_rows: 3,
      mapping: {
        invoice_date: 'Bill Dt',
        invoice_number: 'Ref #',
        vendor_name: 'Supplier Particulars',
        vendor_gstin: 'GSTIN/UIN',
        hsn_sac_code: 'HSN',
        taxable_amount: 'Basic Amt',
        cgst_amount: 'Central Tax',
        sgst_amount: 'State Tax',
        igst_amount: 'Integrated Tax',
        total_amount: 'Bill Value',
      },
      preview_rows: [
        {
          invoice_date: '2026-11-12',
          invoice_number: 'INV-2026-001',
          vendor_name: 'Apex Steel & Hardware Pvt Ltd',
          vendor_gstin: '24AAACA1234A1Z5',
          hsn_sac_code: '7214',
          taxable_amount: 50000,
          cgst_amount: 4500,
          sgst_amount: 4500,
          igst_amount: 0,
          total_amount: 59000,
        },
        {
          invoice_date: '2026-11-14',
          invoice_number: 'INV-2026-002',
          vendor_name: 'Taj Vivanta Catering & Banquet',
          vendor_gstin: '24AABCT9988B1Z2',
          hsn_sac_code: '9963',
          taxable_amount: 20000,
          cgst_amount: 1800,
          sgst_amount: 1800,
          igst_amount: 0,
          total_amount: 23600,
        },
        {
          invoice_date: '2026-11-15',
          invoice_number: 'INV-2026-003',
          vendor_name: 'National Logistics Corp',
          vendor_gstin: '27AAACN5544C1Z8',
          hsn_sac_code: '9965',
          taxable_amount: 12000,
          cgst_amount: 0,
          sgst_amount: 0,
          igst_amount: 2160,
          total_amount: 14160,
        },
      ],
    });
  }

  if (path.includes('/excel-mapper/commit')) {
    return jsonResponse({ success: true, imported_count: 3, status: 'ARTICLE_DRAFT' });
  }

  if (path.includes('/gsp/ims/queue') || path.includes('/gsp/ims/sync')) {
    return jsonResponse({
      success: true,
      summary: {
        total: 3,
        matched_count: 2,
        mismatch_count: 1,
        missing_in_books_count: 0,
        accepted_count: 0,
        rejected_count: 0,
        pending_count: 3,
      },
      items: [
        {
          id: 901,
          invoice_number: 'INV-2026-001',
          invoice_date: '2026-11-12',
          book_date: '2026-11-12',
          vendor_name: 'Apex Steel & Hardware Pvt Ltd',
          vendor_gstin: '24AAACA1234A1Z5',
          total_amount: 59000,
          book_amount: 59000,
          amount_diff: 0,
          date_diff_days: 0,
          is_fuzzy: false,
          recon_status: 'MATCHED',
          ims_action: 'PENDING',
        },
        {
          id: 902,
          invoice_number: 'INV-2026-002',
          invoice_date: '2026-11-14',
          book_date: '2026-11-14',
          vendor_name: 'Taj Vivanta Catering & Banquet',
          vendor_gstin: '24AABCT9988B1Z2',
          total_amount: 23600,
          book_amount: 23598,
          amount_diff: 2,
          date_diff_days: 0,
          is_fuzzy: true,
          match_type: 'FUZZY',
          recon_status: 'MATCHED',
          ims_action: 'PENDING',
        },
        {
          id: 903,
          invoice_number: 'INV-2026-003',
          invoice_date: '2026-11-15',
          book_date: '2026-11-15',
          vendor_name: 'National Logistics Corp',
          vendor_gstin: '27AAACN5544C1Z8',
          total_amount: 14160,
          book_amount: 13710,
          amount_diff: 450,
          recon_status: 'AMOUNT_MISMATCH',
          ims_action: 'PENDING',
        },
      ],
    });
  }

  if (path.includes('/gsp/ims/bulk-action')) {
    return jsonResponse({ success: true, updated_count: 1 });
  }

  if (path.includes('/tally/ledger-mapping')) {
    return jsonResponse({
      success: true,
      mapping: {
        purchase_ledger: 'Purchase Account',
        sales_ledger: 'Sales Account',
        bank_ledger: 'HDFC Bank Current A/c',
        cgst_ledger: 'Input CGST @ 9%',
        sgst_ledger: 'Input SGST @ 9%',
        igst_ledger: 'Input IGST @ 18%',
        output_cgst_ledger: 'Output CGST @ 9%',
        output_sgst_ledger: 'Output SGST @ 9%',
        output_igst_ledger: 'Output IGST @ 18%',
        roundoff_ledger: 'Round Off Account',
        vendor_ledger_overrides: {},
      },
    });
  }

  if (path.includes('/tally/export-xml')) {
    return new Response(SAMPLE_XML, {
      status: 200,
      headers: { 'Content-Type': 'application/xml' },
    });
  }

  if (path.includes('/tally/push-batch')) {
    return jsonResponse({
      success: true,
      vouchers_imported: 1,
      message: 'Sandbox preview: 1 exact verified voucher ready (zero live Tally changes).',
    });
  }

  return jsonResponse({ success: true, items: [], invoices: [], logs: [], entries: [] });
}
