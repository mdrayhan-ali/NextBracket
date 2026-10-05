const { PrismaClient } = require('@prisma/client');
const prisma = new PrismaClient();

async function upsertDomain(name, displayOrder) {
  let d = await prisma.skillDomain.findFirst({ where: { name } });
  if (!d) d = await prisma.skillDomain.create({ data: { name, displayOrder } });
  return d.id;
}

async function upsertTopic(slug, name, domainId, hours) {
  const t = await prisma.topic.upsert({
    where: { slug },
    update: {},
    create: { name, slug, skillDomainId: domainId, estimatedHours: hours, masteryThresholdPct: 80 },
  });
  return t.id;
}

async function linkDep(topicId, prereqId) {
  await prisma.topicDependency.upsert({
    where: { topicId_prerequisiteTopicId: { topicId, prerequisiteTopicId: prereqId } },
    update: {},
    create: { topicId, prerequisiteTopicId: prereqId },
  }).catch(() => {});
}

async function linkRole(roleId, topicId, order) {
  await prisma.roleTopicMap.upsert({
    where: { targetRoleId_topicId: { targetRoleId: roleId, topicId } },
    update: {},
    create: { targetRoleId: roleId, topicId, importance: 'CORE', priorityOrder: order },
  });
}

async function main() {
  console.log('Seeding Backend Developer, DevOps Engineer, Data Analyst...');

  // ─── BACKEND DEVELOPER ───────────────────────────────────────────
  const beRole = await prisma.targetRole.upsert({
    where: { slug: 'backend-dev' },
    update: { description: 'Master server-side development, APIs, databases, and system design.' },
    create: { name: 'Backend Developer', slug: 'backend-dev', icon: '⚙️', description: 'Master server-side development, APIs, databases, and system design.' },
  });

  const be_d1 = await upsertDomain('Programming Fundamentals', 10);
  const be_d2 = await upsertDomain('Web & API Development', 11);
  const be_d3 = await upsertDomain('Databases', 12);
  const be_d4 = await upsertDomain('System Design & Security', 13);

  const be_t1 = await upsertTopic('be-python-basics', 'Python for Backend', be_d1, 10);
  const be_t2 = await upsertTopic('be-data-structures', 'Data Structures & Algorithms', be_d1, 15);
  const be_t3 = await upsertTopic('be-http-rest', 'HTTP & REST API Concepts', be_d2, 8);
  const be_t4 = await upsertTopic('be-flask-fastapi', 'Building APIs with FastAPI', be_d2, 12);
  const be_t5 = await upsertTopic('be-auth-security', 'Authentication & Authorization', be_d2, 10);
  const be_t6 = await upsertTopic('be-sql-basics', 'SQL & Relational Databases', be_d3, 12);
  const be_t7 = await upsertTopic('be-nosql', 'NoSQL Databases (MongoDB & Redis)', be_d3, 10);
  const be_t8 = await upsertTopic('be-system-design', 'System Design Principles', be_d4, 15);
  const be_t9 = await upsertTopic('be-deployment', 'Deployment & Cloud Basics', be_d4, 10);

  await linkDep(be_t2, be_t1);
  await linkDep(be_t3, be_t1);
  await linkDep(be_t4, be_t3);
  await linkDep(be_t5, be_t4);
  await linkDep(be_t6, be_t1);
  await linkDep(be_t7, be_t6);
  await linkDep(be_t8, be_t4);
  await linkDep(be_t8, be_t6);
  await linkDep(be_t9, be_t8);

  let o = 1;
  for (const t of [be_t1, be_t2, be_t3, be_t4, be_t5, be_t6, be_t7, be_t8, be_t9]) {
    await linkRole(beRole.id, t, o++);
  }
  console.log('✅ Backend Developer done');

  // ─── DEVOPS ENGINEER ─────────────────────────────────────────────
  const doRole = await prisma.targetRole.upsert({
    where: { slug: 'devops' },
    update: { description: 'Automate deployments and manage cloud infrastructure.' },
    create: { name: 'DevOps Engineer', slug: 'devops', icon: '🚀', description: 'Automate deployments and manage cloud infrastructure.' },
  });

  const do_d1 = await upsertDomain('Linux & Scripting', 20);
  const do_d2 = await upsertDomain('Containers & Orchestration', 21);
  const do_d3 = await upsertDomain('CI/CD & Automation', 22);
  const do_d4 = await upsertDomain('Cloud & Monitoring', 23);

  const do_t1 = await upsertTopic('do-linux-bash', 'Linux & Bash Scripting', do_d1, 10);
  const do_t2 = await upsertTopic('do-networking', 'Networking Fundamentals', do_d1, 8);
  const do_t3 = await upsertTopic('do-docker', 'Docker & Containerization', do_d2, 12);
  const do_t4 = await upsertTopic('do-kubernetes', 'Kubernetes Orchestration', do_d2, 15);
  const do_t5 = await upsertTopic('do-cicd', 'CI/CD Pipelines (GitHub Actions)', do_d3, 10);
  const do_t6 = await upsertTopic('do-iac', 'Infrastructure as Code (Terraform)', do_d3, 12);
  const do_t7 = await upsertTopic('do-cloud-aws', 'Cloud Fundamentals (AWS/GCP)', do_d4, 15);
  const do_t8 = await upsertTopic('do-monitoring', 'Monitoring & Observability', do_d4, 10);

  await linkDep(do_t2, do_t1);
  await linkDep(do_t3, do_t1);
  await linkDep(do_t4, do_t3);
  await linkDep(do_t5, do_t3);
  await linkDep(do_t6, do_t5);
  await linkDep(do_t7, do_t3);
  await linkDep(do_t8, do_t7);

  o = 1;
  for (const t of [do_t1, do_t2, do_t3, do_t4, do_t5, do_t6, do_t7, do_t8]) {
    await linkRole(doRole.id, t, o++);
  }
  console.log('✅ DevOps Engineer done');

  // ─── DATA ANALYST ─────────────────────────────────────────────────
  const daRole = await prisma.targetRole.upsert({
    where: { slug: 'data-analyst' },
    update: { description: 'Extract insights from data using SQL, Python, and visualization tools.' },
    create: { name: 'Data Analyst', slug: 'data-analyst', icon: '📊', description: 'Extract insights from data using SQL, Python, and visualization tools.' },
  });

  const da_d1 = await upsertDomain('Data Foundations', 30);
  const da_d2 = await upsertDomain('SQL & Databases', 31);
  const da_d3 = await upsertDomain('Python for Analysis', 32);
  const da_d4 = await upsertDomain('Visualization & Reporting', 33);

  const da_t1 = await upsertTopic('da-excel-basics', 'Excel & Spreadsheet Fundamentals', da_d1, 6);
  const da_t2 = await upsertTopic('da-stats-basics', 'Statistics for Data Analysis', da_d1, 10);
  const da_t3 = await upsertTopic('da-sql-basics', 'SQL Fundamentals', da_d2, 10);
  const da_t4 = await upsertTopic('da-sql-advanced', 'Advanced SQL & Query Optimization', da_d2, 10);
  const da_t5 = await upsertTopic('da-python-analysis', 'Python & Pandas for Analysis', da_d3, 12);
  const da_t6 = await upsertTopic('da-data-cleaning', 'Data Cleaning & Wrangling', da_d3, 8);
  const da_t7 = await upsertTopic('da-visualization', 'Data Visualization (Matplotlib & Tableau)', da_d4, 10);
  const da_t8 = await upsertTopic('da-dashboards', 'Building Dashboards & Reports', da_d4, 8);

  await linkDep(da_t2, da_t1);
  await linkDep(da_t4, da_t3);
  await linkDep(da_t5, da_t2);
  await linkDep(da_t6, da_t5);
  await linkDep(da_t7, da_t5);
  await linkDep(da_t7, da_t4);
  await linkDep(da_t8, da_t7);

  o = 1;
  for (const t of [da_t1, da_t2, da_t3, da_t4, da_t5, da_t6, da_t7, da_t8]) {
    await linkRole(daRole.id, t, o++);
  }
  console.log('✅ Data Analyst done');

  console.log('\n🎉 All 3 roles seeded successfully!');
}

main().catch(console.error).finally(() => prisma.$disconnect());
