import React, { useState } from 'react';

const FIELD_LABELS = {
  invoice_date: 'Invoice Date',
  invoice_number: 'Invoice No.',
  vendor_name: 'Vendor / Party Name',
  vendor_gstin: 'Vendor GSTIN',
  hsn_sac_code: 'HSN / SAC Code',
  taxable_amount: 'Taxable Value',
  cgst_amount: 'CGST Amount',
  sgst_amount: 'SGST / UTGST Amount',
  igst_amount: 'IGST Amount',
  total_amount: 'Grand Total',
  voucher_type: 'Voucher Type'
};

const SAMPLE_MESSY_CSV = `SHARMA & ASSOCIATES - CLIENT PURCHASE REGISTER (MESSY EXPORT)
Generated on: 11-Dec-2026 | Tally / Busy Raw Dump

Bill Dt,Ref #,Supplier Particulars,GSTIN/UIN,HSN,Basic Amt,Central Tax,State Tax,Integrated Tax,Bill Value
12/11/2026,INV-2026-001,Apex Steel & Hardware Pvt Ltd,24AAACA1234A1Z5,7214,50000,4500,4500,0,59000
14-Nov-2026,INV-2026-002,Taj Vivanta Catering & Banquet,24AABCT9988B1Z2,9963,20000,1800,1800,0,23600
15/11/2026,INV-2026-003,National Logistics Corp,27AAACN5544C1Z8,9965,12000,0,0,2160,14160
,,Grand Total,,,,,82000,6300,6300,2160,96760`;

export default function ExcelAutoMapperView({ selectedBusiness, authFetch, showToast, onImported }) {
  const [fileName, setFileName] = useState('');
  const [fileBase64, setFileBase64] = useState('');
  const [csvText, setCsvText] = useState('');
  const [direction, setDirection] = useState('purchase');
  const [previewData, setPreviewData] = useState(null);
  const [mapping, setMapping] = useState({});
  const [saveMapping, setSaveMapping] = useState(true);
  const [loading, setLoading] = useState(false);
  const [committing, setCommitting] = useState(false);

  if (!selectedBusiness) {
    return (
      <div className="bg-white rounded-2xl border border-slate-200 p-6 text-xs text-slate-500">
        Select an active client from the header to use the Messy Excel Auto-Mapper.
      </div>
    );
  }

  const runPreview = async ({ name, base64, text, dir = direction }) => {
    setLoading(true);
    try {
      const res = await authFetch('/excel-mapper/preview', {
        method: 'POST',
        body: JSON.stringify({
          business_id: selectedBusiness.id,
          file_name: name,
          file_base64: base64 || undefined,
          csv_text: text || undefined,
          direction: dir
        })
      });
      const data = await res.json();
      if (!res.ok || !data.success) {
        showToast?.(data.error || 'Failed to parse spreadsheet', 'error');
        return;
      }
      setPreviewData(data);
      setMapping(data.mapping || {});
      showToast?.(
        `Detected header at row ${data.header_row_index + 1} (${data.total_rows} rows) for ${selectedBusiness.name}`,
        'success'
      );
    } catch (err) {
      showToast?.(err.message, 'error');
    } finally {
      setLoading(false);
    }
  };

  const handleFileChange = (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setFileName(file.name);
    const reader = new FileReader();
    reader.onload = () => {
      const result = String(reader.result || '');
      const b64 = result.includes(',') ? result.split(',')[1] : result;
      setFileBase64(b64);
      setCsvText('');
      runPreview({ name: file.name, base64: b64, text: '' });
    };
    reader.readAsDataURL(file);
  };

  const handleLoadSample = () => {
    setFileName('messy_purchase_register.csv');
    setFileBase64('');
    setCsvText(SAMPLE_MESSY_CSV);
    runPreview({ name: 'messy_purchase_register.csv', base64: '', text: SAMPLE_MESSY_CSV });
  };

  const handleCommit = async () => {
    if (!previewData) return;
    setCommitting(true);
    try {
      const res = await authFetch('/excel-mapper/commit', {
        method: 'POST',
        body: JSON.stringify({
          business_id: selectedBusiness.id,
          file_name: fileName || 'excel_import.csv',
          file_base64: fileBase64 || undefined,
          csv_text: csvText || undefined,
          mapping,
          save_mapping: saveMapping,
          direction
        })
      });
      const data = await res.json();
      if (!res.ok || !data.success) {
        showToast?.(data.error || 'Failed to import rows', 'error');
        return;
      }
      showToast?.(
        `Imported ${data.imported_count} vouchers as ARTICLE_DRAFT (${data.blocked_itc_count} Sec 17(5) flagged).`,
        'success'
      );
      setPreviewData(null);
      onImported?.(data);
    } catch (err) {
      showToast?.(err.message, 'error');
    } finally {
      setCommitting(false);
    }
  };

  return (
    <div className="space-y-4">
      <div className="bg-white rounded-2xl border border-slate-200 p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-lg font-bold text-slate-900">
              Messy Excel / CSV Auto-Mapper — {selectedBusiness.name}
            </h2>
            <p className="text-xs text-slate-500">
              Upload any client .xlsx or .csv dump (even with banner rows &amp; custom headers). Auto-maps GST columns, checks Sec 17(5), and stages as ARTICLE_DRAFT.
            </p>
          </div>
          <div className="flex items-center gap-2">
            <select
              value={direction}
              onChange={(e) => setDirection(e.target.value)}
              className="rounded-lg border-slate-300 text-xs font-semibold"
            >
              <option value="purchase">Purchase Register (Inward)</option>
              <option value="sales">Sales Register (Outward)</option>
            </select>
            <button
              type="button"
              onClick={handleLoadSample}
              className="px-3 py-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-800 text-xs font-semibold"
            >
              Load Sample Messy CSV
            </button>
          </div>
        </div>

        <label className="flex flex-col items-center justify-center border-2 border-dashed border-slate-300 hover:border-teal-500 rounded-xl p-6 cursor-pointer bg-slate-50/70 transition-colors">
          <span className="material-symbols-outlined text-3xl text-teal-600 mb-1">table_view</span>
          <span className="text-xs font-bold text-slate-700">
            {loading ? 'Parsing spreadsheet & detecting columns...' : (fileName ? `Loaded: ${fileName}` : 'Click to upload .xlsx, .csv, or .tsv client register')}
          </span>
          <span className="text-[11px] text-slate-400 mt-0.5">
            Supports DD/MM/YYYY, ₹ currency formatting, Excel serial dates &amp; saved per-client templates
          </span>
          <input type="file" accept=".xlsx,.csv,.tsv" onChange={handleFileChange} className="hidden" />
        </label>
      </div>

      {previewData && (
        <div className="bg-white rounded-2xl border border-slate-200 p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 pb-3">
            <div>
              <h3 className="text-sm font-bold text-slate-900">
                Column Mapping ({previewData.total_rows} data rows detected · Header Row #{previewData.header_row_index + 1})
              </h3>
              {previewData.used_saved_mapping && (
                <span className="inline-block mt-1 px-2 py-0.5 rounded bg-teal-50 text-teal-700 text-[11px] font-semibold">
                  Applied saved mapping for {selectedBusiness.name}
                </span>
              )}
            </div>
            <label className="flex items-center gap-2 text-xs font-semibold text-slate-700">
              <input
                type="checkbox"
                checked={saveMapping}
                onChange={(e) => setSaveMapping(e.target.checked)}
                className="rounded border-slate-300 text-teal-600"
              />
              Save mapping template for {selectedBusiness.name}
            </label>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
            {(previewData.canonical_fields || Object.keys(FIELD_LABELS)).map((field) => {
              const conf = previewData.confidence_by_field?.[field];
              return (
                <div key={field} className="p-2.5 rounded-xl border border-slate-200 bg-slate-50/50">
                  <div className="flex items-center justify-between mb-1">
                    <span className="text-[11px] font-bold text-slate-700">{FIELD_LABELS[field] || field}</span>
                    {conf ? (
                      <span className={`text-[10px] font-semibold px-1.5 py-0.5 rounded ${
                        conf >= 0.9 ? 'bg-emerald-100 text-emerald-800' : 'bg-amber-100 text-amber-800'
                      }`}>
                        {Math.round(conf * 100)}%
                      </span>
                    ) : (
                      <span className="text-[10px] text-slate-400">Unmapped</span>
                    )}
                  </div>
                  <select
                    value={mapping[field] || ''}
                    onChange={(e) => setMapping((prev) => ({ ...prev, [field]: e.target.value }))}
                    className="w-full rounded-lg border-slate-300 text-xs bg-white"
                  >
                    <option value="">-- Not Mapped --</option>
                    {previewData.headers.map((h) => (
                      <option key={h} value={h}>{h}</option>
                    ))}
                  </select>
                </div>
              );
            })}
          </div>

          <div>
            <h4 className="text-xs font-bold text-slate-700 mb-2">
              Normalized Preview (First {previewData.preview_rows?.length || 0} rows)
            </h4>
            <div className="overflow-x-auto border border-slate-200 rounded-xl">
              <table className="w-full text-xs text-left">
                <thead className="bg-slate-50 text-slate-500 uppercase">
                  <tr>
                    <th className="px-3 py-2">Date</th>
                    <th className="px-3 py-2">Inv No.</th>
                    <th className="px-3 py-2">Party &amp; GSTIN</th>
                    <th className="px-3 py-2 text-right">Taxable</th>
                    <th className="px-3 py-2 text-right">CGST+SGST+IGST</th>
                    <th className="px-3 py-2 text-right">Total</th>
                    <th className="px-3 py-2">Compliance</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {(previewData.preview_rows || []).map((r, idx) => {
                    const taxSum = (r.cgst_amount || 0) + (r.sgst_amount || 0) + (r.igst_amount || 0);
                    return (
                      <tr key={idx} className="hover:bg-slate-50">
                        <td className="px-3 py-2 font-mono">{r.invoice_date}</td>
                        <td className="px-3 py-2 font-semibold">{r.invoice_number}</td>
                        <td className="px-3 py-2">
                          <div className="font-semibold text-slate-900">{r.vendor_name}</div>
                          <div className="text-[10px] font-mono text-slate-500">{r.vendor_gstin || 'No GSTIN'}</div>
                        </td>
                        <td className="px-3 py-2 text-right font-mono">₹{Number(r.taxable_amount || 0).toLocaleString('en-IN')}</td>
                        <td className="px-3 py-2 text-right font-mono">₹{Number(taxSum).toLocaleString('en-IN')}</td>
                        <td className="px-3 py-2 text-right font-mono font-bold">₹{Number(r.total_amount || 0).toLocaleString('en-IN')}</td>
                        <td className="px-3 py-2">
                          <span className={`px-2 py-0.5 rounded text-[10px] font-bold ${
                            !r.is_itc_eligible ? 'bg-rose-100 text-rose-800' :
                            !r.math_valid ? 'bg-amber-100 text-amber-800' :
                            'bg-emerald-100 text-emerald-800'
                          }`}>
                            {!r.is_itc_eligible ? 'BLOCKED 17(5)' : !r.math_valid ? 'MATH CHECK' : 'ITC_SAFE'}
                          </span>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>

          <div className="flex items-center justify-end gap-3 pt-2">
            <button
              type="button"
              onClick={() => setPreviewData(null)}
              className="px-4 py-2 rounded-xl border border-slate-300 text-xs font-semibold text-slate-700"
            >
              Cancel
            </button>
            <button
              type="button"
              disabled={committing}
              onClick={handleCommit}
              className="min-h-[44px] md:min-h-0 px-5 py-2 rounded-xl bg-brand hover:bg-brand-hover text-white text-xs font-bold disabled:opacity-50"
            >
              {committing ? 'Importing...' : `Import ${previewData.total_rows} Rows as ARTICLE_DRAFT`}
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
