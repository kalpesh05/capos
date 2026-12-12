-- BillGuru AI — Database Schema (MySQL)

CREATE TABLE IF NOT EXISTS accountants (
  id INT PRIMARY KEY AUTO_INCREMENT,
  name VARCHAR(255) NOT NULL,
  firm_name VARCHAR(255) NOT NULL,
  email VARCHAR(255) UNIQUE NOT NULL,
  phone VARCHAR(15) UNIQUE NOT NULL,
  password_hash VARCHAR(255) NOT NULL,
  plan_tier VARCHAR(32) DEFAULT 'trial',
  monthly_invoice_quota INT DEFAULT 50,
  invoices_processed_this_month INT DEFAULT 0,
  overage_rate_per_invoice DECIMAL(6,2) DEFAULT 2.00,
  billing_mode VARCHAR(32) DEFAULT 'upi_prepaid',
  billing_status VARCHAR(32) DEFAULT 'active',
  topup_credits INT DEFAULT 0,
  unbilled_overage_inr DECIMAL(10,2) DEFAULT 0.00,
  quota_reset_date DATE NULL,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS businesses (
  id INT PRIMARY KEY AUTO_INCREMENT,
  name VARCHAR(255) NOT NULL,
  gstin VARCHAR(15) UNIQUE NULL,
  ca_id INT NULL,
  whatsapp_number VARCHAR(15) UNIQUE NULL,
  onboarding_status ENUM('invited','opted_in','active') DEFAULT 'invited',
  monthly_invoices_count INT DEFAULT 0,
  daily_digest_enabled BOOLEAN DEFAULT TRUE,
  daily_digest_time VARCHAR(5) DEFAULT '23:30',
  last_digest_sent_at TIMESTAMP NULL,
  logo_url MEDIUMTEXT NULL,
  brand_color VARCHAR(16) NULL,
  excel_column_mapping JSON NULL,
  tally_ledger_mapping JSON NULL,
  gsp_vault_encrypted TEXT NULL,
  gsp_provider VARCHAR(40) DEFAULT 'sandbox',
  gstr1_last_filed VARCHAR(60) NULL,
  gstr3b_last_filed VARCHAR(60) NULL,
  last_gsp_sync_at TIMESTAMP NULL,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (ca_id) REFERENCES accountants(id) ON DELETE SET NULL
);

CREATE TABLE IF NOT EXISTS invoices (
  id INT PRIMARY KEY AUTO_INCREMENT,
  business_id INT NOT NULL,
  source_type ENUM('whatsapp','web_upload') DEFAULT 'whatsapp',
  file_url VARCHAR(500),
  vendor_name VARCHAR(255),
  vendor_gstin VARCHAR(15),
  recipient_gstin VARCHAR(15) NULL,
  invoice_number VARCHAR(100),
  invoice_date DATE,
  taxable_amount DECIMAL(12,2),
  cgst_rate DECIMAL(5,2), cgst_amount DECIMAL(12,2),
  sgst_rate DECIMAL(5,2), sgst_amount DECIMAL(12,2),
  igst_rate DECIMAL(5,2), igst_amount DECIMAL(12,2),
  total_amount DECIMAL(12,2),
  round_off_amount DECIMAL(12,2) DEFAULT 0.00,
  hsn_sac_code VARCHAR(10),
  udyam_number VARCHAR(30) NULL,
  msme_type ENUM('Micro', 'Small', 'Medium', 'Non-MSME') DEFAULT 'Non-MSME',
  payment_due_date_43bh DATE NULL,
  voice_note_url VARCHAR(500) NULL,
  voice_transcript TEXT NULL,
  cash_paid_amount DECIMAL(12,2) DEFAULT 0.00,
  audio_intent VARCHAR(50) NULL,
  extraction_confidence DECIMAL(3,2),
  extraction_status ENUM('pending','extracted','needs_review','confirmed') DEFAULT 'pending',
  maker_checker_status ENUM('ARTICLE_DRAFT','SENIOR_REVIEWED','PARTNER_APPROVED_LOCKED','REJECTED_RETURNED') DEFAULT 'ARTICLE_DRAFT',
  maker_checker_updated_by VARCHAR(100) NULL,
  maker_checker_updated_at TIMESTAMP NULL,
  maker_checker_reason VARCHAR(255) NULL,
  is_itc_eligible BOOLEAN DEFAULT TRUE,
  ineligibility_reason VARCHAR(255) NULL,
  tax_slabs_json JSON NULL,
  page_urls_json JSON NULL,
  page_count INT DEFAULT 1,
  is_multi_page BOOLEAN DEFAULT FALSE,
  line_items_json JSON NULL,
  is_user_corrected BOOLEAN DEFAULT FALSE,
  last_corrected_at TIMESTAMP NULL,
  raw_llm_response JSON,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (business_id) REFERENCES businesses(id) ON DELETE CASCADE,
  INDEX idx_business_date (business_id, invoice_date),
  INDEX idx_status (extraction_status)
);

CREATE TABLE IF NOT EXISTS invoice_audit_logs (
  id INT PRIMARY KEY AUTO_INCREMENT,
  invoice_id INT NOT NULL,
  changed_by_persona VARCHAR(50) NOT NULL,
  user_identifier VARCHAR(100) NULL,
  field_name VARCHAR(100) NOT NULL,
  old_value TEXT NULL,
  new_value TEXT NOT NULL,
  correction_reason VARCHAR(100) NOT NULL,
  notes TEXT NULL,
  source ENUM('magic_link', 'web_app', 'whatsapp_bot') DEFAULT 'web_app',
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (invoice_id) REFERENCES invoices(id) ON DELETE CASCADE,
  INDEX idx_invoice_audit (invoice_id, created_at)
);

CREATE TABLE IF NOT EXISTS gstin_validations (
  gstin VARCHAR(15) PRIMARY KEY,
  is_valid BOOLEAN NOT NULL,
  status VARCHAR(50) NOT NULL,
  legal_name VARCHAR(255),
  last_checked TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  INDEX idx_last_checked (last_checked)
);

CREATE TABLE IF NOT EXISTS reconciliation_flags (
  id INT PRIMARY KEY AUTO_INCREMENT,
  invoice_id INT NOT NULL,
  flag_type ENUM('gstin_invalid','slab_mismatch','duplicate_invoice','missing_itc','gstr_mismatch') NOT NULL,
  severity ENUM('low','medium','high') NOT NULL,
  message TEXT NOT NULL,
  resolved BOOLEAN DEFAULT FALSE,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (invoice_id) REFERENCES invoices(id) ON DELETE CASCADE,
  INDEX idx_invoice (invoice_id),
  INDEX idx_unresolved (resolved, severity)
);

CREATE TABLE IF NOT EXISTS gstr_filings (
  id INT PRIMARY KEY AUTO_INCREMENT,
  business_id INT NOT NULL,
  return_type ENUM('GSTR1','GSTR3B') NOT NULL,
  period VARCHAR(7) NOT NULL, -- Format: YYYY-MM
  filed_data JSON NOT NULL,
  filed_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (business_id) REFERENCES businesses(id) ON DELETE CASCADE,
  UNIQUE KEY uq_business_period (business_id, return_type, period)
);

CREATE TABLE IF NOT EXISTS hsn_sac_rates (
  hsn_sac_code VARCHAR(10) PRIMARY KEY,
  description VARCHAR(255),
  expected_gst_rate DECIMAL(5,2) NOT NULL,
  last_updated TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
);

-- ==========================================
-- SALARIED INDIVIDUAL & ITR DEDUCTIONS TABLES
-- ==========================================

CREATE TABLE IF NOT EXISTS salaried_users (
  id INT PRIMARY KEY AUTO_INCREMENT,
  name VARCHAR(255) NOT NULL,
  pan VARCHAR(10) UNIQUE NOT NULL,
  email VARCHAR(255) UNIQUE NOT NULL,
  whatsapp_number VARCHAR(15) UNIQUE NOT NULL,
  employer_name VARCHAR(255),
  annual_ctc DECIMAL(12,2),
  ca_id INT NULL,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (ca_id) REFERENCES accountants(id) ON DELETE SET NULL,
  INDEX idx_salaried_pan (pan),
  INDEX idx_salaried_phone (whatsapp_number)
);

CREATE TABLE IF NOT EXISTS tax_deductions_locker (
  id INT PRIMARY KEY AUTO_INCREMENT,
  user_id INT NOT NULL,
  category ENUM(
    '80C_elss',
    '80C_lic',
    '80C_ppf',
    '80D_health_insurance',
    '80G_donation',
    'hra_rent_receipt',
    'education_loan',
    'home_loan_interest',
    'other'
  ) NOT NULL,
  financial_year VARCHAR(9) NOT NULL, -- e.g. '2026-2027'
  title VARCHAR(255) NOT NULL,
  amount DECIMAL(12,2) NOT NULL,
  institution_or_landlord_pan VARCHAR(10),
  receipt_date DATE,
  document_url VARCHAR(500),
  confidence_score DECIMAL(3,2) DEFAULT 0.95,
  verified_status ENUM('pending', 'verified', 'rejected') DEFAULT 'verified',
  raw_extracted_json JSON,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (user_id) REFERENCES salaried_users(id) ON DELETE CASCADE,
  INDEX idx_user_fy (user_id, financial_year),
  INDEX idx_category (category)
);

CREATE TABLE IF NOT EXISTS form16_records (
  id INT PRIMARY KEY AUTO_INCREMENT,
  user_id INT NOT NULL,
  financial_year VARCHAR(9) NOT NULL,
  employer_name VARCHAR(255) NOT NULL,
  employer_tan VARCHAR(10) NOT NULL,
  gross_salary DECIMAL(12,2) NOT NULL,
  standard_deduction DECIMAL(12,2) DEFAULT 75000.00,
  exemptions_total DECIMAL(12,2) DEFAULT 0.00,
  taxable_salary DECIMAL(12,2) NOT NULL,
  tds_deducted DECIMAL(12,2) NOT NULL,
  raw_extracted_json JSON,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (user_id) REFERENCES salaried_users(id) ON DELETE CASCADE,
  UNIQUE KEY uq_user_fy_form16 (user_id, financial_year)
);

CREATE TABLE IF NOT EXISTS itr_filings (
  id INT PRIMARY KEY AUTO_INCREMENT,
  user_id INT NOT NULL,
  assessment_year VARCHAR(9) NOT NULL, -- e.g. '2027-2028'
  regime_selected ENUM('old', 'new') NOT NULL,
  total_income DECIMAL(12,2) NOT NULL,
  total_deductions DECIMAL(12,2) NOT NULL,
  net_taxable_income DECIMAL(12,2) NOT NULL,
  tax_payable DECIMAL(12,2) NOT NULL,
  tds_credited DECIMAL(12,2) NOT NULL,
  balance_payable DECIMAL(12,2) DEFAULT 0.00,
  refund_due DECIMAL(12,2) DEFAULT 0.00,
  filing_status ENUM('draft', 'ready_for_upload', 'filed') DEFAULT 'draft',
  itr_json_payload JSON,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (user_id) REFERENCES salaried_users(id) ON DELETE CASCADE,
  INDEX idx_user_ay (user_id, assessment_year)
);

CREATE TABLE IF NOT EXISTS gstr2b_uploads (
  id INT PRIMARY KEY AUTO_INCREMENT,
  business_id INT NOT NULL,
  filing_period VARCHAR(10) NOT NULL, -- e.g. '072026'
  total_records INT DEFAULT 0,
  total_itc_available DECIMAL(15,2) DEFAULT 0.00,
  raw_json_data LONGTEXT NULL,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (business_id) REFERENCES businesses(id) ON DELETE CASCADE,
  INDEX idx_biz_fp (business_id, filing_period)
);

CREATE TABLE IF NOT EXISTS gstr2b_invoices (
  id INT PRIMARY KEY AUTO_INCREMENT,
  upload_id INT NOT NULL,
  supplier_gstin VARCHAR(15) NOT NULL,
  supplier_name VARCHAR(255) NULL,
  invoice_number VARCHAR(100) NOT NULL,
  invoice_date DATE NOT NULL,
  invoice_value DECIMAL(15,2) NOT NULL,
  taxable_value DECIMAL(15,2) NOT NULL,
  cgst_amount DECIMAL(15,2) DEFAULT 0.00,
  sgst_amount DECIMAL(15,2) DEFAULT 0.00,
  igst_amount DECIMAL(15,2) DEFAULT 0.00,
  itc_availability VARCHAR(10) DEFAULT 'Y',
  match_status ENUM('matched', 'in_books_missing_in_2b', 'in_2b_missing_in_books', 'mismatch_value') DEFAULT 'in_2b_missing_in_books',
  matched_invoice_id INT NULL,
  ims_action ENUM('PENDING', 'ACCEPTED', 'REJECTED') DEFAULT 'PENDING',
  ims_action_at TIMESTAMP NULL,
  ims_action_by VARCHAR(100) NULL,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (upload_id) REFERENCES gstr2b_uploads(id) ON DELETE CASCADE,
  INDEX idx_supplier_inv (supplier_gstin, invoice_number)
);

CREATE TABLE IF NOT EXISTS staff_time_logs (
  id INT PRIMARY KEY AUTO_INCREMENT,
  ca_id INT NOT NULL,
  business_id INT NOT NULL,
  user_id INT NOT NULL,
  user_name VARCHAR(120) NULL,
  user_role VARCHAR(40) NULL,
  task_type VARCHAR(60) DEFAULT 'GST_COMPLIANCE',
  started_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  ended_at TIMESTAMP NULL,
  duration_seconds INT DEFAULT 0,
  status ENUM('running', 'completed') DEFAULT 'running',
  INDEX idx_staff_timer_biz (ca_id, business_id)
);

CREATE TABLE IF NOT EXISTS ca_firm_settings (
  id INT PRIMARY KEY AUTO_INCREMENT,
  accountant_id INT NOT NULL UNIQUE,
  firm_name VARCHAR(255) DEFAULT 'Shah & Associates, Chartered Accountants',
  icai_frn VARCHAR(50) DEFAULT '109283W',
  partner_name VARCHAR(255) DEFAULT 'CA Rajesh Shah, FCA',
  partner_membership_no VARCHAR(50) DEFAULT '048921',
  contact_phone VARCHAR(20) DEFAULT '+91 98200 12345',
  contact_email VARCHAR(255) DEFAULT 'tax@shahassociates.in',
  custom_whatsapp_signature TEXT NULL,
  tally_purchase_ledger VARCHAR(100) DEFAULT 'Purchase Account',
  tally_cgst_ledger VARCHAR(100) DEFAULT 'Input CGST @ 9%',
  tally_sgst_ledger VARCHAR(100) DEFAULT 'Input SGST @ 9%',
  tally_igst_ledger VARCHAR(100) DEFAULT 'Input IGST @ 18%',
  tally_roundoff_ledger VARCHAR(100) DEFAULT 'Round Off Account',
  updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  FOREIGN KEY (accountant_id) REFERENCES accountants(id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS audit_logs (
  id INT PRIMARY KEY AUTO_INCREMENT,
  user_id INT NULL,
  user_name VARCHAR(100) NOT NULL,
  user_role ENUM('partner_ca', 'article_assistant') NOT NULL DEFAULT 'partner_ca',
  action_type VARCHAR(100) NOT NULL,
  entity_type VARCHAR(50) NOT NULL,
  entity_id VARCHAR(50) NULL,
  description TEXT NOT NULL,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  INDEX idx_audit_created (created_at),
  INDEX idx_audit_action (action_type)
);

CREATE TABLE IF NOT EXISTS safe_pay_vouchers (
  id INT PRIMARY KEY AUTO_INCREMENT,
  invoice_id INT NOT NULL,
  business_id INT NOT NULL,
  vendor_name VARCHAR(255) NULL,
  vendor_gstin VARCHAR(15) NOT NULL,
  invoice_number VARCHAR(100) NULL,
  base_amount DECIMAL(12,2) NOT NULL,
  held_tax_amount DECIMAL(12,2) NOT NULL,
  total_amount DECIMAL(12,2) NOT NULL,
  status ENUM('active_hold', 'released_in_2b', 'disputed', 'manual_release') DEFAULT 'active_hold',
  vendor_whatsapp VARCHAR(15) NULL,
  vendor_notified_at TIMESTAMP NULL,
  released_at TIMESTAMP NULL,
  notes TEXT NULL,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (invoice_id) REFERENCES invoices(id) ON DELETE CASCADE,
  FOREIGN KEY (business_id) REFERENCES businesses(id) ON DELETE CASCADE,
  INDEX idx_vendor_gstin (vendor_gstin),
  INDEX idx_safe_pay_status (status)
);

CREATE TABLE IF NOT EXISTS monthly_client_summaries (
  id INT PRIMARY KEY AUTO_INCREMENT,
  business_id INT NOT NULL,
  period VARCHAR(20) NOT NULL,
  total_invoices INT DEFAULT 0,
  taxable_amount DECIMAL(12,2) DEFAULT 0.00,
  eligible_itc DECIMAL(12,2) DEFAULT 0.00,
  held_tax DECIMAL(12,2) DEFAULT 0.00,
  ineligible_itc DECIMAL(12,2) DEFAULT 0.00,
  rule37_at_risk_itc DECIMAL(12,2) DEFAULT 0.00,
  recipient_phone VARCHAR(20) NOT NULL,
  message_body TEXT NOT NULL,
  dispatch_status ENUM('draft', 'dispatched', 'delivered', 'failed') DEFAULT 'draft',
  dispatched_at TIMESTAMP NULL,
  meta_message_id VARCHAR(100) NULL,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (business_id) REFERENCES businesses(id) ON DELETE CASCADE,
  INDEX idx_summary_business (business_id),
  INDEX idx_summary_period (period)
);

-- Self-Learning OCR & Verified Template Memory
-- Stores ONLY human-verified (CA-confirmed) invoice extractions to prevent hallucination poisoning
CREATE TABLE IF NOT EXISTS ocr_learning_memory (
  id INT PRIMARY KEY AUTO_INCREMENT,
  business_id INT NULL,
  vendor_pattern VARCHAR(255) NOT NULL,
  normalized_vendor_name VARCHAR(255) NOT NULL,
  vendor_gstin VARCHAR(15) NULL,
  document_type ENUM('tax_invoice', 'kaccha_bill', 'thermal_receipt', 'bill_of_supply') DEFAULT 'tax_invoice',
  is_handwritten BOOLEAN DEFAULT FALSE,
  default_hsn_code VARCHAR(10) NULL,
  default_tax_rate DECIMAL(5,2) NULL,
  vernacular_aliases VARCHAR(255) NULL,
  times_verified INT DEFAULT 1,
  last_verified_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (business_id) REFERENCES businesses(id) ON DELETE CASCADE,
  INDEX idx_vendor_pattern (vendor_pattern),
  INDEX idx_vendor_gstin (vendor_gstin)
);

-- ============================================================================
-- POS & OWNER-DESIGNED BILLING ECOSYSTEM (BETA-GATED BY SUPER ADMIN)
-- ============================================================================

-- Safe additive columns on businesses for Super Admin Beta Gating
-- (Run ALTER TABLE only if upgrading an existing DB:
--  ALTER TABLE businesses ADD COLUMN pos_beta_enabled BOOLEAN DEFAULT FALSE;
--  ALTER TABLE businesses ADD COLUMN pos_reminders_beta_enabled BOOLEAN DEFAULT FALSE;
--  ALTER TABLE businesses ADD COLUMN pos_experience_mode ENUM('sahaj','retail','enterprise') DEFAULT 'sahaj';
--  ALTER TABLE businesses ADD COLUMN upi_id VARCHAR(100) NULL;)

CREATE TABLE IF NOT EXISTS pos_items (
  id INT PRIMARY KEY AUTO_INCREMENT,
  business_id INT NOT NULL,
  name VARCHAR(255) NOT NULL,
  local_name VARCHAR(255) NULL,
  barcode VARCHAR(100) NULL,
  hsn_code VARCHAR(10) NULL,
  gst_rate DECIMAL(5,2) DEFAULT 0.00,
  unit VARCHAR(30) DEFAULT 'pcs',
  pack_size DECIMAL(10,3) DEFAULT 1.000,
  mrp DECIMAL(12,2) DEFAULT 0.00,
  sale_price DECIMAL(12,2) NOT NULL,
  purchase_price DECIMAL(12,2) DEFAULT 0.00,
  stock_qty DECIMAL(12,3) DEFAULT 0.000,
  is_chutta_item BOOLEAN DEFAULT FALSE,
  color_tag VARCHAR(30) DEFAULT 'teal',
  custom_attributes JSON NULL,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  FOREIGN KEY (business_id) REFERENCES businesses(id) ON DELETE CASCADE,
  INDEX idx_pos_items_biz (business_id),
  INDEX idx_pos_items_barcode (barcode)
);

CREATE TABLE IF NOT EXISTS pos_bill_templates (
  id INT PRIMARY KEY AUTO_INCREMENT,
  business_id INT NOT NULL,
  template_name VARCHAR(120) NOT NULL,
  format ENUM('thermal_80','thermal_58','a4','a5','whatsapp_card') DEFAULT 'thermal_80',
  is_default BOOLEAN DEFAULT FALSE,
  schema_json JSON NOT NULL,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  FOREIGN KEY (business_id) REFERENCES businesses(id) ON DELETE CASCADE,
  INDEX idx_pos_tpl_biz (business_id)
);

CREATE TABLE IF NOT EXISTS pos_sales_invoices (
  id INT PRIMARY KEY AUTO_INCREMENT,
  business_id INT NOT NULL,
  invoice_no VARCHAR(64) NOT NULL,
  sale_type ENUM('chutta','full_bill','b2b_gst') DEFAULT 'full_bill',
  customer_name VARCHAR(255) NULL,
  customer_phone VARCHAR(20) NULL,
  customer_gstin VARCHAR(15) NULL,
  template_id INT NULL,
  line_items JSON NOT NULL,
  taxable_total DECIMAL(12,2) DEFAULT 0.00,
  cgst DECIMAL(12,2) DEFAULT 0.00,
  sgst DECIMAL(12,2) DEFAULT 0.00,
  igst DECIMAL(12,2) DEFAULT 0.00,
  discount DECIMAL(12,2) DEFAULT 0.00,
  grand_total DECIMAL(12,2) NOT NULL,
  payment_mode ENUM('cash','upi','udhaar','split') DEFAULT 'cash',
  payment_split JSON NULL,
  offline_uuid VARCHAR(80) NULL,
  tally_synced BOOLEAN DEFAULT FALSE,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (business_id) REFERENCES businesses(id) ON DELETE CASCADE,
  UNIQUE KEY uq_pos_offline_uuid (offline_uuid),
  INDEX idx_pos_sales_biz (business_id),
  INDEX idx_pos_sales_date (created_at)
);

CREATE TABLE IF NOT EXISTS pos_beta_telemetry (
  id INT PRIMARY KEY AUTO_INCREMENT,
  business_id INT NOT NULL,
  event_type VARCHAR(64) NOT NULL,
  meta_json JSON NULL,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (business_id) REFERENCES businesses(id) ON DELETE CASCADE,
  INDEX idx_pos_telemetry_biz (business_id)
);

CREATE TABLE IF NOT EXISTS pos_customer_reminders (
  id INT PRIMARY KEY AUTO_INCREMENT,
  business_id INT NOT NULL,
  customer_name VARCHAR(255) NOT NULL,
  customer_phone VARCHAR(20) NOT NULL,
  opted_in BOOLEAN DEFAULT TRUE,
  last_items_summary VARCHAR(500) NULL,
  cadence_days INT DEFAULT 30,
  next_reminder_date DATE NOT NULL,
  last_sent_at TIMESTAMP NULL,
  status ENUM('active','paused') DEFAULT 'active',
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (business_id) REFERENCES businesses(id) ON DELETE CASCADE,
  INDEX idx_pos_rem_biz_date (business_id, next_reminder_date)
);

-- ============================================================================
-- SMART INVENTORY & SUPPLIER RATE SHIELD (PHASE 1)
-- ============================================================================

CREATE TABLE IF NOT EXISTS inventory_skus (
  id INT PRIMARY KEY AUTO_INCREMENT,
  business_id INT NOT NULL,
  canonical_key VARCHAR(255) NOT NULL,
  sku_name VARCHAR(255) NOT NULL,
  barcode VARCHAR(100) NULL,
  hsn_code VARCHAR(10) NULL,
  category VARCHAR(100) DEFAULT 'General',
  unit_type VARCHAR(30) DEFAULT 'pcs',
  is_loose_item BOOLEAN DEFAULT FALSE,
  abc_class ENUM('A','B','C') DEFAULT 'B',
  shelf_life_days INT NULL,
  avg_reorder_days INT NULL,
  last_purchase_date DATE NULL,
  last_landing_rate DECIMAL(12,2) DEFAULT 0.00,
  last_mrp DECIMAL(12,2) DEFAULT 0.00,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  FOREIGN KEY (business_id) REFERENCES businesses(id) ON DELETE CASCADE,
  UNIQUE KEY uq_inv_sku_biz_key (business_id, canonical_key),
  INDEX idx_inv_sku_biz (business_id)
);

CREATE TABLE IF NOT EXISTS sku_aliases (
  id INT PRIMARY KEY AUTO_INCREMENT,
  business_id INT NOT NULL,
  sku_id INT NOT NULL,
  raw_ocr_name VARCHAR(255) NOT NULL,
  normalized_alias VARCHAR(255) NOT NULL,
  vendor_gstin VARCHAR(15) NULL,
  pack_multiplier DECIMAL(10,3) DEFAULT 1.000,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (business_id) REFERENCES businesses(id) ON DELETE CASCADE,
  FOREIGN KEY (sku_id) REFERENCES inventory_skus(id) ON DELETE CASCADE,
  UNIQUE KEY uq_sku_alias_biz (business_id, normalized_alias),
  INDEX idx_sku_alias_sku (sku_id)
);

CREATE TABLE IF NOT EXISTS stock_batches (
  id INT PRIMARY KEY AUTO_INCREMENT,
  business_id INT NOT NULL,
  sku_id INT NOT NULL,
  invoice_id INT NULL,
  vendor_name VARCHAR(255) NULL,
  vendor_gstin VARCHAR(15) NULL,
  batch_no VARCHAR(80) NULL,
  expiry_date DATE NULL,
  qty_in DECIMAL(12,3) NOT NULL,
  free_qty DECIMAL(12,3) DEFAULT 0.000,
  qty_remaining DECIMAL(12,3) NOT NULL,
  landing_rate DECIMAL(12,2) NOT NULL,
  mrp DECIMAL(12,2) DEFAULT 0.00,
  purchase_date DATE NOT NULL,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (business_id) REFERENCES businesses(id) ON DELETE CASCADE,
  FOREIGN KEY (sku_id) REFERENCES inventory_skus(id) ON DELETE CASCADE,
  INDEX idx_batches_biz_sku (business_id, sku_id),
  INDEX idx_batches_expiry (business_id, expiry_date)
);

CREATE TABLE IF NOT EXISTS price_history (
  id INT PRIMARY KEY AUTO_INCREMENT,
  business_id INT NOT NULL,
  sku_id INT NOT NULL,
  invoice_id INT NULL,
  vendor_name VARCHAR(255) NULL,
  vendor_gstin VARCHAR(15) NULL,
  unit_rate DECIMAL(12,2) NOT NULL,
  free_qty DECIMAL(12,3) DEFAULT 0.000,
  qty DECIMAL(12,3) DEFAULT 1.000,
  recorded_date DATE NOT NULL,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (business_id) REFERENCES businesses(id) ON DELETE CASCADE,
  FOREIGN KEY (sku_id) REFERENCES inventory_skus(id) ON DELETE CASCADE,
  INDEX idx_price_hist_biz_sku (business_id, sku_id, recorded_date)
);

CREATE TABLE IF NOT EXISTS inventory_alerts (
  id INT PRIMARY KEY AUTO_INCREMENT,
  business_id INT NOT NULL,
  sku_id INT NULL,
  invoice_id INT NULL,
  alert_type ENUM('rate_hike','scheme_drop','reorder_due','dormant_stock','expiry_soon') NOT NULL,
  severity ENUM('info','warning','critical') DEFAULT 'warning',
  title VARCHAR(255) NOT NULL,
  message_en TEXT NOT NULL,
  message_hinglish TEXT NOT NULL,
  meta_json JSON NULL,
  status ENUM('active','acknowledged','dismissed') DEFAULT 'active',
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (business_id) REFERENCES businesses(id) ON DELETE CASCADE,
  INDEX idx_inv_alerts_biz_status (business_id, status)
);

CREATE TABLE IF NOT EXISTS portal_upload_batches (
  id INT PRIMARY KEY AUTO_INCREMENT,
  ca_id INT NOT NULL,
  uploaded_by_user_id INT NULL,
  uploaded_by_role VARCHAR(50) DEFAULT 'ca',
  target_business_id INT NULL,
  upload_mode ENUM('per_client','bulk_auto_sort','register_book','legacy_opening') DEFAULT 'bulk_auto_sort',
  total_files INT DEFAULT 0,
  matched_count INT DEFAULT 0,
  ambiguous_count INT DEFAULT 0,
  unmatched_count INT DEFAULT 0,
  duplicate_count INT DEFAULT 0,
  status ENUM('processing','ready_for_review','completed') DEFAULT 'ready_for_review',
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  INDEX idx_portal_batch_ca (ca_id, created_at)
);

CREATE TABLE IF NOT EXISTS portal_triage_items (
  id INT PRIMARY KEY AUTO_INCREMENT,
  batch_id INT NOT NULL,
  file_name VARCHAR(255) NOT NULL,
  file_url VARCHAR(500) NULL,
  mime_type VARCHAR(100) NULL,
  doc_type ENUM('tax_invoice','handwritten_slip','register_page','trial_balance','unknown') DEFAULT 'tax_invoice',
  is_handwritten BOOLEAN DEFAULT FALSE,
  extracted_json JSON NULL,
  matched_business_id INT NULL,
  match_confidence INT DEFAULT 0,
  match_reason VARCHAR(100) DEFAULT 'unmatched',
  candidate_businesses_json JSON NULL,
  is_duplicate BOOLEAN DEFAULT FALSE,
  duplicate_invoice_id INT NULL,
  triage_status ENUM('auto_matched','needs_confirmation','unmatched','approved','discarded') DEFAULT 'unmatched',
  approved_invoice_id INT NULL,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (batch_id) REFERENCES portal_upload_batches(id) ON DELETE CASCADE,
  INDEX idx_triage_batch_status (batch_id, triage_status)
);

CREATE TABLE IF NOT EXISTS khata_register_entries (
  id INT PRIMARY KEY AUTO_INCREMENT,
  business_id INT NOT NULL,
  batch_id INT NULL,
  triage_item_id INT NULL,
  source_image_url VARCHAR(500) NULL,
  entry_date DATE NULL,
  party_name VARCHAR(255) NOT NULL,
  particulars VARCHAR(500) NULL,
  voucher_type ENUM('purchase','sales','receipt','payment','journal','opening_balance') DEFAULT 'journal',
  debit_amount DECIMAL(12,2) DEFAULT 0.00,
  credit_amount DECIMAL(12,2) DEFAULT 0.00,
  is_verified BOOLEAN DEFAULT FALSE,
  synced_to_tally BOOLEAN DEFAULT FALSE,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (business_id) REFERENCES businesses(id) ON DELETE CASCADE,
  INDEX idx_khata_biz_date (business_id, entry_date)
);

-- ============================================================================
-- MODULE 3: EVENT-DRIVEN CA PRACTICE BILLING, PURE-AGENT CHALLAN & 194J TDS
-- ============================================================================

CREATE TABLE IF NOT EXISTS ca_practice_billable_events (
  id INT PRIMARY KEY AUTO_INCREMENT,
  ca_id INT NOT NULL,
  business_id INT NOT NULL,
  trigger_type ENUM('RETAINER_CYCLE','OVERAGE_AUTO','NOTICE_REPLY','ADHOC_FILING') NOT NULL DEFAULT 'ADHOC_FILING',
  fee_type ENUM('PROFESSIONAL_FEE_TAXABLE','GOVT_CHALLAN_REIMBURSEMENT') NOT NULL DEFAULT 'PROFESSIONAL_FEE_TAXABLE',
  description VARCHAR(500) NOT NULL,
  sac_code VARCHAR(10) DEFAULT '998222',
  base_amount DECIMAL(12,2) NOT NULL,
  gst_rate DECIMAL(5,2) DEFAULT 18.00,
  gst_amount DECIMAL(12,2) DEFAULT 0.00,
  gross_amount DECIMAL(12,2) NOT NULL,
  tds_deductible BOOLEAN DEFAULT TRUE,
  tds_rate DECIMAL(5,2) DEFAULT 10.00,
  tds_receivable_amount DECIMAL(12,2) DEFAULT 0.00,
  net_payable_amount DECIMAL(12,2) NOT NULL,
  paid_amount DECIMAL(12,2) DEFAULT 0.00,
  upi_payment_link VARCHAR(500) NULL,
  utr_number VARCHAR(100) NULL,
  tds_26as_verified BOOLEAN DEFAULT FALSE,
  invoice_status ENUM('UNBILLED_DRAFT','SENT_WITH_UPI','PARTIAL_TDS_PENDING','PAID') DEFAULT 'UNBILLED_DRAFT',
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  FOREIGN KEY (ca_id) REFERENCES accountants(id) ON DELETE CASCADE,
  FOREIGN KEY (business_id) REFERENCES businesses(id) ON DELETE CASCADE,
  INDEX idx_practice_ca_status (ca_id, invoice_status),
  INDEX idx_practice_biz (business_id)
);

CREATE TABLE IF NOT EXISTS async_jobs (
  id VARCHAR(64) PRIMARY KEY,
  ca_id INT NOT NULL,
  job_type VARCHAR(64) NOT NULL,
  status ENUM('queued','processing','completed','failed') DEFAULT 'queued',
  progress INT DEFAULT 0,
  payload_json JSON NULL,
  result_json JSON NULL,
  error_message TEXT NULL,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  INDEX idx_async_jobs_ca (ca_id, status)
);

