const express = require('express');
const {
  calculatePracticeBillAmounts,
  buildUpiPaymentLink,
  evaluateRetainerOverage,
  applyTdsSettlement
} = require('../services/practiceBillingEngine');

/**
 * Event-Driven CA Practice Billing, Pure-Agent Challan Split & 194J TDS Router
 */
function createPracticeBillingRouter({
  getDbPool,
  getIsDbMockMode,
  mockDb,
  authenticateToken,
  canAccessBusiness,
  sendWhatsAppMessage
}) {
  const router = express.Router();

  function getCaId(req) {
    return req.ca?.id || req.user?.id || 1;
  }

  async function ensureBusinessAccess(req, businessId) {
    const isDbMockMode = getIsDbMockMode();
    if (isDbMockMode) {
      const biz = (mockDb.businesses || []).find(b => Number(b.id) === Number(businessId));
      if (!biz) return { ok: false, status: 404, error: 'Client business not found' };
      if (canAccessBusiness && !(await canAccessBusiness(req, biz))) {
        return { ok: false, status: 403, error: 'Access denied: Business belongs to another tenant' };
      }
      return { ok: true, business: biz };
    }
    const dbPool = getDbPool();
    const [rows] = await dbPool.query('SELECT * FROM businesses WHERE id = ?', [businessId]);
    if (rows.length === 0) return { ok: false, status: 404, error: 'Client business not found' };
    if (canAccessBusiness && !(await canAccessBusiness(req, rows[0]))) {
      return { ok: false, status: 403, error: 'Access denied: Business belongs to another tenant' };
    }
    return { ok: true, business: rows[0] };
  }

  // 1. GET Practice Billable Events & Summary KPIs
  router.get('/events', authenticateToken, async (req, res) => {
    const isDbMockMode = getIsDbMockMode();
    const dbPool = getDbPool();
    const caId = getCaId(req);
    const { business_id, invoice_status, trigger_type } = req.query;

    try {
      let events = [];
      if (isDbMockMode) {
        if (!mockDb.ca_practice_billable_events) mockDb.ca_practice_billable_events = [];
        events = mockDb.ca_practice_billable_events.filter(e => {
          if (req.role !== 'super_admin' && Number(e.ca_id) !== Number(caId)) return false;
          if (business_id && Number(e.business_id) !== Number(business_id)) return false;
          if (invoice_status && invoice_status !== 'all' && e.invoice_status !== invoice_status) return false;
          if (trigger_type && trigger_type !== 'all' && e.trigger_type !== trigger_type) return false;
          return true;
        });
        events = events.map(e => {
          const biz = (mockDb.businesses || []).find(b => Number(b.id) === Number(e.business_id));
          return { ...e, business_name: biz?.name || e.business_name || `Client #${e.business_id}` };
        });
      } else {
        let query = `
          SELECT pe.*, b.name AS business_name, b.gstin AS business_gstin
          FROM ca_practice_billable_events pe
          JOIN businesses b ON pe.business_id = b.id
          WHERE 1=1
        `;
        const params = [];
        if (req.role !== 'super_admin') {
          query += ' AND pe.ca_id = ?';
          params.push(caId);
        }
        if (business_id) {
          query += ' AND pe.business_id = ?';
          params.push(business_id);
        }
        if (invoice_status && invoice_status !== 'all') {
          query += ' AND pe.invoice_status = ?';
          params.push(invoice_status);
        }
        if (trigger_type && trigger_type !== 'all') {
          query += ' AND pe.trigger_type = ?';
          params.push(trigger_type);
        }
        query += ' ORDER BY pe.created_at DESC';
        const [rows] = await dbPool.query(query, params);
        events = rows;
      }

      const summary = {
        unbilled_draft_total: Number(events.filter(e => e.invoice_status === 'UNBILLED_DRAFT').reduce((s, e) => s + Number(e.net_payable_amount || 0), 0).toFixed(2)),
        sent_upi_total: Number(events.filter(e => e.invoice_status === 'SENT_WITH_UPI').reduce((s, e) => s + Number(e.net_payable_amount || 0), 0).toFixed(2)),
        tds_pending_total: Number(events.filter(e => e.invoice_status === 'PARTIAL_TDS_PENDING').reduce((s, e) => s + Number(e.tds_receivable_amount || 0), 0).toFixed(2)),
        collected_total: Number(events.reduce((s, e) => s + Number(e.paid_amount || 0), 0).toFixed(2)),
        total_events: events.length
      };

      res.json({ success: true, summary, events });
    } catch (err) {
      console.error('[Practice Billing List Error]', err.message);
      res.status(500).json({ error: 'Failed to load practice billable events' });
    }
  });

  // 2. POST Create Billable Event (Professional Fee or Pure-Agent Govt Challan)
  router.post('/events', authenticateToken, async (req, res) => {
    const isDbMockMode = getIsDbMockMode();
    const dbPool = getDbPool();
    const caId = getCaId(req);
    const {
      business_id,
      trigger_type = 'ADHOC_FILING',
      fee_type = 'PROFESSIONAL_FEE_TAXABLE',
      description,
      base_amount,
      gst_rate = 18,
      tds_deductible = true,
      tds_rate = 10
    } = req.body;

    if (!business_id || !description || !base_amount) {
      return res.status(400).json({ error: 'business_id, description, and base_amount are required' });
    }

    const access = await ensureBusinessAccess(req, business_id);
    if (!access.ok) return res.status(access.status).json({ error: access.error });

    const calc = calculatePracticeBillAmounts({
      baseAmount: base_amount,
      feeType: fee_type,
      gstRate: gst_rate,
      tdsDeductible: tds_deductible,
      tdsRate: tds_rate
    });

    const upiLink = buildUpiPaymentLink({
      payeeName: req.user?.firm_name || 'CA Practice Desk',
      amount: calc.net_payable_amount,
      note: `${access.business.name}: ${description}`
    });

    try {
      if (isDbMockMode) {
        if (!mockDb.ca_practice_billable_events) mockDb.ca_practice_billable_events = [];
        const newEvent = {
          id: mockDb.ca_practice_billable_events.length + 1,
          ca_id: caId,
          business_id: Number(business_id),
          business_name: access.business.name,
          trigger_type,
          ...calc,
          description,
          paid_amount: 0,
          upi_payment_link: upiLink,
          utr_number: null,
          tds_26as_verified: false,
          invoice_status: 'UNBILLED_DRAFT',
          created_at: new Date().toISOString()
        };
        mockDb.ca_practice_billable_events.unshift(newEvent);
        return res.status(201).json({ success: true, event: newEvent });
      }

      const [result] = await dbPool.query(`
        INSERT INTO ca_practice_billable_events
        (ca_id, business_id, trigger_type, fee_type, description, sac_code, base_amount, gst_rate, gst_amount, gross_amount, tds_deductible, tds_rate, tds_receivable_amount, net_payable_amount, upi_payment_link, invoice_status)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'UNBILLED_DRAFT')
      `, [
        caId, business_id, trigger_type, calc.fee_type, description, calc.sac_code,
        calc.base_amount, calc.gst_rate, calc.gst_amount, calc.gross_amount,
        calc.tds_deductible ? 1 : 0, calc.tds_rate, calc.tds_receivable_amount,
        calc.net_payable_amount, upiLink
      ]);

      const [rows] = await dbPool.query('SELECT * FROM ca_practice_billable_events WHERE id = ?', [result.insertId]);
      res.status(201).json({ success: true, event: { ...rows[0], business_name: access.business.name } });
    } catch (err) {
      console.error('[Practice Billing Create Error]', err.message);
      res.status(500).json({ error: 'Failed to create billable event' });
    }
  });

  // 3. POST Evaluate Retainer Overages across CA's clients
  router.post('/events/evaluate-overage', authenticateToken, async (req, res) => {
    const isDbMockMode = getIsDbMockMode();
    const dbPool = getDbPool();
    const caId = getCaId(req);

    try {
      const businesses = isDbMockMode
        ? (mockDb.businesses || []).filter(b => req.role === 'super_admin' || Number(b.ca_id) === Number(caId))
        : (await dbPool.query('SELECT * FROM businesses WHERE ca_id = ?', [caId]))[0];

      const created = [];
      for (const biz of businesses) {
        const evalRes = evaluateRetainerOverage(biz);
        if (!evalRes.is_over_limit || evalRes.overage_amount <= 0) continue;

        const calc = calculatePracticeBillAmounts({
          baseAmount: evalRes.overage_amount,
          feeType: 'PROFESSIONAL_FEE_TAXABLE',
          gstRate: 18,
          tdsDeductible: true,
          tdsRate: 10
        });
        const desc = `Retainer Overage: ${evalRes.overage_units} extra vouchers @ ₹${evalRes.overage_rate}/voucher (Limit: ${evalRes.included_voucher_limit})`;
        const upiLink = buildUpiPaymentLink({
          payeeName: req.user?.firm_name || 'CA Practice Desk',
          amount: calc.net_payable_amount,
          note: `${biz.name} Retainer Overage`
        });

        if (isDbMockMode) {
          if (!mockDb.ca_practice_billable_events) mockDb.ca_practice_billable_events = [];
          const newEvt = {
            id: mockDb.ca_practice_billable_events.length + 1,
            ca_id: caId,
            business_id: biz.id,
            business_name: biz.name,
            trigger_type: 'OVERAGE_AUTO',
            ...calc,
            description: desc,
            paid_amount: 0,
            upi_payment_link: upiLink,
            tds_26as_verified: false,
            invoice_status: 'UNBILLED_DRAFT',
            created_at: new Date().toISOString()
          };
          mockDb.ca_practice_billable_events.unshift(newEvt);
          created.push(newEvt);
        } else {
          const [ins] = await dbPool.query(`
            INSERT INTO ca_practice_billable_events
            (ca_id, business_id, trigger_type, fee_type, description, sac_code, base_amount, gst_rate, gst_amount, gross_amount, tds_deductible, tds_rate, tds_receivable_amount, net_payable_amount, upi_payment_link, invoice_status)
            VALUES (?, ?, 'OVERAGE_AUTO', ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'UNBILLED_DRAFT')
          `, [
            caId, biz.id, calc.fee_type, desc, calc.sac_code, calc.base_amount,
            calc.gst_rate, calc.gst_amount, calc.gross_amount, calc.tds_deductible ? 1 : 0,
            calc.tds_rate, calc.tds_receivable_amount, calc.net_payable_amount, upiLink
          ]);
          created.push({ id: ins.insertId, business_id: biz.id, business_name: biz.name, ...calc, description: desc });
        }
      }

      res.json({ success: true, created_count: created.length, created });
    } catch (err) {
      console.error('[Evaluate Overage Error]', err.message);
      res.status(500).json({ error: 'Failed to evaluate retainer overages' });
    }
  });

  // 4. POST Send Proforma + UPI Link via WhatsApp
  router.post('/events/:id/send-proforma', authenticateToken, async (req, res) => {
    const isDbMockMode = getIsDbMockMode();
    const dbPool = getDbPool();
    const eventId = parseInt(req.params.id, 10);

    try {
      let event = null;
      let biz = null;
      if (isDbMockMode) {
        event = (mockDb.ca_practice_billable_events || []).find(e => e.id === eventId);
        if (!event) return res.status(404).json({ error: 'Billable event not found' });
        const access = await ensureBusinessAccess(req, event.business_id);
        if (!access.ok) return res.status(access.status).json({ error: access.error });
        biz = access.business;
        event.invoice_status = 'SENT_WITH_UPI';
      } else {
        const [rows] = await dbPool.query('SELECT * FROM ca_practice_billable_events WHERE id = ?', [eventId]);
        if (rows.length === 0) return res.status(404).json({ error: 'Billable event not found' });
        event = rows[0];
        const access = await ensureBusinessAccess(req, event.business_id);
        if (!access.ok) return res.status(access.status).json({ error: access.error });
        biz = access.business;
        await dbPool.query("UPDATE ca_practice_billable_events SET invoice_status = 'SENT_WITH_UPI' WHERE id = ?", [eventId]);
        event.invoice_status = 'SENT_WITH_UPI';
      }

      const isChallan = event.fee_type === 'GOVT_CHALLAN_REIMBURSEMENT';
      const proformaMsg =
        `🧾 *Proforma Fee Note — ${req.user?.firm_name || 'CA Practice Desk'}*\n\n` +
        `Client: *${biz.name}*\n` +
        `Particulars: ${event.description}\n` +
        `Category: ${isChallan ? 'Govt Challan Reimbursement (Pure Agent — 0% GST)' : `Professional Fee (SAC ${event.sac_code})`}\n` +
        `Base Amount: ₹${Number(event.base_amount).toLocaleString('en-IN')}\n` +
        (!isChallan ? `GST (${event.gst_rate}%): ₹${Number(event.gst_amount).toLocaleString('en-IN')}\n` : '') +
        (event.tds_deductible ? `Less 10% TDS u/s 194J: -₹${Number(event.tds_receivable_amount).toLocaleString('en-IN')}\n` : '') +
        `*Net Payable via UPI: ₹${Number(event.net_payable_amount).toLocaleString('en-IN')}*\n\n` +
        `Pay Link: ${event.upi_payment_link}`;

      if (sendWhatsAppMessage && biz.whatsapp_number) {
        try {
          await sendWhatsAppMessage(biz.whatsapp_number, proformaMsg);
        } catch (e) {
          console.warn('[Proforma WhatsApp Dispatch Warning]:', e.message);
        }
      }

      res.json({ success: true, event, proforma_message: proformaMsg });
    } catch (err) {
      console.error('[Send Proforma Error]', err.message);
      res.status(500).json({ error: 'Failed to send proforma invoice' });
    }
  });

  // 5. POST Record TDS-Aware Settlement (Net of 10% 194J TDS)
  router.post('/events/:id/settle', authenticateToken, async (req, res) => {
    const isDbMockMode = getIsDbMockMode();
    const dbPool = getDbPool();
    const eventId = parseInt(req.params.id, 10);
    const { paid_amount, tds_deducted, utr_number } = req.body;

    try {
      if (isDbMockMode) {
        const event = (mockDb.ca_practice_billable_events || []).find(e => e.id === eventId);
        if (!event) return res.status(404).json({ error: 'Billable event not found' });
        const access = await ensureBusinessAccess(req, event.business_id);
        if (!access.ok) return res.status(access.status).json({ error: access.error });

        const updated = applyTdsSettlement(event, {
          paidAmount: paid_amount ?? event.net_payable_amount,
          tdsDeducted: tds_deducted,
          utrNumber: utr_number
        });
        Object.assign(event, updated);
        return res.json({ success: true, event });
      }

      const [rows] = await dbPool.query('SELECT * FROM ca_practice_billable_events WHERE id = ?', [eventId]);
      if (rows.length === 0) return res.status(404).json({ error: 'Billable event not found' });
      const event = rows[0];
      const access = await ensureBusinessAccess(req, event.business_id);
      if (!access.ok) return res.status(access.status).json({ error: access.error });

      const updated = applyTdsSettlement(event, {
        paidAmount: paid_amount ?? event.net_payable_amount,
        tdsDeducted: tds_deducted,
        utrNumber: utr_number
      });

      await dbPool.query(`
        UPDATE ca_practice_billable_events
        SET paid_amount = ?, tds_receivable_amount = ?, utr_number = ?, invoice_status = ?
        WHERE id = ?
      `, [updated.paid_amount, updated.tds_receivable_amount, updated.utr_number, updated.invoice_status, eventId]);

      res.json({ success: true, event: { ...event, ...updated } });
    } catch (err) {
      console.error('[Settle Event Error]', err.message);
      res.status(500).json({ error: 'Failed to record settlement' });
    }
  });

  // 6. POST Verify 194J TDS Credit in Form 26AS / AIS
  router.post('/events/:id/verify-26as', authenticateToken, async (req, res) => {
    const isDbMockMode = getIsDbMockMode();
    const dbPool = getDbPool();
    const eventId = parseInt(req.params.id, 10);

    try {
      if (isDbMockMode) {
        const event = (mockDb.ca_practice_billable_events || []).find(e => e.id === eventId);
        if (!event) return res.status(404).json({ error: 'Billable event not found' });
        const access = await ensureBusinessAccess(req, event.business_id);
        if (!access.ok) return res.status(access.status).json({ error: access.error });
        event.tds_26as_verified = true;
        event.invoice_status = 'PAID';
        return res.json({ success: true, event });
      }

      const [rows] = await dbPool.query('SELECT * FROM ca_practice_billable_events WHERE id = ?', [eventId]);
      if (rows.length === 0) return res.status(404).json({ error: 'Billable event not found' });
      const access = await ensureBusinessAccess(req, rows[0].business_id);
      if (!access.ok) return res.status(access.status).json({ error: access.error });

      await dbPool.query(
        "UPDATE ca_practice_billable_events SET tds_26as_verified = TRUE, invoice_status = 'PAID' WHERE id = ?",
        [eventId]
      );
      res.json({ success: true, event: { ...rows[0], tds_26as_verified: true, invoice_status: 'PAID' } });
    } catch (err) {
      console.error('[Verify 26AS Error]', err.message);
      res.status(500).json({ error: 'Failed to verify 26AS TDS credit' });
    }
  });

  // 7. GET Per-Client Retainer Plan Config
  router.get('/retainer/:businessId', authenticateToken, async (req, res) => {
    const access = await ensureBusinessAccess(req, req.params.businessId);
    if (!access.ok) return res.status(access.status).json({ error: access.error });
    const raw = access.business.retainer_plan_json;
    const plan = typeof raw === 'string' ? JSON.parse(raw || '{}') : (raw || {});
    const retainer = {
      included_voucher_limit: Number(plan.included_voucher_limit ?? 100),
      overage_rate: Number(plan.overage_rate ?? 15),
      monthly_retainer_fee: Number(plan.monthly_retainer_fee ?? 3500),
      notice_reply_fee: Number(plan.notice_reply_fee ?? 2500),
      gst_filing_fee: Number(plan.gst_filing_fee ?? 1500)
    };
    res.json({
      success: true,
      business_id: access.business.id,
      business_name: access.business.name,
      monthly_invoices_count: Number(access.business.monthly_invoices_count || 0),
      retainer
    });
  });

  // 8. PUT Update Per-Client Retainer Plan Config
  router.put('/retainer/:businessId', authenticateToken, async (req, res) => {
    const isDbMockMode = getIsDbMockMode();
    const dbPool = getDbPool();
    const access = await ensureBusinessAccess(req, req.params.businessId);
    if (!access.ok) return res.status(access.status).json({ error: access.error });

    const body = req.body?.retainer || req.body || {};
    const retainer = {
      included_voucher_limit: Math.max(1, Number(body.included_voucher_limit ?? 100)),
      overage_rate: Math.max(0, Number(body.overage_rate ?? 15)),
      monthly_retainer_fee: Math.max(0, Number(body.monthly_retainer_fee ?? 3500)),
      notice_reply_fee: Math.max(0, Number(body.notice_reply_fee ?? 2500)),
      gst_filing_fee: Math.max(0, Number(body.gst_filing_fee ?? 1500))
    };

    try {
      if (isDbMockMode || !dbPool) {
        access.business.retainer_plan_json = retainer;
      } else {
        await dbPool.query(
          'UPDATE businesses SET retainer_plan_json = ? WHERE id = ?',
          [JSON.stringify(retainer), access.business.id]
        );
      }
      res.json({ success: true, business_id: access.business.id, retainer });
    } catch (err) {
      res.status(500).json({ error: err.message });
    }
  });

  // 9. WOW #1: Client Margin & Leakage X-Ray (Retainer + Billed vs Staff Hours Cost + Unbilled Leakage)
  router.get('/margin-xray', authenticateToken, async (req, res) => {
    const isDbMockMode = getIsDbMockMode();
    const dbPool = getDbPool();
    const caId = getCaId(req);
    const hourlyCost = Math.max(100, Number(req.query.hourly_cost || 450));

    try {
      const businesses = (isDbMockMode || !dbPool)
        ? (mockDb.businesses || []).filter(b => req.role === 'super_admin' || Number(b.ca_id) === Number(caId))
        : (await dbPool.query('SELECT * FROM businesses WHERE ca_id = ?', [caId]))[0];

      const events = (isDbMockMode || !dbPool)
        ? (mockDb.ca_practice_billable_events || [])
        : (await dbPool.query('SELECT * FROM ca_practice_billable_events WHERE ca_id = ?', [caId]))[0];

      const timeLogs = (isDbMockMode || !dbPool)
        ? (mockDb.staff_time_logs || [])
        : (await dbPool.query('SELECT * FROM staff_time_logs WHERE ca_id = ?', [caId]))[0];

      const rows = businesses.map((biz) => {
        const rawPlan = biz.retainer_plan_json;
        const plan = typeof rawPlan === 'string' ? JSON.parse(rawPlan || '{}') : (rawPlan || {});
        const retainerFee = Number(plan.monthly_retainer_fee ?? 3500);
        const overageInfo = evaluateRetainerOverage(biz);

        const bizEvents = events.filter(e => Number(e.business_id) === Number(biz.id));
        const unbilledDrafts = bizEvents
          .filter(e => e.invoice_status === 'UNBILLED_DRAFT')
          .reduce((s, e) => s + Number(e.base_amount || 0), 0);
        const billedOrPaid = bizEvents
          .filter(e => e.invoice_status !== 'UNBILLED_DRAFT')
          .reduce((s, e) => s + Number(e.base_amount || 0), 0);

        const totalSec = timeLogs
          .filter(t => Number(t.business_id) === Number(biz.id))
          .reduce((s, t) => s + Number(t.duration_seconds || 0), 0);
        const staffHours = Number((totalSec / 3600).toFixed(2));
        const staffCost = Number((staffHours * hourlyCost).toFixed(2));

        const recognizedRevenue = Number((retainerFee + billedOrPaid).toFixed(2));
        const netMargin = Number((recognizedRevenue - staffCost).toFixed(2));
        const potentialLeakage = Number((unbilledDrafts + (overageInfo.is_over_limit && unbilledDrafts === 0 ? overageInfo.overage_amount : 0)).toFixed(2));

        return {
          business_id: biz.id,
          business_name: biz.name,
          gstin: biz.gstin || null,
          monthly_retainer_fee: retainerFee,
          billed_addon_revenue: Number(billedOrPaid.toFixed(2)),
          unbilled_leakage: potentialLeakage,
          staff_hours: staffHours,
          staff_cost: staffCost,
          net_margin_inr: netMargin,
          margin_status: netMargin < 0 ? 'LOSS_MAKING' : (potentialLeakage > 0 ? 'LEAKAGE_DETECTED' : 'HEALTHY')
        };
      }).sort((a, b) => a.net_margin_inr - b.net_margin_inr);

      res.json({
        success: true,
        hourly_cost_inr: hourlyCost,
        total_leakage_recoverable: Number(rows.reduce((s, r) => s + r.unbilled_leakage, 0).toFixed(2)),
        loss_making_clients: rows.filter(r => r.margin_status === 'LOSS_MAKING').length,
        clients: rows
      });
    } catch (err) {
      res.status(500).json({ error: err.message });
    }
  });

  return router;
}

module.exports = createPracticeBillingRouter;
