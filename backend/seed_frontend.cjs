const { PrismaClient } = require('@prisma/client');
const prisma = new PrismaClient();

async function seedFrontend() {
  const role = await prisma.targetRole.upsert({
    where: { slug: 'frontend-dev' },
    update: { description: 'Build modern, responsive, and interactive web interfaces.' },
    create: { name: 'Frontend Developer', slug: 'frontend-dev', description: 'Build modern web interfaces.', icon: '🎨' }
  });

  const domains = ['HTML & CSS', 'JavaScript Basics', 'Modern Frontend (React)', 'Web Performance'];
  const domainIds = {};
  for (let i = 0; i < domains.length; i++) {
    const d = await prisma.skillDomain.upsert({
      where: { id: 'frontend-domain-' + i },
      update: { name: domains[i], displayOrder: i + 1 },
      create: { id: 'frontend-domain-' + i, name: domains[i], displayOrder: i + 1 }
    });
    domainIds[domains[i]] = d.id;
  }

  const topics = [
    { name: 'HTML5 & Semantic Web', slug: 'html5-semantics', domain: 'HTML & CSS', hours: 10, order: 1 },
    { name: 'CSS Flexbox & Grid', slug: 'css-layout', domain: 'HTML & CSS', hours: 15, order: 2 },
    { name: 'JavaScript Fundamentals', slug: 'js-fundamentals', domain: 'JavaScript Basics', hours: 20, order: 3 },
    { name: 'DOM Manipulation', slug: 'js-dom', domain: 'JavaScript Basics', hours: 15, order: 4 },
    { name: 'React Components & Hooks', slug: 'react-basics', domain: 'Modern Frontend (React)', hours: 25, order: 5 },
    { name: 'State Management', slug: 'react-state', domain: 'Modern Frontend (React)', hours: 20, order: 6 },
    { name: 'Core Web Vitals', slug: 'web-vitals', domain: 'Web Performance', hours: 10, order: 7 },
  ];

  for (const t of topics) {
    const topic = await prisma.topic.upsert({
      where: { slug: t.slug },
      update: { estimatedHours: t.hours, skillDomainId: domainIds[t.domain] },
      create: { name: t.name, slug: t.slug, estimatedHours: t.hours, skillDomainId: domainIds[t.domain], masteryThresholdPct: 90 }
    });
    await prisma.roleTopicMap.upsert({
      where: { targetRoleId_topicId: { targetRoleId: role.id, topicId: topic.id } },
      update: { priorityOrder: t.order },
      create: { targetRoleId: role.id, topicId: topic.id, importance: 'CORE', priorityOrder: t.order }
    });
    
    // Add dummy tasks
    await prisma.learningTask.createMany({
      skipDuplicates: true,
      data: [
        { topicId: topic.id, type: 'LEARN', title: `Learn ${t.name} Concepts`, estimatedMinutes: 60, completionType: 'EXTERNAL_MANUAL', sequenceOrder: 1 },
        { topicId: topic.id, type: 'PRACTICE', title: `Practice ${t.name}`, estimatedMinutes: 120, completionType: 'EXTERNAL_MANUAL', sequenceOrder: 2 },
        { topicId: topic.id, type: 'QUIZ_CHECK', title: `${t.name} Quiz`, estimatedMinutes: 15, completionType: 'QUIZ_VERIFIABLE', sequenceOrder: 3 }
      ]
    });

    // Add dummy resources
    await prisma.learningResource.createMany({
      skipDuplicates: true,
      data: [
        { topicId: topic.id, type: 'DOCUMENTATION', title: `MDN: ${t.name}`, provider: 'MDN', url: 'https://developer.mozilla.org', difficulty: 1, estimatedMinutes: 30 }
      ]
    });
  }
  
  // Projects
  await prisma.project.upsert({
    where: { id: 'proj-frontend-capstone' },
    update: { targetRoleId: role.id },
    create: { id: 'proj-frontend-capstone', targetRoleId: role.id, title: 'Modern React E-Commerce UI', description: 'Build a full shopping cart UI', estimatedHours: 40, submissionType: 'GITHUB_REPO' }
  });

  console.log('Frontend Developer seeded completely!');
}

seedFrontend().catch(console.error).finally(() => prisma.$disconnect());
