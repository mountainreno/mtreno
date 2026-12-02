/* Standard terms & conditions for MTreno estimates.
   Two payment plans share every section except "Payment schedule".
   {company} and {license} are filled in from Settings when the terms are used. */
(function () {
  const pay = {
    '40/40/20':
`2. PAYMENT SCHEDULE (40 / 40 / 20)
a) Deposit – 40% of the contract price is due when this agreement is signed. Work is scheduled and materials are ordered once the deposit is received.
b) Progress payment – 40% of the contract price is due at the project midpoint, when rough-in/demolition and the main installation phase are substantially complete. {company} will notify you when this milestone is reached.
c) Final payment – the remaining 20% is due upon substantial completion of the work, at the final walk-through. Minor punch-list items do not delay final payment; they will be completed promptly.
d) Approved change orders are added to the contract price and are due with the next scheduled payment, unless the change order states otherwise.`,
    '50/50':
`2. PAYMENT SCHEDULE (50 / 50)
a) Deposit – 50% of the contract price is due when this agreement is signed. Work is scheduled and materials are ordered once the deposit is received.
b) Final payment – the remaining 50% is due upon substantial completion of the work, at the final walk-through. Minor punch-list items do not delay final payment; they will be completed promptly.
c) Approved change orders are added to the contract price and are due with the final payment, unless the change order states otherwise.`
  };

  const body = plan =>
`TERMS AND CONDITIONS

1. AGREEMENT AND SCOPE OF WORK
This estimate, once signed by the customer ("Customer"), becomes the agreement between Customer and {company} ("Contractor"). Contractor will furnish the labor and materials described in this estimate. Any work, material or service not listed is not included. Prices are valid for 30 days from the estimate date unless stated otherwise.

${pay[plan]}

3. PAYMENT METHODS AND LATE PAYMENTS
Payments may be made by check, cash, Zelle or bank transfer. Balances not paid within 10 days of the due date accrue a late charge of 1% per month on the unpaid balance. Customer is responsible for any returned-payment fees and reasonable costs of collection. Contractor may pause work while any payment is past due, and the schedule will be extended accordingly.

4. CHANGES TO THE WORK
Any change to the scope, materials, quantities or schedule must be agreed in a written change order signed (electronically or on paper) by Customer before the changed work begins. Each change order states the price and any schedule impact and becomes part of this agreement once signed.

5. HIDDEN OR UNFORESEEN CONDITIONS
This estimate is based on visible conditions at the time of the walk-through. If concealed conditions are found after work begins — including but not limited to rot, water damage, mold, pest damage, structural defects, outdated or unsafe wiring or plumbing, or suspected asbestos or lead paint — Contractor will stop the affected work, notify Customer, and provide a change order before proceeding. Testing or abatement of hazardous materials is not included and, if required, will be performed by a licensed specialist at Customer's expense.

6. MATERIALS AND SELECTIONS
Customer is responsible for final selections (colors, styles, fixtures) in time to keep the project on schedule. Special-order and custom materials are non-returnable once ordered, and their cost is non-refundable. Natural materials (wood, stone, tile) vary in color and grain; such variation is not a defect. Materials remain the property of Contractor until paid for in full. If Customer supplies materials, Contractor is not responsible for their quality, quantity, delivery delays or warranty, and only Contractor's installation labor is warranted.

7. SCHEDULE AND DELAYS
Start and completion dates are estimates. Contractor is not liable for delays caused by weather, material shortages or shipping delays, inspections, utility companies, changes requested by Customer, hidden conditions, or other causes beyond Contractor's reasonable control. Contractor will keep Customer informed of any significant delay.

8. PERMITS AND CODES
Unless stated otherwise in this estimate, Contractor will obtain building permits required for the work, and permit fees are included in or added to the contract price as listed. All work will be performed in a workmanlike manner and in accordance with applicable building codes in effect at the time of the work.

9. CUSTOMER RESPONSIBILITIES AND SITE ACCESS
Customer will provide reasonable access to the work area during normal working hours, access to electricity and water at no charge, and a clear work area (furniture, valuables and personal items removed). Pets and children must be kept away from the work area for their safety. Contractor will protect adjacent surfaces with reasonable care and leave the work area broom-clean at the end of the project.

10. WARRANTY
Contractor warrants its workmanship against defects for one (1) year from the date of substantial completion. Manufacturer warranties on products and materials are passed through to Customer. This warranty does not cover normal wear and tear, settling, minor cracks in drywall, grout or caulking caused by normal movement, damage from misuse, neglect, accidents, water or weather events, alterations or repairs by others, or Customer-supplied materials. Warranty service requires that the contract balance be paid in full.

11. INSURANCE AND REGISTRATION
Contractor maintains general liability insurance and is registered with the State of Idaho (Registration/License #{license}). Proof of insurance is available on request.

12. IDAHO HOMEOWNER DISCLOSURES (Idaho Code § 45-525)
For residential projects over $2,000, Customer is advised of the following rights: (a) the right, at Customer's reasonable expense, to require Contractor to obtain lien waivers from any subcontractors, material suppliers and rental equipment providers; (b) the right to receive from Contractor proof that Contractor has general liability insurance, including completed-operations coverage, and worker's compensation insurance where required; (c) the opportunity to purchase an extended policy of title insurance covering certain unrecorded liens; and (d) the right to require, at Customer's expense, a surety bond up to the value of the project. Before final payment, Contractor will provide a list of subcontractors, suppliers and equipment providers who furnished more than $500 of labor or materials to the project. Customer acknowledges receipt of this disclosure by signing this estimate. Any person who furnishes labor or materials to the property and is not paid may have a right to file a lien against the property.

13. CANCELLATION
If this agreement was signed at Customer's home, Customer may cancel within three (3) business days of signing by written notice to Contractor and receive a full refund of any deposit. After that period, if Customer cancels, Customer is responsible for work completed to date, materials ordered or delivered (including non-refundable special orders), and reasonable restocking or administrative costs; any remaining deposit balance will be refunded.

14. DISPUTES
The parties agree to try in good faith to resolve any disagreement by direct discussion first. This agreement is governed by the laws of the State of Idaho. In any legal action to enforce this agreement, the prevailing party is entitled to reasonable attorney fees and costs.

15. PHOTOS
Contractor may photograph the work for its records and marketing. Photos will not show house numbers, personal belongings or people without Customer's permission. Customer may opt out by telling Contractor in writing.

16. ENTIRE AGREEMENT
This estimate, its terms and conditions, and any signed change orders are the entire agreement between Customer and Contractor and replace any prior verbal or written understandings. If any part of this agreement is found unenforceable, the rest remains in effect.

By signing, Customer confirms they have read, understand and agree to this estimate and these Terms and Conditions, and authorize Contractor to perform the work described.`;

  window.MRR_TERMS = {
    plans: {
      '40/40/20': {label: '40 / 40 / 20 — deposit, progress, final', deposit: 40, steps: [['Deposit to start', 40], ['Progress payment (project midpoint)', 40], ['Final payment on completion', 20]], text: body('40/40/20')},
      '50/50': {label: '50 / 50 — deposit, final', deposit: 50, steps: [['Deposit to start', 50], ['Final payment on completion', 50]], text: body('50/50')}
    },
    fill: (text, s) => String(text || '').replace(/\{company\}/g, s.company || 'Contractor').replace(/\{license\}/g, s.license || '________')
  };
})();
