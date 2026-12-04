// Safety-net runner for Call Plan's lazy auto-close (see closeStalePlans in
// callPlans.service.js): the lazy call only fires when someone in a company actually hits a
// call-plan list/today endpoint, so a company nobody queries on a given day would otherwise
// carry a stale approved/in_progress plan forward indefinitely. Run this manually (or on a
// schedule, once Render cron is set up - design doc calls this "later") to close every
// company's stale plans in one pass.
//
// Usage: node src/scripts/closeCallPlans.js

require('dotenv').config();
const { Company, sequelize } = require('../models');
const CallPlansService = require('../services/callPlans.service');

async function closeCallPlans() {
  try {
    const companies = await Company.findAll({ where: { callPlanEnabled: true } });
    console.log(`Checking ${companies.length} Call Plan company/companies for stale plans...\n`);

    for (const company of companies) {
      await CallPlansService.closeStalePlans(company);
      console.log(`  - ${company.name} (id ${company.id}): checked`);
    }

    console.log('\nDone.');
    await sequelize.close();
    process.exit(0);
  } catch (error) {
    console.error('closeCallPlans failed:', error.message);
    await sequelize.close().catch(() => {});
    process.exit(1);
  }
}

closeCallPlans();
